# Security Policy

Remoq is engineered around **zero local AI-agent installation**, **pre-encode password redaction**, and **explicit human consent**.

## Security Guarantees
- **Ed25519 Peer Identity:** Every host and client authenticates cryptographically with short fingerprints displayed in the Approve/Reject modal.
- **Zero-Install Agent Isolation:** AI agents run Remoq in *their own* environment and never receive filesystem, shell, or environment-variable access on the host PC.
- **Password & Secret Masking:** Password fields and denylisted password managers (1Password, Bitwarden, KeePass, Keychain, etc.) are blacked out prior to encoding and stripped from accessibility trees.
- **Hard Capability Enforcement:** Clipboard sync and file transfer default to OFF for all AI agents and are rejected at the daemon boundary.
- **Instant Human Override:** `Double-Esc` (or `Single-Esc`) pauses immediately; `Ctrl+Shift+X` / `×` terminates and revokes scopes.

## Reporting a Vulnerability
Please report security issues privately via GitHub Security Advisories at `https://github.com/ossamamehmood/remoq/security/advisories/new`. Do not open public issues for undisclosed vulnerabilities.

See [`docs/security/THREAT-MODEL.md`](docs/security/THREAT-MODEL.md) and [`docs/security/SECURITY-AUDIT-REPORT.md`](docs/security/SECURITY-AUDIT-REPORT.md).
