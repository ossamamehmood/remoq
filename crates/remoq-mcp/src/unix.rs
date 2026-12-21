use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::{
    process::{Command, Stdio},
    time::Instant,
};
type Result<T> = std::result::Result<T, &'static str>;
fn run(path: &str, args: &[&str]) -> Result<Vec<u8>> {
    let out = Command::new(path)
        .args(args)
        .stdin(Stdio::null())
        .output()
        .map_err(|_| "Missing desktop helper. Check setup requirements.")?;
    if !out.status.success() {
        return Err("Declined or blocked by the desktop");
    }
    Ok(out.stdout)
}
#[cfg(target_os = "macos")]
fn apple(script: &str, args: &[&str]) -> Result<Vec<u8>> {
    let mut a = vec!["-e", script, "--"];
    a.extend_from_slice(args);
    run("/usr/bin/osascript", &a)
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
        run(
            "/usr/bin/zenity",
            &[
                "--question",
                "--default-cancel",
                "--no-markup",
                "--timeout=45",
                "--title=Remoq | Local agent request",
                "--ok-label=Allow once",
                "--cancel-label=Deny",
                "--text",
                prompt,
            ],
        )?;
    }
    #[cfg(target_os = "macos")]
    {
        apple(
            r#"on run argv
display dialog (item 1 of argv) with title "Remoq" buttons {"Deny","Allow once"} default button "Deny" cancel button "Deny" with icon caution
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
tell application "System Events" to click at {(item 1 of argv as integer),(item 2 of argv as integer)}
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
            run("/usr/bin/xdotool", &["type", "--delay", "12", "--", t])?;
            #[cfg(target_os = "macos")]
            apple(
                r#"on run argv
tell application "System Events" to keystroke (item 1 of argv)
end run"#,
                &[t],
            )?;
        }
        _ => return Err("Unknown tool"),
    }
    Ok(json!({"content":[{"type":"text","text":"Input sent"}]}))
}
