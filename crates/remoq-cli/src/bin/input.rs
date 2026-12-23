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
            Some("key") => {
                let Some(k) = key(v["key"].as_str().unwrap_or("")) else {
                    continue;
                };
                if v["down"] == true {
                    // Preserve the exact printable character on Windows and
                    // macOS while keeping shortcuts as physical key presses.
                    #[cfg(any(target_os = "windows", target_os = "macos"))]
                    if matches!(k, Key::Unicode(_))
                        && !keys.contains(&Key::Control)
                        && !keys.contains(&Key::Alt)
                    {
                        if let Some(glyph) = v["glyph"]
                            .as_str()
                            .filter(|s| matches!(key(s), Some(Key::Unicode(_))))
                        {
                            e.text(glyph)?;
                            continue;
                        }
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
