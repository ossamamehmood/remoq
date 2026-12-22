// The browser receives a single invitation, never an interface to the OS.
use std::{
    io::{self, Read, Write},
    net::{TcpListener, TcpStream},
    time::{Duration, Instant},
};
const JS: &str = include_str!("../../../apps/web/build/session.js");
const CSS: &str = include_str!("../../../apps/web/build/session.css");

fn handle(mut socket: TcpStream, authority: &str, key: &str, body: &str) -> io::Result<bool> {
    // Winsock can inherit nonblocking mode from the listening socket.
    socket.set_nonblocking(false)?;
    let limit = Some(Duration::from_secs(2));
    socket.set_read_timeout(limit)?;
    socket.set_write_timeout(limit)?;
    let mut bytes = [0; 8192];
    let mut n = 0;
    let until = Instant::now() + Duration::from_secs(2);
    while !bytes[..n].ends_with(b"\r\n\r\n") {
        if n == bytes.len() || Instant::now() >= until {
            return Ok(false);
        }
        let read = socket.read(&mut bytes[n..])?;
        if read == 0 {
            return Ok(false);
        }
        n += read;
    }
    let request = std::str::from_utf8(&bytes[..n]).map_err(|_| io::ErrorKind::InvalidData)?;
    let has = |name: &str, value: &str| {
        request.lines().skip(1).any(|line| {
            line.split_once(':')
                .is_some_and(|(k, v)| k.eq_ignore_ascii_case(name) && v.trim() == value)
        })
    };
    if !has("Host", authority) {
        return Ok(false);
    }
    let claim = request.starts_with("POST /claim HTTP/1.1\r\n")
        && has("Origin", &format!("http://{authority}"))
        && has("X-Remoq-Launch", key);
    let headers = "Cache-Control: no-store\r\nConnection: close\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY";
    if claim {
        write!(
            socket,
            "HTTP/1.1 200 OK\r\n{headers}\r\nContent-Type: application/json\r\n\r\n{body}"
        )?;
    } else if request.starts_with("GET / HTTP/1.1\r\n") {
        write!(
            socket,
            "HTTP/1.1 200 OK\r\n{headers}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src blob:; connect-src 'self' https://0.peerjs.com wss://0.peerjs.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'\r\n\r\n<!doctype html><meta charset=utf-8><title>Remoq · Session</title><style>{CSS}</style><header><strong>Remoq</strong> View-only tab sharing</header><main id=root>Opening session…</main><script>{JS}</script>"
        )?;
    } else {
        write!(socket, "HTTP/1.1 403 Forbidden\r\n{headers}\r\n\r\n")?;
    }
    Ok(claim)
}

pub fn serve(key: String, body: String) -> io::Result<String> {
    let listener = TcpListener::bind(("127.0.0.1", 0))?;
    listener.set_nonblocking(true)?;
    let authority = listener.local_addr()?.to_string();
    let url = format!("http://{authority}/#{key}");
    std::thread::spawn(move || {
        let until = Instant::now() + Duration::from_secs(45);
        while Instant::now() < until {
            match listener.accept() {
                Ok((socket, _)) => {
                    if handle(socket, &authority, &key, &body).unwrap_or(false) {
                        break;
                    }
                }
                Err(e) if e.kind() == io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(20))
                }
                Err(_) => break,
            }
        }
    });
    Ok(url)
}
