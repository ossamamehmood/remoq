> Historical v1.0 design material. See [current preview security](../../SECURITY.md) for shipped controls.

# Remoq Security Audit Report

> **Methodology:** [`cloudflare/security-audit-skill`](https://github.com/cloudflare/security-audit-skill) (Six-phase defensive source-first audit: Reconnaissance → Coverage-led Hunting → Adversarial Candidate Validation → Structured Findings → Independent Record Verification → Reporting).  
> **Scope:** `crates/remoq-proto`, `crates/remoq-redact`, `crates/remoq-daemon`, `crates/remoq-mcp`, `crates/remoq-cli`, `apps/desktop/src-tauri/tauri.conf.json`, `apps/web/vercel.json`.

## Summary

| ID | Severity | Component | Status | Title |
| :--- | :--- | :--- | :--- | :--- |
| `F-01` | Low | `remoq-proto` | **Fixed & Verified** | Missing path-traversal filename validator for `FileTransferRequest` |
| `F-02` | Medium | `remoq-daemon` | **Fixed & Verified** | Unchecked TTL multiplication & non-forced `password_redaction` for Agent mode |
| `F-03` | Medium | `remoq-daemon` | **Fixed & Verified** | `receive_request()` could overwrite an active `Reconnecting` session |
| `F-04` | Info | `Cargo.toml` | **Fixed** | Unused dependency `remoq-redact` in `remoq-daemon` manifest |

## Finding Details & Remediations

### `F-01` — Filename Traversal Validation (`remoq-proto`)
- **Attack Path:** If a future file-transfer handler accepted `ControlMessage::FileTransferRequest.filename` raw, a peer could supply `../../etc/passwd` or control characters.
- **Fix:** Added [`validate_filename`](../../crates/remoq-proto/src/lib.rs) rejecting empty strings, `>255` byte names, `..`, `/`, `\`, and control characters.

### `F-02` — Agent Password Redaction Invariant & Safe TTL Math (`remoq-daemon`)
- **Attack Path:** Supplying `ttl_seconds = u64::MAX` would panic or wrap in `s * 1000`. Also, a misconfigured decision could accidentally clear `password_redaction` for an `AI Agent` session.
- **Fix:** Updated [`apply_decision`](../../crates/remoq-daemon/src/lib.rs) to enforce `enforced_scopes.password_redaction = true` whenever `pending.mode == SessionMode::Agent`, and replaced multiplication with `checked_mul(1000)` + `saturating_add`.

### `F-03` — Session Hijack Guard During `Reconnecting` (`remoq-daemon`)
- **Attack Path:** During a transient Wi-Fi drop (`SessionState::Reconnecting`), an inbound `receive_request()` could transition the controller back to `AwaitingApproval`, disrupting an authorized 24/7 session.
- **Fix:** Updated [`receive_request`](../../crates/remoq-daemon/src/lib.rs) to reject new pairing requests while state is `Live`, `Paused`, or `Reconnecting`.

### `F-04` — Dependency Surface Minimization (`Cargo.toml`)
- **Fix:** Removed unused `remoq-redact` dependency from `crates/remoq-daemon/Cargo.toml`.

## Independent Verification Checklist
- [x] `cargo test --workspace` — all tests pass after remediation
- [x] `npm audit` on `apps/web` — `0 vulnerabilities`
- [x] CSP configured in `apps/desktop/src-tauri/tauri.conf.json`
- [x] Security headers (`HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`) configured in `apps/web/vercel.json`
- [x] Zero `unsafe` Rust blocks in any Remoq crate
