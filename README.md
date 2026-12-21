<p align="center">
  <img src="./assets/remoq-film-highlight.webp" alt="Remoq — Your PC, at the speed of QUIC" width="100%" />
</p>

<h1 align="center">Remoq</h1>

<p align="center">
  <b>Your PC, at the speed of QUIC.</b><br />
  Ultra-fast Rust remote desktop &amp; secure AI Agent-to-PC control — zero local agent install, <b>534 KB</b> binary.
</p>

<p align="center">
  <a href="https://remoq.vercel.app"><b>Website</b></a> &nbsp;·&nbsp;
  <a href="#two-modes">Two Modes</a> &nbsp;·&nbsp;
  <a href="#universal-ai-agent-support">AI Agents (MCP)</a> &nbsp;·&nbsp;
  <a href="#security--cloudflare-audit">Security</a> &nbsp;·&nbsp;
  <a href="#benchmarks">Benchmarks</a> &nbsp;·&nbsp;
  <a href="./docs/design/BRAND.md">Brand Kit</a>
</p>

<p align="center">
  <img alt="License Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-1F2937?style=flat-square" />
  <img alt="Rust" src="https://img.shields.io/badge/core-Rust%20%2B%20QUIC-22D3EE?style=flat-square" />
  <img alt="Binary Size" src="https://img.shields.io/badge/binary-534%20KB-10B981?style=flat-square" />
  <img alt="Security Audit" src="https://img.shields.io/badge/audit-Cloudflare%20Security%20Audit-F59E0B?style=flat-square" />
</p>

---

## Why Remoq?

Legacy remote desktop apps hang on sluggish TCP relays and drop sessions randomly. Worse, modern AI computer-use agents often ask you to *install them directly inside your personal computer*—giving them broad access to your files, shells, and tokens.

**Remoq** flips the model:
- **Pure Rust & ultra-lightweight (`534 KB`):** Built for both personal PCs and space/RAM-constrained AI agent sandboxes.
- **Zero local agent install:** Agents run Remoq on *their own* environment and connect strictly over an encrypted remote session boundary.
- **Built for 24/7 continuous work:** Identity-based QUIC architecture with bounded ring buffers and exponential-jitter auto-reconnect (`Live ⇄ Paused → Reconnecting`), never terminating until *you* click **Stop (`×`)** or hit **`Ctrl+Shift+X`**.

---

## Two Modes

| Mode | Who Uses It | How It Works | Default Permissions |
| :--- | :--- | :--- | :--- |
| **Human Mode** | Friends, teammates, IT help | Both people run Remoq, share a 9-digit ID, approve the popup | Screen, Input, Password Redaction ON, Clipboard ON, Files OFF |
| **Agent Mode** | **ChatGPT Dots, Claude Duet, Grok Bot, Muse, Hermes, Claude Code, Cursor, any MCP agent** | Agent downloads the `534 KB` Remoq binary / runs `remoq agent mcp`, pastes your ID, waits for your **Approve / Reject** | Screen, Input, **Password Redaction FORCED ON**, A11y Tree ON, **Clipboard OFF**, **Files OFF** |

---

## Universal AI Agent Support

Remoq ships a zero-dependency **Model Context Protocol (MCP)** JSON-RPC 2.0 server (`remoq agent mcp`) exposing 12 tools:

- `remoq_connect` · `remoq_status` · `remoq_disconnect`
- `remoq_screenshot` · `remoq_ui_tree` · `remoq_wait_for_change`
- `remoq_click` · `remoq_move` · `remoq_drag` · `remoq_scroll` · `remoq_type` · `remoq_key`

Works out of the box with **ChatGPT Dots**, **Claude Duet**, **Grok Bot**, **Muse**, **Hermes**, **Claude Desktop/Code**, **Cursor**, and any custom agent.

```json
{
  "mcpServers": {
    "remoq": {
      "command": "remoq",
      "args": ["agent", "mcp"]
    }
  }
}
```

---

## Quick Start

```bash
# Build lightweight release binary (534 KB stripped)
cargo build --release --bin remoq

# Check your persistent 9-digit ID & Ed25519 fingerprint
./target/release/remoq id

# Start Host mode
./target/release/remoq host

# Connect as a Friend (Human Mode)
./target/release/remoq connect 741-902-518 --mode human

# Connect as an AI Agent (Agent Mode)
./target/release/remoq connect 741-902-518 --mode agent --label "Muse"

# Start universal MCP server over stdio
./target/release/remoq agent mcp

# Run core latency & redaction benchmark
./target/release/remoq bench
```

