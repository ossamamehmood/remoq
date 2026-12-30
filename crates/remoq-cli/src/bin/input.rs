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

fn insert(e: &mut Enigo, text: &str) -> Result<(), Box<dyn std::error::Error>> {
    if text.is_empty()
        || text.chars().count() > 32
        || text
            .chars()
            .any(|c| c.is_control() && !matches!(c, '\n' | '\t'))
    {
        return Err("invalid text".into());
    }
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
    let mut buttons = Vec::new();
    let mut keys = Vec::new();
    let mut input = io::stdin().lock();
    println!("ready");
    io::stdout().flush()?;
    loop {
        let mut line = String::new();
        if input.by_ref().take(512).read_line(&mut line)? == 0 || !line.ends_with('\n') {
            break;
        }
        let v: Value = serde_json::from_str(&line)?;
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
                insert(&mut e, v["text"].as_str().unwrap_or(""))?;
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
                    insert(&mut e, v["glyph"].as_str().unwrap())?;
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
