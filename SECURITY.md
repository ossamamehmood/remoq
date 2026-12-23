# Remoq security

## Live desktop sessions

A native host can grant ongoing mouse and keyboard access to a single guest. Confirm the guest separately and leave input disabled unless absolutely necessary. A guest with input can operate applications, run commands as you and read unmasked data. Close sensitive windows and never leave a session unattended. Use the floating toolbar or Ctrl+Shift+X (Command+Shift+X on Mac) to end sharing. There is no fixed duration for approved control. A relay outage triggers a bounded recovery attempt using a separate in-memory secret exchanged after approval. Closing the host session destroys its ability to rejoin. No recovery credential is saved to disk by Remoq. A new connection after termination requires a fresh invitation. The browser guest and the native host normally communicate over WebRTC. The compatibility route uses secure WebSockets to Vercel. The signaling service receives an invitation proof, and the relay sees addresses, room identifiers, timing and traffic volume. Clients derive directional AES-GCM keys from the random invitation password and fresh nonces using HKDF. Keep the password private even after use. The relay protocol has no independent audit or forward secrecy if the password and recorded handshake are disclosed. PeerJS signaling and STUN disclose network metadata. A compromised computer, guest or browser extension can expose the session.

Remoq Voice uses the current tab only when you invoke the extension. Verify the website, account and conversation before confirming a prompt. Browser dictation may send audio to a speech service. Pasting or inserting a draft exposes it to that site even before submission. Copy for chat places text in the local system clipboard. Pause first, then close the chat before resuming.

Browser sharing starts view-only. Names and roles do not verify identity. An entire screen requires additional consent and can include sensitive windows. Use a dedicated tab whenever possible. The optional Node companion binds only to loopback and checks origin, host and a private token. It requires separate desktop approval for each supported action. Never expose its address, token or terminal to the guest. See the [session guide](docs/sessions/README.md).

## Diagnostic information

The connection statistics view shows aggregate WebRTC measurements on the local device. The app does not save the report or send it to an analytics service. This does not hide peer network metadata from the services used to establish a call. When reporting a problem, provide your browser, operating system and the approximate connection readings. Remove IDs, passwords, private video frames and chat content.

## Local tools and updates

Run Remoq as an ordinary user. Only configure trusted local MCP clients. A program already running under your account may have other ways to control the desktop. Remoq does not sandbox other applications.

- The MCP process reads newline-delimited JSON over stdio. Requests are limited to 64 KiB. A connection needs approval, expires after ten minutes and grants no unattended actions. Each new action asks separately. A pending dialog can remain open, so reject stale prompts.
- A screenshot contains the primary screen or, on Linux, the full X11 desktop, including private windows and any visible secrets. No automatic redaction is applied. The client may forward content to its model provider.
- Review the target, text and current application before accepting. A click can submit a form or trigger another irreversible action. Windows input targeting is sensitive to focus and UI changes. Do not approve input on security prompts.
- The MCP tool list has no shell, filesystem, clipboard, transfer or network listener. Stop the server in your client to end access. Closing the configuration window alone does not revoke a connection.
- Desktop updates trust GitHub's latest stable release API and HTTPS. The package URL is constructed from a fixed repository and a validated numeric version. Downloads are bounded and checked against GitHub's SHA-256 digest before launch. Updates require local confirmation outside a session. macOS additionally verifies the ad hoc bundle signature. Windows uses a silent per-user installer. On macOS and Linux keep updates in a private, writable location. A compromised publisher could replace both. Independent release signatures and Windows Authenticode signing remain outstanding.

Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/ossamamehmood/remoq/security/advisories/new). Avoid posting screenshots, tokens or sensitive client logs publicly.
