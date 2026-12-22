#![cfg_attr(windows, windows_subsystem = "windows")]
#[path = "../setup.rs"]
mod setup;
#[cfg(not(windows))]
fn main() -> std::io::Result<()> {
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--setup")) {
        return setup::open();
    }
    #[cfg(target_os = "macos")]
    let opener = "/usr/bin/open";
    #[cfg(target_os = "linux")]
    let opener = "/usr/bin/xdg-open";
    let exe = std::env::current_exe()?;
    #[cfg(target_os = "macos")]
    let panel = exe.with_file_name("..").join("Resources/panel.html");
    #[cfg(target_os = "linux")]
    let panel = exe.with_file_name("panel.html");
    use std::{
        io::{Read, Write},
        net::TcpListener,
        time::{Duration, Instant},
    };
    let page = std::fs::read(panel)?;
    // Serve just the package resource. No commands, user data, or credential endpoints.
    let listener = TcpListener::bind(("127.0.0.1", 0))?;
    let addr = listener.local_addr()?;
    listener.set_nonblocking(true)?;
    let url = format!("http://{addr}/");
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--print-url")) {
        println!("{url}");
        std::io::stdout().flush()?;
    } else {
        std::process::Command::new(opener).arg(&url).spawn()?;
    }
    let deadline = Instant::now() + Duration::from_secs(45);
    while Instant::now() < deadline {
        let mut conn = match listener.accept() {
            Ok((stream, _)) => stream,
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(20));
                continue;
            }
            Err(e) => return Err(e),
        };
        conn.set_nonblocking(false)?;
        conn.set_read_timeout(Some(Duration::from_secs(2)))?;
        conn.set_write_timeout(Some(Duration::from_secs(4)))?;
        let mut hdr = [0u8; 8192];
        let mut n = 0;
        while n < hdr.len() && !hdr[..n].ends_with(b"\r\n\r\n") && Instant::now() < deadline {
            match conn.read(&mut hdr[n..]) {
                Ok(0) | Err(_) => break,
                Ok(count) => n += count,
            }
        }
        let request = std::str::from_utf8(&hdr[..n]).unwrap_or_default();
        if !request.starts_with("GET / HTTP/1.1\r\n")
            || !request.ends_with("\r\n\r\n")
            || !request
                .lines()
                .any(|l| l.eq_ignore_ascii_case(&format!("Host: {addr}")))
        {
            let _ = conn.write_all(b"HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
            continue;
        }
        write!(
            conn,
            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nReferrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
            page.len()
        )?;
        return conn.write_all(&page);
    }
    Err(std::io::Error::new(
        std::io::ErrorKind::TimedOut,
        "Open the Remoq app again to load the panel",
    ))
}
#[cfg(windows)]
fn main() {
    ui::run()
}

#[cfg(any(windows, test))]
fn update(data: &serde_json::Value) -> Result<Option<(String, String)>, ()> {
    fn version(v: &str) -> Result<[u32; 3], ()> {
        v.split('.')
            .map(|s| {
                if s.bytes().all(|c| c.is_ascii_digit()) {
                    s.parse().map_err(|_| ())
                } else {
                    Err(())
                }
            })
            .collect::<Result<Vec<_>, _>>()?
            .try_into()
            .map_err(|_| ())
    }
    let tag = data["tag_name"].as_str().ok_or(())?;
    if version(tag.strip_prefix('v').ok_or(())?)? <= version(env!("CARGO_PKG_VERSION"))? {
        return Ok(None);
    }
    if data["draft"] != false || data["prerelease"] != false {
        return Err(());
    }
    let asset = data["assets"]
        .as_array()
        .ok_or(())?
        .iter()
        .find(|a| a["name"] == "Remoq-Setup-x64.exe")
        .ok_or(())?;
    let digest = asset["digest"]
        .as_str()
        .and_then(|s| s.strip_prefix("sha256:"))
        .ok_or(())?;
    if digest.len() != 64 || !digest.bytes().all(|c| c.is_ascii_hexdigit()) {
        return Err(());
    }
    Ok(Some((tag.to_owned(), digest.to_ascii_lowercase())))
}
#[test]
fn release_validation() {
    use serde_json::json;
    let mut a = json!({"tag_name":"v10.2.0","draft":false,"prerelease":false,"assets":[{"name":"Remoq-Setup-x64.exe","digest":format!("sha256:{}","0".repeat(64))}]});
    assert!(update(&a).unwrap().is_some());
    a["assets"][0]["digest"] = json!("");
    assert!(update(&a).is_err());
    a["tag_name"] = json!("v1.0.0");
    assert_eq!(update(&a), Ok(None));
    a["tag_name"] = json!("v9.0.0/other");
    assert!(update(&a).is_err());
}

