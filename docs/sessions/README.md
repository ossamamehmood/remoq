# Attended sharing and browser agents

For live control, use the [native desktop host](../../apps/native/README.md) and a browser or desktop guest. The guest name is self-reported. Confirm the caller separately and use the additional input permission only with trusted people or tools.

## Host or join

1. Use the same [configured build](../week2/HOSTING.md) for both participants. Current public downloads use [the older protocol](https://github.com/ossamamehmood/remoq/blob/v1.10.0/docs/sessions/README.md). Use desktop Chrome or Edge for a browser host. Mac hosts need screen recording permission.
2. Select **Start invitation** and wait for **Private invitation**. Share only the host ID. Keep the launcher token private. Your registered ID follows the signing key in this profile. **Change ID** replaces it if the requested number is available. Another device can later claim the old number.
3. The guest opens Connect, enters the host ID and their display name, chooses Human or AI Agent, then clicks Connect. The host verifies the caller separately. Names and roles are self-reported. Both roles have the same permissions.
4. Sharing defaults to a browser tab. To share a window or desktop, check **Allow a window or an entire screen for this session**, approve, then choose the correct surface in the browser. Turn off notifications and close private applications first. There is no automatic masking. Sharing the display can expose passwords and other windows. A guest can record what they see. The app does not share audio, synchronize clipboards or transfer files.
5. The guest clicks **Full screen** to expand the viewer and presses Escape to leave full screen. The host can pause, resume or disconnect. Ctrl+Shift+X works while the page has focus. Use the browser's stop-sharing control if the session page is in the background. Closing the Windows launcher does not close a browser session.
6. The invitation accepts requests for five minutes. When an attempt fails before approval, retry if the host still shows **Private invitation**. Check the new request carefully. After a denial or explicit stop, start a new invitation with the same ID.

A browser guest needs no installation. Google and Cloudflare STUN, the configured directory and the other participant may learn network information. See [the trust boundary](../week2/HOSTING.md). Recents store IDs and public keys locally after approved sessions. Forget removes the saved key. Only show availability to favorites when you want to receive requests from them. This setting does not prevent other people who know the ID from sending requests.

## Browser agents and recent desktops

Use the **desktop app on the controlled computer**. Give the agent the URL of a matching static viewer and the nine-digit ID. Its environment must support WebRTC, site storage, browser interaction and keyboard events on the video. The agent selects AI Agent and supplies a name. Confirm the request separately and grant only the required permissions. This is a browser interface, with no access to the agent’s private account. A browser-only host shares video without operating-system control.

Names are self-reported. Recent desktops remembers successful sessions on this profile, including the public device key, name when supplied, ID, role and time. The browser also remembers your guest display name within the tab. Select **Request** to request fresh approval. **Check availability** queries the directory once, without background polling. Hosts can limit visibility to favorites. No previews or video are stored in Recents. **Forget** removes the saved identity pin, so verify the device independently before trusting a different key.

The ID stays assigned while both the local device key and the directory database survive. Clearing the browser profile, private browsing, another directory or loss of server state can change it. Uninstalling may preserve application data. Use **Reset to random ID** for an explicit change.

## When the host gets no request

- **Offline ID** — Both guest roles use the same invitation. Check the exact host ID and make sure both clients use the same directory.
- **Connecting to host** — Check secure WebSocket access to the configured directory and allow site storage. Registration needs a non-exportable signing key. Never share a private key.
- **Waiting for approval** — The guest sent a request. Check the host window for the prompt. Verify the caller before granting access.
- **No WebRTC route** — Try a network that permits WebRTC, or use an authorized relay. A working website alone does not guarantee a route for video.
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
