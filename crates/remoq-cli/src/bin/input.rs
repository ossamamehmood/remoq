// Private, bounded stdio adapter for the visible, user-approved session window.
// No network listener, clipboard, file or process commands.
use enigo::{Axis, Button, Coordinate, Direction, Enigo, Key, Keyboard, Mouse, Settings};
use serde_json::Value;
use std::io::{self, BufRead, Read, Write};

fn point(v: &Value, size: (i32, i32)) -> Option<(i32, i32)> {
    let axis = |k: &str, n: i32| {
        v[k].as_f64()
            .filter(|u| (0.0..1.0).contains(u) && n > 0)
            .map(|u| (u * f64::from(n)) as i32)
    };
    Some((axis("u", size.0)?, axis("v", size.1)?))
}
fn key(s: &str) -> Option<Key> {
    Some(match s {
        "Enter" => Key::Return,
        "Backspace" => Key::Backspace,
        "Delete" => Key::Delete,
        "Tab" => Key::Tab,
        "Escape" => Key::Escape,
        "Home" => Key::Home,
        "End" => Key::End,
        "PageUp" => Key::PageUp,
        "PageDown" => Key::PageDown,
        "ArrowUp" => Key::UpArrow,
        "ArrowDown" => Key::DownArrow,
        "ArrowLeft" => Key::LeftArrow,
        "ArrowRight" => Key::RightArrow,
        "Shift" => Key::Shift,
        "Control" => Key::Control,
        "Alt" => Key::Alt,
        t if t.chars().count() == 1 && !t.chars().next()?.is_control() => {
            Key::Unicode(t.chars().next()?)
        }
        _ => return None,
    })
}

fn modifiers(
    e: &mut Enigo,
    keys: &mut Vec<Key>,
    mask: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    // Meta and system shortcuts stay local to the viewer.
    if mask > 7 {
        return Err("unsupported modifier".into());
    }
    for (bit, k) in [(1, Key::Shift), (2, Key::Control), (4, Key::Alt)] {
        if (mask & bit != 0) != keys.contains(&k) {
            if mask & bit != 0 {
                e.key(k, Direction::Press)?;
                keys.push(k)
            } else {
                e.key(k, Direction::Release)?;
                keys.retain(|x| *x != k)
            }
        }
    }
    Ok(())
}

fn validate_text(text: &str) -> Result<(), Box<dyn std::error::Error>> {
    if text.is_empty()
        || text.chars().count() > 32
        || text
            .chars()
            .any(|c| c.is_control() && !matches!(c, '\n' | '\t'))
    {
        return Err("invalid text".into());
    }
    Ok(())
}

