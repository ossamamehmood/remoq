use std::{env, fs, io, process::Command};
pub fn open() -> io::Result<()> {
    let exe = env::current_exe()?.with_file_name(if cfg!(windows) { "remoq.exe" } else { "remoq" });
    let root = env::var_os(if cfg!(windows) {
        "LOCALAPPDATA"
    } else {
        "HOME"
    })
    .ok_or(io::ErrorKind::NotFound)?;
    let dir = std::path::PathBuf::from(root).join(".remoq");
    fs::create_dir_all(&dir)?;
    let file = dir.join("control-center.html");
    let mut check = if exe.is_file() {
        "Agent executable found.".to_string()
    } else {
        "Missing agent executable. Reinstall Remoq.".to_string()
    };
    if cfg!(target_os = "linux") {
        if env::var_os("WAYLAND_DISPLAY").is_some() || env::var_os("DISPLAY").is_none() {
            check.push_str(" X11 session required.")
        }
        for name in ["zenity", "xdotool", "import"] {
            if !std::path::Path::new("/usr/bin").join(name).is_file() {
                check.push_str(&format!(" Missing {name}."))
            }
        }
    }
    let data = serde_json::json!({"os":env::consts::OS,"path":exe,"check":check})
        .to_string()
        .replace('<', "\\u003c");
    let html = include_str!("../../../apps/web/public/console.html").replace("/*DATA*/null", &data);
    if file.is_symlink() {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    fs::write(&file, html)?;
    #[cfg(windows)]
    let launcher =
        std::path::PathBuf::from(env::var_os("SystemRoot").ok_or(io::ErrorKind::NotFound)?)
            .join("explorer.exe");
    #[cfg(target_os = "macos")]
    let launcher = "/usr/bin/open";
    #[cfg(target_os = "linux")]
    let launcher = "/usr/bin/xdg-open";
    Command::new(launcher).arg(file).spawn()?;
    Ok(())
}
