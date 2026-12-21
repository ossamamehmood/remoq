# Remoq Brand & Design Guidelines

> Crafted following [`ossamamehmood/Design-Intelligence`](https://github.com/ossamamehmood/Design-Intelligence) principles: crisp contrast, one focal point per screen, dark-precision engineering aesthetic, and zero visual clutter.

## 1. Brand Identity
- **Name:** `Remoq` (always capitalized in prose, lowercase `remoq` for CLI/repo/URL)
- **Etymology:** **Remo**te + **Q**UIC
- **Pronunciation:** *"ree-mock"*
- **Primary Tagline:** *Your PC, at the speed of QUIC.*
- **Subhead:** *Give humans or AI agents hands on your screen — without handing over your computer.*
- **GitHub:** `https://github.com/ossamamehmood/remoq`
- **Web:** `https://remoq.vercel.app`

## 2. Color Tokens
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--bg-void` | `#09090B` | Primary canvas, privacy redaction mask |
| `--bg-surface` | `#111114` | Cards, panels, desktop shell background |
| `--bg-elevated` | `#18181C` | Modals, Approve/Reject sheet, HUD glass |
| `--border-subtle` | `#27272A` | Hairline 1px borders |
| `--text-primary` | `#FAFAFA` | Headlines, IDs, key metrics |
| `--text-secondary` | `#A1A1AA` | Supporting copy, labels |
| `--accent-cyan` | `#22D3EE` | Primary brand accent, QUIC speed, active links |
| `--accent-emerald` | `#10B981` | `LIVE` status, verified fingerprint, Approve CTA |
| `--accent-amber` | `#F59E0B` | `PAUSED` state, `Esc` pause button |
| `--accent-rose` | `#F43F5E` | `KILL / STOP (×)`, Reject CTA, blocked scopes |

## 3. Typography
- **Display / Headings:** `Space Grotesk` (700/600, tight tracking `-0.03em`)
- **UI Body:** `Inter` (400/500/600, crisp legibility down to 13px)
- **IDs, Telemetry, CLI & MCP:** `JetBrains Mono` / `Geist Mono` (`tabular-nums` for 9-digit pairing IDs and live ms/FPS counters)

## 4. Logo Mark
A geometric rounded square housing a razor-sharp **portal ring `Q`** with a diagonal cyan vector tail representing an ultra-fast remote cursor entering a screen. Works cleanly at `16px` tray icon, `32px` favicon, and `512px` app icon.

## 5. Software UI Rules (Desktop App & HUD)
- **Two Explicit Modes:** Launch screen clearly separates **Human Mode** (friend-to-friend) and **Agent Mode** (AI agent connecting outward via ID + MCP/CLI).
- **Anti-Spoofing Approval Modal:** Shows caller badge (`AI AGENT` or `HUMAN`), verified Ed25519 fingerprint, safe-default permission toggles (Clipboard & Files OFF for agents), and unambiguous **Approve** / **Reject**.
- **Always-on-Top Top HUD Pill:** Max height `38px`, translucent obsidian glass (`rgba(17,17,20,0.88)` + `backdrop-filter: blur(12px)`), always visible over full-screen video/design apps with `LIVE / PAUSED` dot, `Esc` Pause, `P / Enter` Resume, and `×` Kill.

## 6. Evergreen Media Rules (Launch Video)
- **No dates**, **no URLs**, and **no version numbers** inside the video frame or captions.
- High-contrast dark canvas, fluid spring motion, clear visual demonstration of:
  1. The Problem (slow legacy remote apps & risky local agent installs)
  2. The Turn (**Remoq** — Rust + QUIC, ultra-lightweight)
  3. Dual Modes (Human Mode + Agent Mode across ChatGPT Dots, Claude Duet, Grok Bot, Muse, Hermes & MCP)
  4. Approve/Reject & Always-on-Top HUD (`Esc` Pause · `P` Resume · `×` Kill)
  5. Privacy Shield (Password Masking & Zero Exfiltration)
  6. End Card (Clean **Remoq** mark + tagline only)