fn insert(e: &mut Enigo, text: &str) -> Result<(), Box<dyn std::error::Error>> {
    validate_text(text)?;
    for c in text.chars() {
        match c {
            '\n' => e.key(Key::Return, Direction::Click)?,
            '\t' => e.key(Key::Tab, Direction::Click)?,
            _ => {
                #[cfg(target_os = "linux")]
                {
                    // X11 does not automatically infer Shift for Unicode keysyms.
                    let upper = "!@#$%^&*()_+{}|:\"<>?~";
                    let base = "1234567890-=[]\\;',./`";
                    let shift = c.is_ascii_uppercase() || upper.contains(c);
                    let physical = upper
                        .find(c)
                        .map_or(c.to_ascii_lowercase(), |i| char::from(base.as_bytes()[i]));
                    if shift {
                        e.key(Key::Shift, Direction::Press)?;
                    }
                    let result = e.key(Key::Unicode(physical), Direction::Click);
                    if shift {
                        e.key(Key::Shift, Direction::Release)?;
                    }
                    result?;
                }
                #[cfg(not(target_os = "linux"))]
                e.text(&c.to_string())?;
            }
        }
    }
    Ok(())
}
// Poll only while an approved agent controls this desktop. A held local
// button keeps the agent out even when the host is stationary during a drag.
#[cfg(target_os = "linux")]
struct Pointer(x11rb::rust_connection::RustConnection, u32);
#[cfg(target_os = "linux")]
impl Pointer {
    fn open() -> Result<Self, Box<dyn std::error::Error>> {
        use x11rb::connection::Connection;
        let (conn, n) = x11rb::connect(None)?;
        let root = conn.setup().roots[n].root;
        Ok(Self(conn, root))
    }
    fn read(&self, _: &Enigo) -> Result<((i32, i32), u8), Box<dyn std::error::Error>> {
        use x11rb::protocol::xproto::ConnectionExt;
        let point = self.0.query_pointer(self.1)?.reply()?;
        Ok((
            (point.root_x.into(), point.root_y.into()),
            ((u16::from(point.mask) >> 8) & 7) as u8,
        ))
    }
}
#[cfg(not(target_os = "linux"))]
struct Pointer;
#[cfg(not(target_os = "linux"))]
impl Pointer {
    fn open() -> Result<Self, Box<dyn std::error::Error>> {
        Ok(Self)
    }
    fn read(&self, e: &Enigo) -> Result<((i32, i32), u8), Box<dyn std::error::Error>> {
        #[cfg(target_os = "windows")]
        let down = |n: i32| unsafe {
            windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState([1, 4, 2][n as usize])
                < 0
        };
        #[cfg(target_os = "macos")]
        let down = |n: i32| {
            #[link(name = "CoreGraphics", kind = "framework")]
            unsafe extern "C" {
                fn CGEventSourceButtonState(state: i32, button: u32) -> bool;
            }
            unsafe { CGEventSourceButtonState(0, [0, 2, 1][n as usize]) }
        };
        #[cfg(not(any(target_os = "macos", target_os = "windows")))]
        let down = |_: i32| false;
        Ok((
            e.location()?,
            u8::from(down(0)) | u8::from(down(1)) << 1 | u8::from(down(2)) << 2,
        ))
    }
}

// Remote keyboard submissions only. Never request document contents or use the
// clipboard. A timed-out insertion may already have applied, so never retry it.
#[cfg(windows)]
mod notepad {
    use windows_sys::Win32::{Foundation::HWND, UI::WindowsAndMessaging::*};

    #[derive(Default)]
    pub(super) struct Target {
        field: HWND,
        caret: Option<u32>,
    }