---

## Human-in-the-Loop Controls

- **Approve / Reject Popup:** Shows caller badge (`AI AGENT` / `HUMAN`), verified Ed25519 short fingerprint, and granular capability toggles before any frame or click flows.
- **Always-on-Top Translucent Top HUD Bar:** Sits unobtrusively over full-screen tools showing `LIVE` (emerald), `PAUSED` (amber), or `RECONNECTING`.
- **Pause Immediately:** **`Double-Esc`** (default, safe inside editors) or **`Single-Esc`** freezes all remote input and frames without dropping the session.
- **Resume Instantly:** **`P`** or **`Enter`** resumes immediately.
- **Hard Kill Switch:** **`×`** button or **`Ctrl+Shift+X`** revokes session scopes and terminates immediately.

---

## Security & Cloudflare Audit

Remoq was audited using the [`cloudflare/security-audit-skill`](https://github.com/cloudflare/security-audit-skill) six-phase methodology. All findings (`F-01`–`F-04`) are remediated and verified.

- **Threat Model:** [`docs/security/THREAT-MODEL.md`](docs/security/THREAT-MODEL.md)
- **Audit Report:** [`docs/security/SECURITY-AUDIT-REPORT.md`](docs/security/SECURITY-AUDIT-REPORT.md)
- **Pre-Encode Password Masking:** Opaque `#09090B` masking over password inputs + default password-manager denylist (1Password, Bitwarden, KeePass, Keychain, etc.) + `[REDACTED]` accessibility text.
- **Zero `unsafe` Rust** across all workspace crates.
- **SHA-256 Hash-Chained Audit Log** inside a bounded ring buffer.

---

## Benchmarks

Measured with `./target/release/remoq bench`:

| Metric | Measured Value |
| :--- | ---: |
| Stripped Rust Release Binary | **534 KB** |
| Control Frame Size (`InputEvent::Click`) | **78 bytes** |
| Control Encode + Decode Roundtrip | **1.67 µs** |
| 1080p Password-Box Pixel Redaction (22,848 px) | **18.6 µs** |

---

## Open-Source Ecosystem & Design References

Remoq builds cleanly on MIT / Apache-2.0 foundations and studies established architectures:

- **Design System:** [`ossamamehmood/Design-Intelligence`](https://github.com/ossamamehmood/Design-Intelligence) (MIT)
- **Transport / P2P QUIC:** [`n0-computer/iroh`](https://github.com/n0-computer/iroh) (Apache-2.0) · [`moq-dev/moq`](https://github.com/moq-dev/moq) (Apache-2.0)
- **Desktop Shell:** [`tauri-apps/tauri`](https://github.com/tauri-apps/tauri) (Apache-2.0)
- **Capture & Input:** [`Itz-Agasta/pinray`](https://github.com/Itz-Agasta/pinray) (MIT) · [`NiiightmareXD/windows-capture`](https://github.com/NiiightmareXD/windows-capture) (MIT) · [`nashaofu/xcap`](https://github.com/nashaofu/xcap) (Apache-2.0) · [`enigo-rs/enigo`](https://github.com/enigo-rs/enigo) (MIT)
- **AI Computer Use & MCP:** [`barry-ran/QuickDesk`](https://github.com/barry-ran/QuickDesk) (MIT) · [`trycua/cua`](https://github.com/trycua/cua) (MIT) · [`munimtechnologies/munim-computer-use`](https://github.com/munimtechnologies/munim-computer-use) (Apache-2.0)
- **Security Audit Methodology:** [`cloudflare/security-audit-skill`](https://github.com/cloudflare/security-audit-skill) (MIT)
- **Architectural References (studied, no code copied):** [`rustdesk/rustdesk`](https://github.com/rustdesk/rustdesk) (AGPL-3.0) · [`SunshineStream/Sunshine`](https://github.com/SunshineStream/Sunshine) (GPL-3.0) · [`moonlight-stream/moonlight-qt`](https://github.com/moonlight-stream/moonlight-qt) (GPL-3.0) · [`Devolutions/IronRDP`](https://github.com/Devolutions/IronRDP) (Apache-2.0)

---

## License

Licensed under the [Apache License 2.0](LICENSE).