#[cfg(windows)]
#[path = "../handoff.rs"]
mod handoff;
#[cfg(windows)]
mod ui {
    use sha2::{Digest, Sha256};
    use std::{
        io::Write,
        mem::zeroed,
        process::Command,
        ptr::{null, null_mut},
        sync::Mutex,
    };
    use windows_sys::Win32::{
        Foundation::*,
        Graphics::Gdi::*,
        Networking::WinInet::*,
        System::LibraryLoader::GetModuleHandleW,
        UI::{Input::KeyboardAndMouse::EnableWindow, WindowsAndMessaging::*},
    };
    static NEXT: Mutex<Option<(String, String)>> = Mutex::new(None);
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain([0]).collect()
    }
    fn fetch(url: &str, max: usize) -> Result<Vec<u8>, ()> {
        unsafe {
            let session = InternetOpenW(
                wide("Remoq").as_ptr(),
                INTERNET_OPEN_TYPE_PRECONFIG,
                null(),
                null(),
                0,
            );
            if session.is_null() {
                return Err(());
            }
            let file = InternetOpenUrlW(
                session,
                wide(url).as_ptr(),
                null(),
                0,
                INTERNET_FLAG_RELOAD
                    | INTERNET_FLAG_SECURE
                    | INTERNET_FLAG_NO_CACHE_WRITE
                    | INTERNET_FLAG_NO_COOKIES,
                0,
            );
            let result = (|| {
                let mut code = 0u32;
                if file.is_null()
                    || HttpQueryInfoW(
                        file,
                        HTTP_QUERY_STATUS_CODE | HTTP_QUERY_FLAG_NUMBER,
                        (&mut code as *mut u32).cast(),
                        &mut 4,
                        null_mut(),
                    ) == 0
                    || code != 200
                {
                    return Err(());
                }
                let mut bytes = Vec::new();
                let mut buffer = [0u8; 16384];
                loop {
                    let mut n = 0;
                    if InternetReadFile(
                        file,
                        buffer.as_mut_ptr().cast(),
                        buffer.len() as u32,
                        &mut n,
                    ) == 0
                        || bytes.len() + n as usize > max
                    {
                        return Err(());
                    }
                    if n == 0 {
                        return Ok(bytes);
                    }
                    bytes.extend_from_slice(&buffer[..n as usize]);
                }
            })();
            if !file.is_null() {
                InternetCloseHandle(file);
            }
            InternetCloseHandle(session);
            result
        }
    }
    fn check() -> Result<Option<(String, String)>, ()> {
        let bytes = fetch(
            "https://api.github.com/repos/ossamamehmood/remoq/releases/latest",
            1024 * 1024,
        )?;
        super::update(&serde_json::from_slice(&bytes).map_err(|_| ())?)
    }
    fn install(tag: &str, hash: &str) -> Result<(), ()> {
        let bytes = fetch(
            &format!(
                "https://github.com/ossamamehmood/remoq/releases/download/{tag}/Remoq-Setup-x64.exe"
            ),
            32 * 1024 * 1024,
        )?;
        if hex::encode(Sha256::digest(&bytes)) != hash {
            return Err(());
        }
        let path = std::env::temp_dir().join(format!(
            "Remoq-{tag}-{}-{}.exe",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_err(|_| ())?
                .as_nanos()
        ));
        let mut f = std::fs::File::create_new(&path).map_err(|_| ())?;
        f.write_all(&bytes).map_err(|_| ())?;
        drop(f);
        Command::new(path)
            .args(["/S", "/UPDATE"])
            .spawn()
            .map_err(|_| ())?;
        Ok(())
    }
    fn start(hwnd: HWND, apply: bool) {
        let window = hwnd as usize;
        unsafe {
            EnableWindow(GetDlgItem(hwnd, 1), 0);
            SetWindowTextW(
                GetDlgItem(hwnd, 1),
                wide(if apply {
                    "Verifying download..."
                } else {
                    "Checking..."
                })
                .as_ptr(),
            );
        }
        std::thread::spawn(move || {
            let status = if apply {
                let next = NEXT.lock().unwrap().clone();
                if next.is_some_and(|(tag, digest)| install(&tag, &digest).is_ok()) {
                    3
                } else {
                    4
                }
            } else {
                match check() {
                    Ok(Some(n)) => {
                        *NEXT.lock().unwrap() = Some(n);
                        2
                    }
                    Ok(None) => 1,
                    Err(_) => 0,
                }
            };
            unsafe {
                PostMessageW(window as HWND, WM_APP, status, 0);
            }
        });
    }
    fn random<const N: usize>() -> Option<String> {
        use windows_sys::Win32::Security::Cryptography::{
            BCRYPT_USE_SYSTEM_PREFERRED_RNG, BCryptGenRandom,
        };
        let mut b = [0; N];
        (unsafe {
            BCryptGenRandom(
                null_mut(),
                b.as_mut_ptr(),
                N as u32,
                BCRYPT_USE_SYSTEM_PREFERRED_RNG,
            )
        } == 0)
            .then(|| hex::encode(b))
    }
    fn set(hwnd: HWND, id: i32, value: &str) {
        unsafe {
            SetWindowTextW(GetDlgItem(hwnd, id), wide(value).as_ptr());
        }
    }
    fn field(hwnd: HWND, id: i32) -> String {
        let mut value = [0; 128];
        let n = unsafe { GetWindowTextW(GetDlgItem(hwnd, id), value.as_mut_ptr(), 128) };
        String::from_utf16_lossy(&value[..n as usize])
            .trim()
            .to_string()
    }
    fn fresh(hwnd: HWND) {
        if let (Some(id), Some(password)) = (random::<10>(), random::<16>()) {
            set(hwnd, 10, &id);
            set(hwnd, 11, &password);
            set(
                hwnd,
                22,
                "Start the invitation before sharing these details.",
            );
            unsafe {
                EnableWindow(GetDlgItem(hwnd, 12), 1);
            }
        } else {
            set(hwnd, 22, "Could not create secure credentials. Try New ID.");
            unsafe {
                EnableWindow(GetDlgItem(hwnd, 12), 0);
            }
        }
    }
    fn launch(hwnd: HWND, host: bool) -> Result<(), &'static str> {
        let id = field(hwnd, if host { 10 } else { 14 }).to_ascii_lowercase();
        let secret = field(hwnd, if host { 11 } else { 15 }).to_ascii_lowercase();
        if id.len() != 20
            || secret.len() != 32
            || !id
                .bytes()
                .chain(secret.bytes())
                .all(|b| b.is_ascii_hexdigit())
        {
            return Err("Enter the 20-character ID and 32-character password from your host.");
        }
        let agent = !host && unsafe { SendMessageW(GetDlgItem(hwnd, 16), BM_GETCHECK, 0, 0) } == 1;
        let name = field(hwnd, 23);
        if name.encode_utf16().count() > 32 || name.chars().any(char::is_control) {
            return Err("Use a display name of up to 32 characters.");
        }
        let body = serde_json::json!({"name":name,"host":host,"role":if agent{"AI Agent"}else{"Human"},"id":id,"secret":secret});
        let key = random::<24>().ok_or("Secure randomness unavailable.")?;
        let url = super::handoff::serve(key, body.to_string())
            .map_err(|_| "Cannot start the local session page.")?;
        let launched = unsafe {
            windows_sys::Win32::UI::Shell::ShellExecuteW(
                hwnd,
                wide("open").as_ptr(),
                wide(&url).as_ptr(),
                null(),
                null(),
                SW_SHOWNORMAL,
            )
        };
        if launched as usize <= 32 {
            return Err("Could not open a browser. Set Chrome or Edge as your default.");
        }
        if host {
            unsafe {
                EnableWindow(GetDlgItem(hwnd, 12), 0);
            }
            set(
                hwnd,
                22,
                "Check browser status. New ID for the next session.",
            );
        } else {
            set(hwnd, 15, "");
        }
        Ok(())
    }
    unsafe extern "system" fn handler(hwnd: HWND, msg: u32, w: WPARAM, l: LPARAM) -> LRESULT {
        unsafe {
            match msg {
                WM_DESTROY => {
                    PostQuitMessage(0);
                    0
                }
                WM_APP => {
                    if w == 3 {
                        DestroyWindow(hwnd);
                        return 0;
                    }
                    let label = match w {
                        1 => "Up to date    /    Check again",
                        2 => "Update required    /    Update now",
                        4 => "Update failed    /    Retry update",
                        _ => "Check unavailable    /    Retry",
                    };
                    SetWindowTextW(GetDlgItem(hwnd, 1), wide(label).as_ptr());
                    EnableWindow(GetDlgItem(hwnd, 1), 1);
                    0
                }
                WM_COMMAND if w == 12 || w == 17 => {
                    if let Err(reason) = launch(hwnd, w == 12) {
                        MessageBoxW(
                            hwnd,
                            wide(reason).as_ptr(),
                            wide("Remoq").as_ptr(),
                            MB_OK | MB_ICONWARNING,
                        );
                    }
                    0
                }
                WM_COMMAND if w == 16 => {
                    let agent = SendMessageW(GetDlgItem(hwnd, 16), BM_GETCHECK, 0, 0) == 1;
                    set(
                        hwnd,
                        17,
                        if agent {
                            "Connect as AI Agent"
                        } else {
                            "Connect as human"
                        },
                    );
                    0
                }
                WM_COMMAND if w == 13 => {
                    fresh(hwnd);
                    0
                }
                WM_COMMAND if w == 18 || w == 19 => {
                    let item = GetDlgItem(hwnd, if w == 18 { 10 } else { 11 });
                    SendMessageW(item, 0x00B1, 0, -1);
                    SendMessageW(item, WM_COPY, 0, 0);
                    0
                }
                WM_COMMAND if w == 3 => {
                    if super::setup::open().is_err() {
                        MessageBoxW(
                            hwnd,
                            wide("Could not open the control center.").as_ptr(),
                            wide("Remoq").as_ptr(),
                            MB_OK,
                        );
                    }
                    0
                }
                WM_COMMAND if w == 1 => {
                    let apply = NEXT.lock().unwrap().is_some();
                    start(hwnd, apply);
                    0
                }
                WM_CTLCOLORSTATIC => {
                    SetBkMode(w as _, TRANSPARENT as _);
                    SetTextColor(
                        w as _,
                        if matches!(GetDlgCtrlID(l as HWND), 10 | 11) {
                            0x55FFBC
                        } else {
                            0xF3F5F5
                        },
                    );
                    GetStockObject(BLACK_BRUSH) as _
                }
                _ => DefWindowProcW(hwnd, msg, w, l),
            }
        }
    }
    pub fn run() {
        unsafe {
            let instance = GetModuleHandleW(null());
            let name = wide("Remoq");
            let class = WNDCLASSW {
                lpfnWndProc: Some(handler),
                hInstance: instance,
                lpszClassName: name.as_ptr(),
                hbrBackground: GetStockObject(BLACK_BRUSH),
                hCursor: LoadCursorW(null_mut(), IDC_ARROW),
                ..zeroed()
            };
            if RegisterClassW(&class) == 0 {
                return;
            }
            let hwnd = CreateWindowExW(
                0,
                name.as_ptr(),
                name.as_ptr(),
                WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX,
                CW_USEDEFAULT,
                CW_USEDEFAULT,
                842,
                582,
                null_mut(),
                null_mut(),
                instance,
                null(),
            );
            if hwnd.is_null() {
                return;
            }
            let draw = |kind: &str,
                        label: &str,
                        x,
                        y,
                        width,
                        height,
                        id: usize,
                        style,
                        size: i32,
                        weight| {
                let item = CreateWindowExW(
                    0,
                    wide(kind).as_ptr(),
                    wide(label).as_ptr(),
                    WS_CHILD | WS_VISIBLE | style,
                    x,
                    y,
                    width,
                    height,
                    hwnd,
                    id as _,
                    instance,
                    null(),
                );
                let font = CreateFontW(
                    -size,
                    0,
                    0,
                    0,
                    weight,
                    0,
                    0,
                    0,
                    1,
                    0,
                    0,
                    5,
                    0,
                    wide("Segoe UI").as_ptr(),
                );
                SendMessageW(item, WM_SETFONT, font as _, 1);
            };
            let edit = WS_BORDER | WS_TABSTOP | ES_AUTOHSCROLL as u32;
            let read = edit | ES_READONLY as u32;
            draw(
                "STATIC",
                concat!("Remoq    /    ", env!("CARGO_PKG_VERSION")),
                24,
                21,
                223,
                37,
                0,
                0,
                23,
                700,
            );
            draw(
                "BUTTON",
                "MCP setup and permissions",
                316,
                16,
                208,
                37,
                3,
                WS_TABSTOP,
                15,
                500,
            );
            draw(
                "BUTTON",
                "Check for updates",
                534,
                16,
                258,
                37,
                1,
                WS_TABSTOP,
                15,
                500,
            );
            draw(
                "STATIC",
                "Share your screen",
                24,
                84,
                376,
                40,
                0,
                0,
                28,
                700,
            );
            draw(
                "STATIC",
                "Connect to someone",
                436,
                84,
                364,
                40,
                0,
                0,
                28,
                700,
            );
            draw("STATIC", "Your ID", 24, 144, 365, 22, 0, 0, 16, 600);
            draw("EDIT", "", 24, 172, 296, 34, 10, read, 16, 500);
            draw("BUTTON", "Copy", 326, 171, 64, 36, 18, WS_TABSTOP, 15, 500);
            draw(
                "STATIC",
                "One-time password",
                24,
                222,
                365,
                22,
                0,
                0,
                16,
                600,
            );
            draw("EDIT", "", 24, 250, 296, 34, 11, read, 14, 500);
            draw("BUTTON", "Copy", 326, 249, 64, 36, 19, WS_TABSTOP, 15, 500);
            draw("STATIC", "", 24, 301, 386, 40, 22, 0, 14, 400);
            draw(
                "BUTTON",
                "Start invitation",
                24,
                346,
                244,
                44,
                12,
                WS_TABSTOP,
                17,
                600,
            );
            draw(
                "BUTTON", "New ID", 278, 346, 112, 44, 13, WS_TABSTOP, 16, 500,
            );
            draw("STATIC", "Connection ID", 436, 144, 358, 22, 0, 0, 16, 600);
            draw("EDIT", "", 436, 172, 356, 34, 14, edit, 16, 500);
            draw(
                "STATIC",
                "One-time password",
                436,
                222,
                356,
                22,
                0,
                0,
                16,
                600,
            );
            draw(
                "EDIT",
                "",
                436,
                250,
                356,
                34,
                15,
                edit | ES_PASSWORD as u32,
                16,
                500,
            );
            draw(
                "BUTTON",
                "Join as AI Agent",
                436,
                294,
                356,
                35,
                16,
                WS_TABSTOP | BS_AUTOCHECKBOX as u32,
                15,
                500,
            );
            draw(
                "BUTTON",
                "Connect as human",
                436,
                346,
                356,
                44,
                17,
                WS_TABSTOP,
                17,
                600,
            );
            draw(
                "STATIC",
                "View only   /   Chrome or Edge handles approval, tab selection and video. Keep the session page open.\r\nDisconnect in that page to stop sharing. Closing this launcher or creating a new ID does not stop an active session.",
                24,
                457,
                772,
                60,
                0,
                0,
                15,
                400,
            );
            draw(
                "STATIC",
                "Your display name (optional)",
                24,
                410,
                245,
                34,
                0,
                0,
                16,
                500,
            );
            draw("EDIT", "", 270, 406, 300, 30, 23, edit, 16, 500);
            fresh(hwnd);
            ShowWindow(hwnd, SW_SHOW);
            start(hwnd, false);
            let mut m: MSG = zeroed();
            while GetMessageW(&mut m, null_mut(), 0, 0) > 0 {
                if IsDialogMessageW(hwnd, &m) == 0 {
                    TranslateMessage(&m);
                    DispatchMessageW(&m);
                }
            }
        }
    }
}
