use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::{
    mem::{size_of, zeroed},
    ptr::null_mut,
};
use windows_sys::Win32::{
    Foundation::POINT,
    Graphics::Gdi::*,
    UI::{HiDpi::*, Input::KeyboardAndMouse::*, WindowsAndMessaging::*},
};

pub fn approve(prompt: &str) -> Result<(), &'static str> {
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<_>>();
    let result = unsafe {
        MessageBoxW(
            null_mut(),
            wide(prompt).as_ptr(),
            wide("Remoq | Local agent request").as_ptr(),
            MB_YESNO | MB_DEFBUTTON2 | MB_TOPMOST | MB_ICONWARNING,
        )
    };
    if result != IDYES {
        return Err("User declined");
    }
    Ok(())
}

pub fn perform(name: &str, args: &Value, start: std::time::Instant) -> Result<Value, &'static str> {
    let approve = |prompt: &str| {
        self::approve(prompt)?;
        if start.elapsed().as_secs() >= 600 {
            return Err("Session expired during approval");
        }
        Ok(())
    };
    unsafe {
        SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let (w, h) = (GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN));
        let focus = GetForegroundWindow();
        match name {
            "remoq_screenshot" => {
                if w <= 0 || h <= 0 || i64::from(w) * i64::from(h) > 10_000_000 {
                    return Err("Unsupported screen size");
                }
                approve(
                    "Share one image of your entire primary screen with the agent? Passwords, messages and private windows may be visible. No automatic masking.",
                )?;
                if w != GetSystemMetrics(SM_CXSCREEN) || h != GetSystemMetrics(SM_CYSCREEN) {
                    return Err("Display changed");
                }
                return capture(w, h);
            }
            "remoq_click" => {
                let coord = |key: &str, limit: i32| {
                    args[key]
                        .as_i64()
                        .filter(|n| (0..i64::from(limit)).contains(n))
                        .map(|n| n as i32)
                        .ok_or("Outside screen")
                };
                let (x, y) = (coord("x", w)?, coord("y", h)?);
                let point = POINT { x, y };
                let target = WindowFromPoint(point);
                if target.is_null() || SetCursorPos(x, y) == 0 {
                    return Err("No click target");
                }
                approve(&format!(
                    "Allow one left click at ({x}, {y}) on the primary display?"
                ))?;
                if WindowFromPoint(point) != target || SetCursorPos(x, y) == 0 {
                    return Err("Target changed");
                }
                let mut events: [INPUT; 2] = zeroed();
                for (e, flag) in events
                    .iter_mut()
                    .zip([MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP])
                {
                    e.r#type = INPUT_MOUSE;
                    e.Anonymous.mi.dwFlags = flag;
                }
                send(&events)?;
            }
            "remoq_type" => {
                let text = args["text"]
                    .as_str()
                    .filter(|t| {
                        !t.is_empty()
                            && t.len() <= 256
                            && t.bytes().all(|b| (32..=126).contains(&b))
                    })
                    .ok_or("Use 1-256 printable ASCII characters")?;
                if focus.is_null() {
                    return Err("No focused window");
                }
                approve(&format!(
                    "Type the following literal text into the previously focused window?\n\n{text:?}"
                ))?;
                if focus != GetForegroundWindow() {
                    return Err("Window changed");
                }
                let mut events = Vec::with_capacity(text.len() * 2);
                for unit in text.encode_utf16() {
                    for flags in [KEYEVENTF_UNICODE, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP] {
                        let mut e: INPUT = zeroed();
                        e.r#type = INPUT_KEYBOARD;
                        e.Anonymous.ki.wScan = unit;
                        e.Anonymous.ki.dwFlags = flags;
                        events.push(e);
                    }
                }
                // Allow the foreground application to process each pair before another consent dialog opens.
                for pair in events.as_chunks::<2>().0 {
                    if focus != GetForegroundWindow() {
                        return Err("Window changed during input");
                    }
                    send(pair)?;
                    std::thread::sleep(std::time::Duration::from_millis(12));
                }
            }
            _ => return Err("Unknown tool"),
        }
        Ok(json!({"content":[{"type":"text","text":"Input sent"}]}))
    }
}

fn send(events: &[INPUT]) -> Result<(), &'static str> {
    unsafe {
        if [VK_CONTROL, VK_SHIFT, VK_MENU, VK_LWIN, VK_RWIN]
            .iter()
            .any(|key| GetAsyncKeyState(*key as i32) < 0)
        {
            return Err("Release modifier keys");
        }
        if SendInput(
            events.len() as u32,
            events.as_ptr(),
            size_of::<INPUT>() as i32,
        ) != events.len() as u32
        {
            return Err("Windows blocked input");
        }
    }
    Ok(())
}

fn capture(w: i32, h: i32) -> Result<Value, &'static str> {
    let mut pixels = vec![0u8; (w * h * 4) as usize];
    unsafe {
        let root = GetDC(null_mut());
        if root.is_null() {
            return Err("Display unavailable");
        }
        let dc = CreateCompatibleDC(root);
        let bmp = CreateCompatibleBitmap(root, w, h);
        let mut info: BITMAPINFO = zeroed();
        info.bmiHeader.biSize = size_of::<BITMAPINFOHEADER>() as u32;
        info.bmiHeader.biWidth = w;
        info.bmiHeader.biHeight = -h;
        info.bmiHeader.biPlanes = 1;
        info.bmiHeader.biBitCount = 32;
        let old = SelectObject(dc, bmp);
        let ok = !dc.is_null()
            && !bmp.is_null()
            && !old.is_null()
            && BitBlt(dc, 0, 0, w, h, root, 0, 0, SRCCOPY) != 0;
        SelectObject(dc, old);
        let read = ok
            && GetDIBits(
                dc,
                bmp,
                0,
                h as u32,
                pixels.as_mut_ptr().cast(),
                &mut info,
                DIB_RGB_COLORS,
            ) == h;
        DeleteObject(bmp);
        DeleteDC(dc);
        ReleaseDC(null_mut(), root);
        if !read {
            return Err("Screen capture failed");
        }
    }
    for px in pixels.as_chunks_mut::<4>().0 {
        px.swap(0, 2);
        px[3] = 255;
    }
    let mut bytes = Vec::new();
    let mut enc = png::Encoder::new(&mut bytes, w as u32, h as u32);
    enc.set_color(png::ColorType::Rgba);
    enc.set_compression(png::Compression::Fast);
    enc.write_header()
        .and_then(|mut writer| writer.write_image_data(&pixels))
        .map_err(|_| "PNG encoding failed")?;
    Ok(json!({"content":[{"type":"image","mimeType":"image/png","data":STANDARD.encode(bytes)}]}))
}
