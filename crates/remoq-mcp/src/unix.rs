use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::{
    process::{Command, Stdio},
    time::Instant,
};
type Result<T> = std::result::Result<T, &'static str>;
fn run(path: &str, args: &[&str]) -> Result<Vec<u8>> {
    invoke(Command::new(path).args(args), None)
}
fn invoke(cmd: &mut Command, input: Option<&str>) -> Result<Vec<u8>> {
    use std::io::{Read, Write};
    let mut child = cmd
        .stdin(if input.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|_| "Desktop helper unavailable")?;
    let result = (|| {
        if let Some(data) = input {
            child
                .stdin
                .take()
                .ok_or("Missing helper input")?
                .write_all(data.as_bytes())
                .map_err(|_| "Cannot send confirmation")?;
        }
        let mut buf = Vec::new();
        child
            .stdout
            .take()
            .ok_or("Missing helper output")?
            .take(32 * 1024 * 1024 + 1)
            .read_to_end(&mut buf)
            .map_err(|_| "Cannot read desktop helper")?;
        if buf.len() > 32 * 1024 * 1024 {
            return Err("Image exceeds capture limit");
        }
        Ok(buf)
    })();
    if result.is_err() {
        let _ = child.kill();
    }
    if !child.wait().is_ok_and(|s| s.success()) {
        return Err("Declined or blocked by the desktop");
    }
    result
}
#[cfg(target_os = "macos")]
fn apple(script: &str, args: &[&str]) -> Result<Vec<u8>> {
    let mut cmd = Command::new("/usr/bin/osascript");
    cmd.args(["-e", script]);
    for (i, arg) in args.iter().enumerate() {
        cmd.env(format!("REMOQ_ARG_{i}"), arg);
    }
    invoke(&mut cmd, None)
}
pub fn approve(prompt: &str) -> Result<()> {
    #[cfg(target_os = "linux")]
    {
        if std::env::var_os("WAYLAND_DISPLAY").is_some()
            || std::env::var_os("DISPLAY").is_none()
            || std::env::var("XDG_SESSION_TYPE").is_ok_and(|t| t == "wayland")
        {
            return Err("Requires an X11 desktop");
        }
        invoke(
            Command::new("/usr/bin/zenity").args([
                "--text-info",
                "--width=480",
                "--height=280",
                "--checkbox=I approve this request",
                "--timeout=45",
                "--title=Remoq | Local agent request",
                "--ok-label=Allow once",
                "--cancel-label=Deny",
            ]),
            Some(prompt),
        )?;
    }
    #[cfg(target_os = "macos")]
    {
        apple(
            r#"on run argv
display dialog (system attribute "REMOQ_ARG_0") with title "Remoq" buttons {"Deny","Allow once"} default button "Deny" cancel button "Deny" with icon caution
end run"#,
            &[prompt],
        )?;
    }
    Ok(())
}
fn focus() -> Result<Vec<u8>> {
    #[cfg(target_os = "linux")]
    let id = run("/usr/bin/xdotool", &["getwindowfocus"])?;
    #[cfg(target_os = "macos")]
    let id = apple(
        r#"tell application "System Events" to get unix id of first process whose frontmost is true"#,
        &[],
    )?;
    if id.is_empty() {
        return Err("No focused application");
    }
    Ok(id)
}
fn screenshot() -> Result<Vec<u8>> {
    #[cfg(target_os = "linux")]
    let data = run("/usr/bin/import", &["-silent", "-window", "root", "png:-"])?;
    #[cfg(target_os = "macos")]
    let data = {
        use std::os::unix::fs::DirBuilderExt;
        let dir = std::env::temp_dir().join(format!("remoq-{}", std::process::id()));
        std::fs::DirBuilder::new()
            .mode(0o700)
            .create(&dir)
            .map_err(|_| "Cannot prepare private capture")?;
        let file = dir.join("screen.png");
        let result = run(
            "/usr/sbin/screencapture",
            &[
                "-x",
                "-D",
                "1",
                "-t",
                "png",
                file.to_str().ok_or("Invalid temporary path")?,
            ],
        )
        .and_then(|_| std::fs::read(&file).map_err(|_| "Allow Screen Recording"));
        let _ = std::fs::remove_file(file);
        let _ = std::fs::remove_dir(dir);
        result?
    };
    if data.len() > 32 * 1024 * 1024 || !data.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("Invalid or oversized capture");
    }
    Ok(data)
}
pub fn perform(name: &str, args: &Value, start: Instant) -> Result<Value> {
    let ask = |prompt: &str| {
        approve(prompt)?;
        if start.elapsed().as_secs() >= 600 {
            return Err("Session expired during approval");
        }
        Ok(())
    };
    match name {
        "remoq_screenshot" => {
            ask(
                "Share one unmasked desktop screenshot? This may include all monitors and private information.",
            )?;
            return Ok(
                json!({"content":[{"type":"image","mimeType":"image/png","data":STANDARD.encode(screenshot()?)}]}),
            );
        }
        "remoq_click" => {
            let coord = |k: &str| {
                args[k]
                    .as_u64()
                    .filter(|&v| v < 32768)
                    .ok_or("Invalid coordinate")
            };
            let (x, y) = (coord("x")?, coord("y")?);
            #[cfg(target_os = "linux")]
            {
                let size = run("/usr/bin/xdotool", &["getdisplaygeometry"])?;
                let dims = String::from_utf8_lossy(&size)
                    .split_whitespace()
                    .filter_map(|s| s.parse::<u64>().ok())
                    .collect::<Vec<_>>();
                if dims.len() != 2 || x >= dims[0] || y >= dims[1] {
                    return Err("Outside screen");
                }
            }
            let before = focus()?;
            ask(&format!("Allow a single left click at ({x}, {y})?"))?;
            if before != focus()? {
                return Err("Focus changed");
            }
            #[cfg(target_os = "linux")]
            run(
                "/usr/bin/xdotool",
                &["mousemove", &x.to_string(), &y.to_string(), "click", "1"],
            )?;
            #[cfg(target_os = "macos")]
            apple(
                r#"on run argv
set px to (system attribute "REMOQ_ARG_0") as integer
set py to (system attribute "REMOQ_ARG_1") as integer
tell application "System Events" to click at {px,py}
end run"#,
                &[&x.to_string(), &y.to_string()],
            )?;
        }
        "remoq_type" => {
            let t = args["text"]
                .as_str()
                .filter(|t| {
                    !t.is_empty() && t.len() <= 256 && t.bytes().all(|b| (32..=126).contains(&b))
                })
                .ok_or("Use 1–256 printable ASCII characters")?;
            let before = focus()?;
            ask(&format!(
                "Type this literal text into the previously focused application?\n\n{t:?}"
            ))?;
            if before != focus()? {
                return Err("Focus changed");
            }
            #[cfg(target_os = "linux")]
            invoke(
                Command::new("/usr/bin/xdotool").args(["type", "--delay", "12", "--file", "-"]),
                Some(t),
            )?;
            #[cfg(target_os = "macos")]
            apple(
                r#"on run argv
set literalText to system attribute "REMOQ_ARG_0"
tell application "System Events" to keystroke literalText
end run"#,
                &[t],
            )?;
        }
        _ => return Err("Unknown tool"),
    }
    Ok(json!({"content":[{"type":"text","text":"Input sent"}]}))
}
