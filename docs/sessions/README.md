# Attended sharing and browser agents

For live control, use the [native desktop host](../../apps/native/README.md) and a browser or desktop guest. The guest name is self-reported. Confirm the caller separately and use the additional input permission only with trusted people or tools.

## Host or join

1. Use the same [configured build](../week2/HOSTING.md) for both participants. Current public downloads use [the older protocol](https://github.com/ossamamehmood/remoq/blob/v1.10.0/docs/sessions/README.md). Use desktop Chrome or Edge for a browser host. Mac hosts need screen recording permission.
2. Copy **Your ID**. Keep Connect open. Enter no server address. Previously configured private directories stay private until you select **Change directory → Use public ID**.
3. The guest opens Connect, enters the host ID and their display name, chooses Human or AI Agent, then clicks Connect. The host verifies the caller separately. Names and roles are self-reported. Both roles have the same permissions.
4. Sharing defaults to a browser tab. To share a window or desktop, check **Allow a window or an entire screen for this session**, approve, then choose the correct surface in the browser. Turn off notifications and close private applications first. There is no automatic masking. Sharing the display can expose passwords and other windows. A guest can record what they see. The app does not share audio, synchronize clipboards or transfer files.
5. After approval, the guest viewer fills the window. Choose **Windowed** to return to the page or **Full screen** to hide browser chrome where permitted. Escape leaves browser full screen. The host can pause, resume or disconnect. Ctrl+Shift+X works while the page has focus. Use the browser's stop-sharing control if the session page is in the background. Closing the Windows launcher does not close a browser session.
6. Denying or ending a desktop session returns to the same ID. Each request requires fresh approval.

PeerJS Cloud introduces public devices. Discovery, STUN and peers can learn network addresses. Video and input travel directly. An optional private deployment has separate IDs and requires Start invitation.

## Browser agents and recent desktops

Use the **desktop app on the controlled computer**. Give the agent the URL of a matching static viewer and the nine-digit ID. Its environment must support direct WebRTC or the configured encrypted fallback, site storage, browser interaction and keyboard events on the video. The agent selects AI Agent and supplies a name. Confirm the request separately and grant only the required permissions. This is a browser interface, with no access to the agent’s private account. A browser-only host shares video without operating-system control.

Names are self-reported. Recent devices remembers successful sessions on this profile, including the public device key, name when supplied, ID, role and time. The browser also remembers your guest display name within the tab. Select **Reconnect** to request fresh approval. **Check availability** queries the directory once, without background polling. Hosts can limit visibility to favorites. By default no preview is stored. See the local preview option below. **Forget** removes the saved identity pin, so verify the device independently before trusting a different key.

Public IDs follow the signing key stored in this profile. Clearing storage or using Advanced → Reset my ID replaces it. Keep only one Connect tab open per profile.

## When the host gets no request

- **Offline ID** — Ensure both sides have the new Connect panel open and use the same discovery service.
- **Connecting to host** — Check secure WebSocket access to 0.peerjs.com and allow local site storage.
- **Waiting for approval** — The guest sent a request. Check the host window for the prompt. Verify the caller before granting access.
- **No WebRTC route** — Try a network that permits WebRTC. Public mode has no relay fallback.
- **Approved but no video** — Check the host's screen recording permission and surface selection. Browser hosts default to tab sharing.

### Connection diagnostics

In version 1.7.1 or later, expand **Connection diagnostics** on the invitation, while connecting, after a failure, or under **Connection stats**. **Copy diagnostics** refreshes and copies the latest local events. Capture both sides before starting another session. Reports contain relative times, signaling errors, ICE state, candidate types and selected pair types when available. They omit names, addresses, IDs, passwords, server URLs and SDP. No screen is captured for diagnostics.

- **gathered none** means this browser found no usable local candidates. The guest checks the media offer before dialing a nine-digit ID.
- **host** is a local candidate, **srflx** a server-reflexive candidate, **prflx** a peer-reflexive candidate and **relay** a TURN candidate. A gathered relay is only used if selected.
- **host still listening** means the original ID is available until the original deadline. A stalled attempt can take up to 30 seconds to clear.
- A missing selected pair cannot by itself distinguish a firewall from NAT or a browser policy. Repeating an identical attempt on a blocked network may fail again.

### Compatibility relay

Direct-only builds do not use this fallback or TURN. If a restricted browser gathers no candidates, the guest stops before dialing, leaving the invitation available. Try a permitted network or a compatible desktop client.

In explicitly relay-enabled builds without guest ICE candidates the client tries the independent encrypted relay. If a valid offer and an approved answer fail to establish a direct connection, the clients can attempt the same authorized connection through the relay. A guest may also select **Use compatibility relay first**.

The secure WebSocket connection goes to the configured independent host. Network metadata is visible to its operator. There is no public default server on this branch.

Approved relay sessions have no fixed lifetime. During a brief interruption, input pauses and the clients retry for up to 120 seconds. An explicit stop ends authorization. A failed WebRTC session after it was established may still need a new invitation.

### Optional relay

The current web client and desktop app starting with version 1.6 accept a private TURN server. The v1.5.0 downloads lack this setting. On each restricted endpoint open **Network settings** before starting or joining. Choose **Use Cloudflare TURN address** only with temporary credentials issued by [Cloudflare Realtime TURN](https://developers.cloudflare.com/realtime/turn/). For another provider enter its TLS URL (for example `turns:relay.example.org:443?transport=tcp`), temporary username and temporary credential. Keep the settings expanded. Use credentials valid for the session duration. Do not enter a provider API key or the invitation password. Relay settings are per attempt. The relay can see addresses, timing and traffic volume. Remoq does not supply TURN credentials.

### Pairing smoke test

Use the [loopback tests](../week2/HOSTING.md) and verify the selected pair under **Connection stats**. Run separately on an authorized public host before publishing.

## If a session feels slow

Choose **Connection stats** on the web or the desktop app. Compare the displayed resolution and frame rate with the amount of movement on screen. A static desktop may send few frames by design. A high round-trip time can make control feel delayed even when video looks smooth. See [how to interpret measurements](PERFORMANCE.md).

If the guest sees video but cannot click, confirm the host is using the desktop app on one supported display. End the session and only approve a new invitation with live control if you trust the guest. For unexpected input, disconnect immediately.

## Optional host companion for reviewed input

For browser hosting, the normal viewer cannot send input. An owner at the computer can explicitly start the bundled companion with Node.js 22. Run it as an ordinary user. Use a single display, 100% display scaling and 100% browser zoom. Try a disposable desktop first. Multiple monitors and HiDPI displays may remain view-only. Linux input requires X11, Zenity and xdotool. Mac input requires Accessibility and Automation permissions.

| System | Launch command |
| --- | --- |
| Windows PowerShell | `node "$env:LOCALAPPDATA\Programs\Remoq\reviewed-host.mjs"` |
| macOS Terminal | `node /Applications/Remoq.app/Contents/Resources/reviewed-host.mjs` |
| Linux terminal in the extracted folder | `node ./reviewed-host.mjs` |

Open the printed loopback address on the host. Expand **Optional local input companion**, enter the private launcher token and hide the terminal. Create the invitation there. Use the regular website for the guest. When the request arrives, allow a screen, then choose the entire monitor. Select **Enable reviewed input** and confirm locally. If the button is absent the browser or display does not qualify.

The guest may propose a left click or up to 256 printable ASCII characters. Check the coordinates or text. Choose Deny or Review on desktop, switch to the intended window within three seconds and inspect the separate OS prompt. Deny if focus or the target is uncertain. Never approve security prompts, shell commands or secrets. Pause cancels queued requests. An action already delivered to the OS cannot be recalled. Ctrl+C stops the companion. Stop browser sharing separately. Restart the companion before another input session.

## Muse, Dots, Duet and other agents

A provider needs an interactive WebRTC browser that can view video, fill forms and handle confirmations. A hosted chat alone is insufficient. These named clients have no verified end-to-end integration here. A phone can only direct an existing agent session if the provider supports it. The host must remain present. Do not send account credentials or private launcher tokens to an agent.

For a first trial, open a blank editor on a disposable desktop and ask a browser agent to identify its title. For live control, verify the guest and target before granting input, then ask it to type a harmless word. Individual clicks do not require fresh approval during live control. The separate local MCP tools use stdio on the same computer as the desktop.

## Verification

[Session tests](../../.github/workflows/sessions.yml) use a private broker, two browser contexts, synthetic video and a simulated companion. [Packaging checks](../../.github/workflows/ci.yml) exercise the installed Windows controls, packaged Mac and Linux panels with simulated signaling, and a real Linux companion denial path. They do not establish named-agent support, performance under WAN conditions or OS input accuracy on a particular desktop.

## Session controls in development builds

Use matching desktop and viewer builds. Approve only a known caller. Any guest can choose their own display name and role.

* **Agent priority**. On an approved desktop in AI Agent mode, moving the host pointer or holding a mouse button takes priority over guest input. Video stays visible. In-flight keyboard work may be interrupted. Read the destination text before continuing. The adapter checks pointer state before input and polls every 50 ms. It restores guest control after 1.25 seconds without observed activity. Very brief clicks between samples, pointer warps and simulated input may be misclassified. This does not stop an agent's reasoning or external actions.
* **Pause** hides the screen and stops control until explicit resume. **Disconnect** ends the grant. Use Ctrl+Shift+X or Command+Shift+X in the desktop app. Use Pause before handling private information.
* **Text** sends a message to the other Remoq viewer. Humans can reply. The latest message is shown. On the native host, Text opens a live draft. Choose Pause first for privacy. A message in the viewer is not a new prompt in a cloud chat. For provider chat, select the conversation in [Remoq Voice](../../apps/voice/README.md).
* **Call** in Human mode uses a direct WebRTC audio track. The host rings and the guest can accept or decline. Both must allow microphone access. Hang up, pause, recovery and disconnect stop audio. Voice is unavailable on the restricted WebSocket route.
* **Call in AI Agent mode** sends an encrypted request to the approved viewer over either route. The agent sees **Incoming call from host**. Start voice in the provider conversation, then choose **I started voice**, or choose **Unavailable**. The host sees delivery and the agent’s response separately. If delivery is unconfirmed after ten seconds, check the connection and both builds. Ending the request leaves remote control running. End provider audio in the provider app.
* **Remote keyboard** counts characters acknowledged by the host input adapter. Verify the actual result in the destination before submitting it. On supported Windows Notepad editors, Remoq checks the focused field and caret between chunks. If delivery stops, check the text before resuming. Never resend the entire passage without checking for an existing prefix.
* **Save preview** on a live viewer saves a small JPEG of the remote screen to this profile. Only save with permission. Never save sensitive screens. Under Recent devices, choose **Device details** to change the label, switch between computer, laptop or mobile frames or remove the image. Portrait previews default to mobile. You can reconnect without a preview. Forget removes the local card and its key pin.

### Reading text in the viewer

**Fit display** shows the whole screen. **Actual pixels · 1:1** maps each received video pixel to one CSS pixel. Scroll to inspect a larger desktop or choose **Zoom 2×**. The toolbar shows the received resolution. When the capture size is available and differs, it appears first. Neither zoom nor browser full screen can recover missing source pixels.

On compatible relay sessions, Remoq sends a moving preview and then progressively sharpens a stationary desktop in strips up to 1920×1080 or the portrait equivalent. The image budget remains in force. Continuous motion can prevent sharpening. If you see the viewer repeated inside itself, switch the shared desktop to the target application or move the viewer off the shared display. The repeated image is part of the capture.
