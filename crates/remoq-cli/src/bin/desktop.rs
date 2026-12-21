#![cfg_attr(windows, windows_subsystem = "windows")]
#[path = "../setup.rs"]
mod setup;
#[cfg(not(windows))]
fn main() -> std::io::Result<()> {
    setup::open()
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
                    SetTextColor(w as _, 0xF3F5F5);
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
                550,
                466,
                null_mut(),
                null_mut(),
                instance,
                null(),
            );
            if hwnd.is_null() {
                return;
            }
            let exe = std::env::current_exe().unwrap().with_file_name("remoq.exe");
            let config =
                serde_json::json!({"mcpServers":{"remoq":{"command":exe,"args":["agent","mcp"]}}})
                    .to_string();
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
            draw(
                "STATIC",
                concat!("Remoq   /   ", env!("CARGO_PKG_VERSION")),
                25,
                23,
                205,
                34,
                0,
                0,
                21,
                700,
            );
            draw(
                "BUTTON",
                "Check for updates",
                245,
                17,
                262,
                36,
                1,
                WS_TABSTOP,
                15,
                500,
            );
            draw(
                "STATIC",
                "Connect your agent",
                25,
                79,
                475,
                49,
                0,
                0,
                32,
                700,
            );
            draw(
                "STATIC",
                "Copy this into your local MCP client settings, then restart the client. Keep this app installed so the command stays available.",
                26,
                132,
                478,
                53,
                0,
                0,
                16,
                400,
            );
            draw(
                "EDIT",
                &config,
                26,
                193,
                480,
                76,
                2,
                WS_BORDER | WS_TABSTOP | ES_MULTILINE as u32 | ES_READONLY as u32 | WS_VSCROLL,
                15,
                400,
            );
            draw(
                "STATIC",
                "Remoq asks before every screenshot, click or text entry.\r\nScreenshots include private windows. Sessions last 10 minutes.",
                26,
                290,
                480,
                52,
                0,
                0,
                15,
                400,
            );
            draw(
                "BUTTON",
                "Open control center   /   Permissions and diagnostics",
                26,
                350,
                480,
                44,
                3,
                WS_TABSTOP,
                16,
                600,
            );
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
