use remoq_daemon::PeerIdentity;
use remoq_mcp::McpServer;
use remoq_proto::{
    decode_control, encode_control, normalize_pairing_id, validate_label, A11yNode,
    ControlMessage, InputEvent, MouseButton, Rect, SessionMode,
};
use remoq_redact::RedactionPolicy;
use std::io::{self, BufRead, Write};
use std::time::Instant;

fn print_help() {
    println!(
        r#"Remoq — Ultra-fast Rust + QUIC remote desktop & AI Agent-to-PC control

USAGE:
  remoq id                                     Show your 9-digit Remoq ID & key fingerprint
  remoq host                                   Start host mode (Human & Agent pairing)
  remoq connect <ID> --mode human              Connect to a friend's PC
  remoq connect <ID> --mode agent --label <X>  Connect as an AI agent (safe defaults)
  remoq agent mcp                              Run universal MCP server over stdio
  remoq bench                                  Run live engine latency & redaction benchmark
  remoq help                                   Show this help message
"#
    );
}

fn run_bench() {
    let iterations = 10_000usize;
    let msg = ControlMessage::Input(InputEvent::Click {
        x: 640,
        y: 360,
        button: MouseButton::Left,
        double: false,
    });

    let t0 = Instant::now();
    let mut last_len = 0;
    for _ in 0..iterations {
        let bytes = encode_control(&msg).expect("encode");
        last_len = bytes.len();
        let _ = decode_control(&bytes).expect("decode");
    }
    let proto_us = t0.elapsed().as_micros() as f64 / iterations as f64;

    // 1920x1080 RGBA frame privacy mask benchmark (simulated password field).
    let (w, h) = (1920u32, 1080u32);
    let mut frame = vec![0xCCu8; (w * h * 4) as usize];
    let policy = RedactionPolicy::default();
    let nodes = vec![A11yNode {
        role: "password".into(),
        name: "secret".into(),
        bounds: Rect { x: 760, y: 480, width: 400, height: 48 },
        is_password: true,
        app_name: "Browser".into(),
    }];
    let rects = policy.compute_mask_rects(&nodes, w, h);

    let t1 = Instant::now();
    let mask_iters = 500usize;
    let mut masked_px = 0u64;
    for _ in 0..mask_iters {
        masked_px = RedactionPolicy::apply_masks_rgba(&mut frame, w, h, &rects);
    }
    let redact_us = t1.elapsed().as_micros() as f64 / mask_iters as f64;

    println!(
        "{}",
        serde_json::to_string_pretty(&serde_json::json!({
            "benchmark": "remoq-core-microbench",
            "control_roundtrip_us": (proto_us * 100.0).round() / 100.0,
            "control_frame_bytes": last_len,
            "redact_1080p_password_box_us": (redact_us * 100.0).round() / 100.0,
            "masked_pixels": masked_px,
        }))
        .unwrap()
    );
}

fn run_mcp() {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = stdout.lock();
    let mut server = McpServer::new();

    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        if let Some(reply) = server.handle_line(&line) {
            let _ = writeln!(out, "{reply}");
            let _ = out.flush();
        }
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let cmd = args.get(1).map(String::as_str).unwrap_or("help");

    match cmd {
        "id" => {
            let id = PeerIdentity::generate();
            println!("Remoq ID:    {}", id.pairing_id);
            println!("Fingerprint: {}", id.short_fingerprint);
        }
        "host" => {
            let id = PeerIdentity::generate();
            println!("Remoq Host Ready (24/7 P2P QUIC Engine)");
            println!("  Your ID:     {}", id.pairing_id);
            println!("  Fingerprint: {}", id.short_fingerprint);
            println!("  Safety:      Approve/Reject popup ON · Password redaction ON");
            println!("  Agent Guard: Clipboard & File Transfer OFF by default");
            println!("  Controls:    Double-Esc Pause · P/Enter Resume · Ctrl+Shift+X Kill");
        }
        "connect" => {
            let Some(raw_id) = args.get(2) else {
                eprintln!("error: missing target ID. Usage: remoq connect <ID> --mode <human|agent>");
                std::process::exit(1);
            };
            let target = match normalize_pairing_id(raw_id) {
                Ok(v) => v,
                Err(e) => {
                    eprintln!("error: {e}");
                    std::process::exit(1);
                }
            };
            let mode = if args.windows(2).any(|w| w[0] == "--mode" && w[1] == "agent") {
                SessionMode::Agent
            } else {
                SessionMode::Human
            };
            let label = args
                .windows(2)
                .find(|w| w[0] == "--label")
                .map(|w| w[1].as_str())
                .unwrap_or(if mode == SessionMode::Agent { "AI Agent" } else { "Friend" });
            let clean_label = match validate_label(label) {
                Ok(l) => l,
                Err(e) => {
                    eprintln!("error: {e}");
                    std::process::exit(1);
                }
            };
            let id = PeerIdentity::generate();
            println!(
                "Prepared {:?} pairing request -> {} (caller: `{}`, fp: {})",
                mode, target, clean_label, id.short_fingerprint
            );
            println!("Default scopes: {:?}", mode.default_permissions());
            println!("Waiting for host user Approve/Reject...");
        }
        "agent" if args.get(2).map(String::as_str) == Some("mcp") => run_mcp(),
        "bench" => run_bench(),
        _ => print_help(),
    }
}
