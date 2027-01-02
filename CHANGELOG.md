# Changelog

## 1.21.4

- Retire a failed screen encoder configuration and retry with a new keyframe. Keep the relay byte budget. Export encoder timeout, exception and rate-drop counts.
- Keep video running when composing Text. Pause explicitly before typing private information.
- Offer a host-approved handoff to the conversation selected with the updated Remoq Voice extension. Provider voice availability varies.
- See [measurements and remaining limits](docs/RELEASE-1.21.4.md).

## 1.21.3

- Recover encrypted motion after a transient encoder failure. Rebuild text detail even while a small cursor changes. Prefer detail encoding on dense scenes within the existing bandwidth budget.
- Retry optional ICE pooling failures with the same network policy. Recover stalled direct senders from the approved video filter. Keep the host in charge during recovery.
- Use Windows digit keys where the active layout produces the requested digits. Verify ordinary and bulk input separately.
- Remove Save preview from agent sessions, limit the stats panel height and add numeric source, codec and queue diagnostics to the explicit export.
- [Benchmark history](docs/memory/BENCHMARKS.md) tracks failures and measurements. Cloud playback, real provider voice and matched external comparisons remain open.

## 1.21.2

Explicit pause and confirmation across recovery, cost-aware motion video for low-data sessions, direct ICE preparation and guarded ordinary input in Windows Notepad. See [release notes](docs/RELEASE-1.21.2.md) and [measurements](docs/memory/BENCHMARKS.md).

## 1.21.1

- [Typing, relay recovery, agent call requests and desktop clarity](docs/RELEASE-1.21.1.md). Live provider audio remains unverified.

## Release history since 1.4

See [field results](docs/memory/BENCHMARKS.md) for reported behavior. Release notes describe intended features.

- [1.21](docs/RELEASE-1.21.md) — Host priority, input receipts and session controls
- [1.20](docs/RELEASE-1.20.md) — Feedback on constrained links
- [1.19](docs/RELEASE-1.19.md) — Approved connection recovery
- [1.18](docs/RELEASE-1.18.md) including 1.18.1 — Room continuity and input changes
- [1.17](docs/RELEASE-1.17.md) including 1.17.1 — Encrypted rooms and changed regions
- [1.16](docs/RELEASE-1.16.md) — Restricted network diagnostics
- [1.15](docs/RELEASE-1.15.md) — Optional relay support
- [1.14](docs/RELEASE-1.14.md) — Short-lived invitations
- [1.13](docs/RELEASE-1.13.md) — Native P2P connector
- [1.12](docs/RELEASE-1.12.md) — Nine-digit ID pairing
- [1.11](docs/RELEASE-1.11.md) — Self-hosted Direct edition
- [1.10](docs/RELEASE-1.10.md) — Adaptive streaming and input
- [1.9](docs/RELEASE-1.9.md) — Attended session recovery
- [1.8](docs/RELEASE-1.8.md) — Encrypted compatibility relay
- [1.7](docs/RELEASE-1.7.md) and [1.7.1](docs/RELEASE-1.7.1.md) — Startup updates and invitation recovery
- [1.6](docs/RELEASE-1.6.md) — Invitation and route diagnostics
- [1.5](docs/RELEASE-1.5.md) — Attended input on native hosts

## 1.4.0

- Added Mac and Linux connection panels, optional display names, host-approved whole-screen sharing and a full-screen viewer.
- Included a separately launched Node companion for reviewed click and text requests.
- Added platform panel, permission, display-source and full-screen tests.

## 1.3.1

- Windows now opens directly to host credentials, guest fields and a Human or AI Agent choice. Kept MCP configuration available separately.
- Added a single-use handoff to the bundled browser session and installed Windows UI checks.

## 1.3.0

- Added Connect by ID to the control center and website with human and agent guest labels.
- Limited public sessions to approved, view-only browser tabs. Added per-frame expiry checks and pause, resume and disconnect controls.

## 1.2.0 preview

- Added macOS and Linux X11 adapters, a local control center and a five-page website with an interactive demo.
- Added per-platform packaging, tighter consent checks and a reusable launch film.

## 1.1.0 preview

- Added Windows setup, an attended local MCP adapter, a settings window, update checks and a redesigned download site.
- Replaced simulated pairing responses and upgraded the affected identity dependency.
- See [test results and release limitations](docs/RELEASE-1.1.md).

## 1.0.0

- Initial public architecture and core workspace for **Remoq** (`remoq-proto`, `remoq-redact`, `remoq-daemon`, `remoq-mcp`, `remoq-cli`).
- Ultra-lightweight stripped Rust release binary (**534 KB**).
- Dual operating modes: **Human Mode** (friend-to-friend P2P) and **Agent Mode** (universal MCP server for ChatGPT Dots, Claude Duet, Grok Bot, Muse, Hermes, Claude Code, Cursor, and custom agents).
- Pre-encode password-field masking & default password-manager window denylist (`remoq-redact`).
- 24/7 exponential-jitter auto-reconnect state machine & SHA-256 hash-chained bounded audit log (`remoq-daemon`).
- Emergency human controls: Approve/Reject modal, always-on-top Top HUD Bar, `Double-Esc` / `Single-Esc` pause, `P` / `Enter` resume, `Ctrl+Shift+X` / `×` kill.
- Security hardening completed using `cloudflare/security-audit-skill` methodology (`F-01`–`F-04`).
- Marketing & interactive demo website (`apps/web`) ready for Vercel deployment (`remoq.vercel.app`).
- Evergreen launch film (`video/`) + README animated highlight WebP + poster.