    fn class(hwnd: HWND) -> String {
        let mut buf = [0u16; 64];
        let n = unsafe { GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
        String::from_utf16_lossy(&buf[..n as usize])
    }

    pub(super) fn foreground() -> bool {
        class(unsafe { GetForegroundWindow() }) == "Notepad"
    }

    fn focus() -> Option<(HWND, HWND)> {
        let mut info: GUITHREADINFO = unsafe { std::mem::zeroed() };
        info.cbSize = std::mem::size_of::<GUITHREADINFO>() as u32;
        if unsafe { GetGUIThreadInfo(0, &mut info) } == 0
            || info.hwndFocus.is_null()
            || info.hwndActive != unsafe { GetForegroundWindow() }
        {
            return None;
        }
        Some((info.hwndActive, info.hwndFocus))
    }

    fn send(field: HWND, msg: u32, w: usize, l: isize) -> Option<()> {
        let mut result = 0;
        let ok = unsafe {
            SendMessageTimeoutW(
                field,
                msg,
                w,
                l,
                SMTO_ABORTIFHUNG | SMTO_BLOCK | SMTO_ERRORONEXIT,
                750,
                &mut result,
            )
        };
        (ok != 0).then_some(())
    }

    fn selection(field: HWND) -> Option<(u32, u32)> {
        let (mut start, mut end) = (u32::MAX, u32::MAX);
        send(
            field,
            0xb0,
            (&mut start as *mut u32) as usize,
            (&mut end as *mut u32) as isize,
        )?;
        (start <= end && end != u32::MAX).then_some((start, end))
    }

    impl Target {
        // Some(false) uses regular keyboard delivery in other applications.
        // None cancels the send and requests a manual resume.
        pub(super) fn insert(&mut self, text: &str, first: bool) -> Option<bool> {
            let (parent, field) = focus()?;
            if first {
                self.field = field;
                self.caret = None;
            }
            if field != self.field {
                return None;
            }
            if class(parent) != "Notepad" {
                return Some(false);
            }
            let classic = match class(field).as_str() {
                "Edit" => true,
                "RichEditD2DPT" | "RichEditD2D" => false,
                _ => return Some(false),
            };
            let style = unsafe { GetWindowLongW(field, GWL_STYLE) };
            if style & (ES_PASSWORD | ES_READONLY) != 0 || style & ES_MULTILINE == 0 {
                return None;
            }
            let (start, end) = selection(field)?;
            if self
                .caret
                .is_some_and(|expected| start != expected || end != expected)
            {
                return None;
            }
            let normalized = text.replace('\n', if classic { "\r\n" } else { "\r" });
            let mut units: Vec<u16> = normalized.encode_utf16().collect();
            let expected = start.checked_add(units.len() as u32)?;
            units.push(0);
            if focus()? != (parent, field) {
                return None;
            }
            // EM_REPLACESEL with undo enabled. Windows marshals this system
            // message to the focused control, preserving Unicode and newlines.
            send(field, 0xc2, 1, units.as_ptr() as isize)?;
            if selection(field)? != (expected, expected) || focus()? != (parent, field) {
                return None;
            }
            self.caret = Some(expected);
            Some(true)
        }
    }
}

// Keep ordinary printable keys on the same synchronous path as bulk text
// in Notepad. Never retry an uncertain write via the keyboard.
fn printable(
    e: &mut Enigo,
    text: &str,
    event: &serde_json::Value,
) -> Result<bool, Box<dyn std::error::Error>> {
    #[cfg(windows)]
    if notepad::foreground() {
        match notepad::Target::default().insert(text, true) {
            Some(true) => return Ok(true),
            Some(false) => (),
            None => {
                if let Some(id) = event["receipt"].as_u64() {
                    println!("interrupted {id}");
                    io::stdout().flush()?;
                    return Ok(false);
                }
                return Err("unconfirmed printable input".into());
            }
        }
    }
    // Browser games commonly handle KeyboardEvent.code rather than text.
    // Keep digit taps physical even when Delivery batched several ordinary
    // keys. Bulk Remote keyboard never takes this branch.
    #[cfg(windows)]
    if text.bytes().all(|c| c.is_ascii_digit()) && !text.is_empty() {
        use windows_sys::Win32::UI::{
            Input::KeyboardAndMouse::{GetKeyboardLayout, VkKeyScanExW},
            WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId},
        };
        let hwnd = unsafe { GetForegroundWindow() };
        let thread = unsafe { GetWindowThreadProcessId(hwnd, std::ptr::null_mut()) };
        let layout = unsafe { GetKeyboardLayout(thread) };
        if thread != 0
            && text
                .bytes()
                .all(|b| unsafe { VkKeyScanExW(b as u16, layout) } == b as i16)
        {
            let digits = [
                Key::Num0,
                Key::Num1,
                Key::Num2,
                Key::Num3,
                Key::Num4,
                Key::Num5,
                Key::Num6,
                Key::Num7,
                Key::Num8,
                Key::Num9,
            ];
            for b in text.bytes() {
                if unsafe { GetForegroundWindow() } != hwnd {
                    return Err("digit destination changed".into());
                }
                e.key(digits[(b - b'0') as usize], Direction::Click)?;
            }
            return Ok(true);
        }
    }
    #[cfg(not(windows))]
    let _ = event;
    insert(e, text)?;
    Ok(true)
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    if std::env::args().nth(1).as_deref() != Some("--attended")
        || std::env::var_os("WAYLAND_DISPLAY").is_some()
    {
        return Err("Requires an attended desktop".into());
    }
    let mut e = Enigo::new(&Settings {
        linux_delay: 0,
        open_prompt_to_get_permissions: false,
        ..Default::default()
    })?;
    let size = e.main_display()?;
    let pointer = if std::env::args().nth(2).as_deref() == Some("--agent-priority") {
        Some(Pointer::open()?)
    } else {
        None
    };
    let mut expected = if pointer.is_some() {
        Some(e.location()?)
    } else {
        None
    };
    // A posted Quartz move can be observed after move_mouse returns.
    // Match only recently dispatched destinations, never a blanket grace interval.
    let mut pending_moves = std::collections::VecDeque::<(std::time::Instant, (i32, i32))>::new();
    let mut releasing: Option<(std::time::Instant, u8)> = None;
    let mut local: Option<std::time::Instant> = None;
    let mut buttons = Vec::new();
    let mut keys = Vec::new();
    let mut next_offset = None;
    #[cfg(windows)]
    let mut destination = notepad::Target::default();
    let mut input = io::stdin().lock();
    println!("ready");
    io::stdout().flush()?;
    loop {
        let mut line = String::new();
        if input.by_ref().take(512).read_line(&mut line)? == 0 || !line.ends_with('\n') {
            break;
        }
        let v: Value = serde_json::from_str(&line)?;
        if let Some(pointer) = &pointer {
            let (now, mask) = pointer.read(&e)?;
            let injected = u8::from(buttons.contains(&Button::Left))
                | u8::from(buttons.contains(&Button::Middle)) << 1
                | u8::from(buttons.contains(&Button::Right)) << 2;
            let mut moved = expected.is_some_and(|p| p != now);
            if cfg!(target_os = "macos") && moved {
                if let Some(index) = pending_moves.iter().position(|(time, p)| {
                    time.elapsed().as_millis() < 120
                        && p.0.abs_diff(now.0) <= 1
                        && p.1.abs_diff(now.1) <= 1
                }) {
                    pending_moves.drain(..=index);
                    moved = false;
                }
            }
            let mut extra = mask & !injected;
            if let Some((time, bit)) = releasing {
                if time.elapsed().as_millis() < 80 && extra & bit != 0 {
                    extra &= !bit
                } else {
                    releasing = None
                }
            }
            if moved || extra != 0 {
                pending_moves.clear();
                if local.is_none() {
                    for b in buttons.drain(..) {
                        e.button(b, Direction::Release)?
                    }
                    for k in keys.drain(..) {
                        e.key(k, Direction::Release)?
                    }
                    println!("local");
                    io::stdout().flush()?;
                }
                local = Some(std::time::Instant::now());
            }
            expected = Some(now);
            if let Some(last) = local {
                if v["op"] == "poll" && last.elapsed() >= std::time::Duration::from_millis(1250) {
                    println!("idle");
                    local = None;
                }
                if let Some(id) = v["receipt"].as_u64() {
                    println!("skipped {id}")
                }
                io::stdout().flush()?;
                continue;
            }
            if v["op"] == "poll" {
                continue;
            }
        }
        // Recovery resets held keys, but a confirmed text prefix remains valid.
        if v["op"] == "key" || v["op"] == "button" {
            next_offset = None;
        }
        match v["op"].as_str() {
            Some("reset") => {
                for b in buttons.drain(..) {
                    e.button(b, Direction::Release)?
                }
                for k in keys.drain(..) {
                    e.key(k, Direction::Release)?
                }
            }
            Some("text") => {
                modifiers(&mut e, &mut keys, 0)?;
                let text = v["text"].as_str().unwrap_or("");
                validate_text(text)?;
                if let (Some(offset), Some(id)) = (v["offset"].as_u64(), v["receipt"].as_u64()) {
                    let count = text.chars().count() as u64;
                    let valid =
                        offset <= 32768 - count && (offset == 0 || next_offset == Some(offset));
                    #[cfg(windows)]
                    let handled = if valid {
                        destination.insert(text, offset == 0)
                    } else {
                        None
                    };
                    #[cfg(not(windows))]
                    let handled = valid.then_some(false);
                    let Some(handled) = handled else {
                        next_offset = None;
                        println!("interrupted {id}");
                        io::stdout().flush()?;
                        continue;
                    };
                    if !handled {
                        insert(&mut e, text)?
                    }
                    next_offset = Some(offset + count);
                } else {
                    next_offset = None;
                    if !printable(&mut e, text, &v)? {
                        continue;
                    }
                }
            }
            Some("key") => {
                let Some(k) = key(v["key"].as_str().unwrap_or("")) else {
                    continue;
                };
                if let Some(mask) = v["mods"].as_u64() {
                    modifiers(&mut e, &mut keys, mask)?;
                }
                if v["down"] == true
                    && matches!(k, Key::Unicode(_))
                    && !keys.contains(&Key::Control)
                    && !keys.contains(&Key::Alt)
                    && v["glyph"]
                        .as_str()
                        .is_some_and(|g| matches!(key(g), Some(Key::Unicode(_))))
                {
                    let shift = keys.contains(&Key::Shift);
                    modifiers(&mut e, &mut keys, 0)?;
                    if !printable(&mut e, v["glyph"].as_str().unwrap(), &v)? {
                        continue;
                    }
                    if shift {
                        modifiers(&mut e, &mut keys, 1)?;
                    }
                } else if v["down"] == true {
                    if keys.len() >= 12 && !keys.contains(&k) {
                        return Err("key limit".into());
                    }
                    if !keys.contains(&k) && keys.len() < 12 {
                        e.key(k, Direction::Press)?;
                        keys.push(k)
                    }
                } else if keys.contains(&k) {
                    e.key(k, Direction::Release)?;
                    keys.retain(|x| *x != k)
                }
            }
            Some("move" | "button" | "wheel") => {
                let Some((x, y)) = point(&v, size) else {
                    continue;
                };
                e.move_mouse(x, y, Coordinate::Abs)?;
                if pointer.is_some() && cfg!(target_os = "macos") {
                    if pending_moves.len() >= 32 {
                        pending_moves.pop_front();
                    }
                    pending_moves.push_back((std::time::Instant::now(), (x, y)));
                } else if pointer.is_some() {
                    expected = Some(e.location()?)
                }
                if v["op"] == "button" {
                    let b = match v["button"].as_u64() {
                        Some(0) => Button::Left,
                        Some(1) => Button::Middle,
                        Some(2) => Button::Right,
                        _ => continue,
                    };
                    if v["down"] == true {
                        if !buttons.contains(&b) {
                            e.button(b, Direction::Press)?;
                            buttons.push(b)
                        }
                    } else if buttons.contains(&b) {
                        e.button(b, Direction::Release)?;
                        if cfg!(target_os = "macos") {
                            releasing = Some((
                                std::time::Instant::now(),
                                match b {
                                    Button::Left => 1,
                                    Button::Middle => 2,
                                    _ => 4,
                                },
                            ));
                        }
                        buttons.retain(|x| *x != b)
                    }
                } else if v["op"] == "wheel" {
                    let dy = v["dy"].as_i64().unwrap_or(0).clamp(-5, 5) as i32;
                    if dy != 0 {
                        e.scroll(dy, Axis::Vertical)?
                    }
                }
            }
            _ => break,
        }
        if let Some(id) = v["receipt"].as_u64() {
            println!("{id}");
            io::stdout().flush()?;
        }
    }
    for k in keys {
        let _ = e.key(k, Direction::Release);
    }
    for b in buttons {
        let _ = e.button(b, Direction::Release);
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn bounds() {
        assert_eq!(
            point(&json!({"u":0.5,"v":0.25}), (1920, 1080)),
            Some((960, 270))
        );
        for bad in [1.0, -0.1, 2.0] {
            assert!(point(&json!({"u":bad,"v":0}), (100, 100)).is_none())
        }
    }
    #[test]
    fn allowed_keys() {
        assert!(key("Enter").is_some());
        assert!(key("a").is_some());
        for k in ["", "Meta", "hello", "\n"] {
            assert!(key(k).is_none())
        }
    }
}
