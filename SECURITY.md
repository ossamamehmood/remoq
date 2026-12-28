# Remoq security

## Live desktop sessions

A native host can grant ongoing mouse and keyboard access to a single guest. Confirm the guest separately and leave input disabled unless absolutely necessary. A guest with input can operate applications, run commands as you and read unmasked data. Close sensitive windows and never leave a session unattended. Use the floating toolbar or Ctrl+Shift+X (Command+Shift+X on Mac) to end sharing. There is no fixed duration for approved control.

In 1.12 public mode, a nine-digit ID routes calls while Connect is open. Anyone with the ID can request access. Never use a name, role or short number as proof of identity. Verify the caller separately. Blocking a key cannot prevent someone generating a new one. PeerJS Cloud learns routing and network metadata. STUN providers and peers see network addresses. A service outage or ID collision can prevent access.

Each side signs a fresh exchange with its local profile key. The session authenticates offers and answers using the derived secret. Saved contacts check the full device key on later calls. Clearing history removes that check. First contact requires particular care because a short ID can collide and the discovery service is a trust dependency. The protocol has had no independent audit.

Public sessions use direct WebRTC with no Vercel relay. Closing a session requires a fresh approval for any subsequent connection. Private directory deployments are a separate trust domain.

Remoq Voice uses the current tab only when you invoke the extension. Verify the website, account and conversation before confirming a prompt. Browser dictation may send audio to a speech service. Pasting or inserting a draft exposes it to that site even before submission. Copy for chat places text in the local system clipboard. Pause first, then close the chat before resuming.

Browser sharing starts view-only. Names and roles do not verify identity. An entire screen requires additional consent and can include sensitive windows. Use a dedicated tab whenever possible. The optional Node companion binds only to loopback and checks origin, host and a private token. It requires separate desktop approval for each supported action. Never expose its address, token or terminal to the guest. See the [session guide](docs/sessions/README.md).

## Diagnostic information

The connection statistics view shows aggregate WebRTC measurements on the local device. The app does not save the report or send it to an analytics service. This does not hide peer network metadata from the services used to establish a call. When reporting a problem, provide your browser, operating system and the approximate connection readings. Remove IDs, passwords, private video frames and chat content.

## Local tools and updates

Run Remoq as an ordinary user. Only configure trusted local MCP clients. A program already running under your account may have other ways to control the desktop. Remoq does not sandbox other applications.

- The MCP process reads newline-delimited JSON over stdio. Requests are limited to 64 KiB. A connection needs approval, expires after ten minutes without a successful approved action and grants no unattended actions. Each new action asks separately. A pending dialog can remain open, so reject stale prompts.
- A screenshot contains the primary screen or, on Linux, the full X11 desktop, including private windows and any visible secrets. No automatic redaction is applied. The client may forward content to its model provider.
- Review the target, text and current application before accepting. A click can submit a form or trigger another irreversible action. Windows input targeting is sensitive to focus and UI changes. Do not approve input on security prompts.
- The MCP tool list has no shell, filesystem, clipboard, transfer or network listener. Stop the server in your client to end access. Closing the configuration window alone does not revoke a connection.
- Desktop updates trust GitHub's latest stable release API and HTTPS. The package URL is constructed from a fixed repository and a validated numeric version. Downloads are bounded and checked against GitHub's SHA-256 digest before launch. Updates require local confirmation outside a session. macOS additionally verifies the ad hoc bundle signature. Windows uses a silent per-user installer. On macOS and Linux keep updates in a private, writable location. A compromised publisher could replace both. Independent release signatures and Windows Authenticode signing remain outstanding.

Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/ossamamehmood/remoq/security/advisories/new). Avoid posting screenshots, tokens or sensitive client logs publicly.

### Temporary AI invitations

A host can issue one link while its public-ID Connect panel is open. Send it privately. The URL fragment contains the public routing number, expiration and a random 256-bit invitation key. Remoq removes the fragment before rendering and keeps the key in memory. The original link can still appear in clipboard history, chat, extensions or screenshots. Anyone with a copy can attempt to redeem it. Names and roles are self-reported.

The host checks its own expiration and binds the invitation to the existing authenticated pairing exchange. The first verified AI request consumes the invitation before approval, including on denial. Revoking, closing the panel or creating a new invitation invalidates an unused key. Expiry limits joining, not the duration of an approved session. Use Disconnect to end access. The link does not disable ordinary ID requests. They require their own approval and do not display the invitation verification notice.

The direct build needs WebRTC at both ends. A link cannot change the guest network's connectivity or provide TURN or an HTTPS relay. Session media and input travel between the approved peers. No tunnel opens on the host.

In builds configured with an independent relay, the invitation authenticates the initial request on either route. The relay address comes from the build. The link cannot select a server. Both routes require local approval before capture, and control requires a separate permission. Relay operators can observe network addresses, timing and traffic volume. Send the private link only to the intended recipient.
