# Remoq security

## Live desktop sessions

A native host can grant ongoing mouse and keyboard access to a single guest. Confirm the guest separately and leave input disabled unless absolutely necessary. A guest with input can operate applications, run commands as you and read unmasked data. Close sensitive windows and never leave a session unattended. Use the floating toolbar or Ctrl+Shift+X (Command+Shift+X on Mac) to end sharing. There is no fixed duration for approved control.

In 1.12 public mode, a nine-digit ID routes calls while Connect is open. Anyone with the ID can request access. Never use a name, role or short number as proof of identity. Verify the caller separately. Blocking a key cannot prevent someone generating a new one. PeerJS Cloud learns routing and network metadata. STUN providers and peers see network addresses. A service outage or ID collision can prevent access.

Each side signs a fresh exchange with its local profile key. The session authenticates offers and answers using the derived secret. Saved contacts check the full device key on later calls. Clearing history removes that check. First contact requires particular care because a short ID can collide and the discovery service is a trust dependency. The protocol has had no independent audit.

Direct sessions use WebRTC. If WebRTC is unavailable or returns no local candidates, the public guest can request a short encrypted room with an updated desktop host. Vercel processes device IDs, public keys, connection metadata, message types and encrypted payloads. Names, screen samples and input are encrypted between the endpoints. Closing a session requires a fresh approval for any subsequent connection. Private directory deployments are a separate trust domain.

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

### ID-only requests

The nine-digit ID is a routing identifier. Anyone who knows it can request access. Display names and roles are self-reported. Verify the guest independently, deny unexpected requests and grant control only when needed. A previous approval grants no future access. Legacy invitation fragments are discarded without submitting a request. An independent relay can observe connection metadata and encrypted traffic volume.

## Approved session recovery in 1.19

An approved public desktop session can retry across a network outage without a fixed retry deadline. When both clients support recovery they exchange a session-specific secret over the existing authenticated connection. An encrypted Vercel room can take over if direct connectivity fails. It verifies the pinned device identity and the session secret. Control remains suspended during recovery. Use **Disconnect** before leaving the computer, including during an outage. Pause only suspends access. A new session still requires approval.

### Keyboard receipts in development builds

Use matching clients. Remote keyboard requires a live control grant and a host that supports acknowledgments. The client holds unconfirmed events in process memory. It retries them only within the same authenticated session. Pause discards outstanding work and reports uncertainty. Disconnect ends the grant. A reload or process crash loses the queue. Confirm the focused application before resuming or resending any text, especially commands. The native adapter confirms that an input call succeeded. Only the destination application can confirm its final contents.

Paste text explicitly into **Remote keyboard**, inspect it and press **Send**. No automatic cross-device clipboard sync is enabled. Line breaks can submit forms. Tab may change focus. System shortcuts and some browser shortcuts remain local. Exported statistics contain local timestamps, build, transport generation and performance readings. Keep exports private.

### Development session controls

Optional recent-device thumbnails persist as JPEG data in the viewer profile's local storage, accessible to scripts on that origin. They are not separately encrypted or uploaded by this feature. Remove a preview or forget the device on shared machines. Device styles are labels and confer no trust.

Human calls negotiate an empty audio transceiver on the direct route. The microphone is acquired only after local participation in a call. The desktop panel requires audio-only permission and confirmation. Provider calls are separate and must be ended in the selected provider tab. Mouse priority is a convenience, not a security boundary. Use Pause or Disconnect to prevent further input. Never rely on a self-reported AI role for access control.
