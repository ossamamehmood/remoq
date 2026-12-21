> Historical v1.0 design material. See [current preview security](../../SECURITY.md) for shipped controls.

# Remoq Threat Model

> Follows the `cloudflare/security-audit-skill` threat-modeling structure.

## Assets
1. **Host Desktop Pixels & Audio** — must never contain plaintext passwords or private password-manager windows when streamed.
2. **Host Filesystem & Clipboard** — must remain inaccessible to AI agents unless explicitly granted per session.
3. **Session Control Plane** — Approve/Reject consent, emergency `Esc` pause, and `Ctrl+Shift+X` kill switch must be unbypassable by remote input.
4. **Peer Identity Keys (Ed25519)** — authenticate peers and prevent ID spoofing/MITM.
5. **Audit Log** — tamper-evident record of connection requests, approvals, pauses, and revocations (never logs typed secrets).

## Trust Boundaries
- **TB1 (Network ↔ `remoq-proto`):** Untrusted bytes arriving from the network or MCP client. Enforced by strict payload caps (`MAX_CONTROL_FRAME_BYTES = 1 MiB`), coordinate clamping (`±16,384`), label control-char stripping, and 9-digit ID validation.
- **TB2 (Agent ↔ `remoq-mcp`):** Untrusted AI tool calls. All interactive tools hard-fail until host user explicitly transitions session to `Live`.
- **TB3 (`remoq-daemon` ↔ Host OS Input/Clipboard/Files):** Capability gate checks `granted_scopes` on every call; agents default to `clipboard_sync = false`, `file_transfer = false`.
- **TB4 (Host Framebuffer ↔ Outbound Video):** `remoq-redact` masks password fields (`is_password` / `securetext`) and denylisted password managers *before* encoding.
- **TB5 (Host OS Hotkeys ↔ Remote Input):** Physical `Esc` (double/single) and `Ctrl+Shift+X` are intercepted before remote input injection.

## Primary Threats & Mitigations
| Threat | Mitigation |
| :--- | :--- |
| Unauthorized agent takeover | Explicit host Approve/Reject modal with Ed25519 fingerprint; safe-default scopes; timed TTL support |
| Password/secret leakage on screen | Pre-encode opaque RGBA blackout (`#09090B`) + `4px` padding + A11y text redaction (`[REDACTED]`) + default password-manager denylist |
| Silent file/clipboard exfiltration | `clipboard_sync` and `file_transfer` default to `false` for `SessionMode::Agent`; hard-rejected in `remoq-daemon` |
| OOM / DoS via oversized control frames | Pre-parse byte cap (`MAX_CONTROL_FRAME_BYTES`) + bounded audit ring buffer (`MAX_AUDIT_ENTRIES = 2048`) |
| Terminal/UI spoofing via control characters | `validate_label` strips/rejects control characters and caps label length at 64 chars |
| Audit tampering | SHA-256 hash-chained `AuditLog` with `verify_chain()` integrity check |
| Integer overflow in redaction rects | Checked multiplication & saturating arithmetic throughout `remoq-redact` |
