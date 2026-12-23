# Attended sharing and browser agents

For live control, use the [native desktop host](../../apps/native/README.md) and a browser or desktop guest. The guest name is self-reported. Confirm the caller separately and use the additional input permission only with trusted people or tools.

## Host or join

1. Open [Connect by ID](https://remoq.vercel.app/#connect), Remoq.app on macOS, the Windows launcher or `./Remoq` from the extracted Linux folder. Use a current desktop Chrome or Edge browser for hosting. Use System Settings on macOS to grant screen recording to the browser when prompted.
2. Enter a display name to join. The desktop app suggests your computer name, which you can change before connecting. Remoq generates a random ID and a one-time password. Start the invitation and wait for the private invitation screen. Share the pair privately with the intended guest. Never send a launcher token or local URL.
3. The guest opens Connect, enters the host ID and password, chooses Human or AI Agent, then clicks Connect. The host verifies the caller separately. Names and roles are self-reported. Both roles have the same permissions.
4. Sharing defaults to a browser tab. To share a window or desktop, check **Allow a window or an entire screen for this session**, approve, then choose the correct surface in the browser. Turn off notifications and close private applications first. There is no automatic masking. Sharing the display can expose passwords and other windows. A guest can record what they see. The app does not share audio, synchronize clipboards or transfer files.
5. The guest clicks **Full screen** to expand the viewer and presses Escape to leave full screen. The host can pause, resume or disconnect. Ctrl+Shift+X works while the page has focus. Use the browser's stop-sharing control if the session page is in the background. Closing the Windows launcher does not close a browser session.
6. Invitations expire after five minutes. A route failure before a credential message arrives leaves the same invitation available for the remaining time. An invalid credential message, denial, or disconnect after verification ends it. An established WebRTC connection can recover from a brief interruption. If the transport fails completely, the session ends. Start again with a fresh ID. Restart the Mac or Linux app to reopen a closed local page.

A guest needs no installer when using the website. Discovery uses public PeerJS signaling and Google and Cloudflare STUN. Those services and participants can observe network metadata. There is no unattended reconnect.

## When the host gets no request

- **Offline ID** — Human and AI Agent guests use the same host invitation. The initial ID only becomes reachable after the host clicks **Start invitation**. Keep **Private invitation** open. Each attempt uses the current ID and password.
- **Connecting to host** — Remoq is establishing a network route. The guest has not yet sent an approval request. If the pairing service is unavailable, check whether the network permits secure WebSockets to `0.peerjs.com`.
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

Update both sides to 1.8 or later. If diagnostics show **gathered none**, Remoq automatically tries the encrypted WebSocket relay. If candidates exist but the connection fails, select **Use compatibility relay first** on the guest and retry while the invitation remains active. Both roles use the same flow. A failed handshake before the verified request leaves the invitation open until its original expiry.

This route needs secure WebSockets to both `0.peerjs.com` and `remoq.vercel.app` and a browser with WebRTC signaling support. No TURN credentials are required. The relay can see network metadata. Capacity and instance routing can prevent pairing. Prefer WebRTC where available.

With 1.9 on both sides, approved sessions have no fixed lifetime or cumulative traffic allowance. If the relay disconnects, input pauses and held keys and buttons are released. Keep both windows open. The clients retry for up to 90 seconds, using a random in-memory credential delivered over the approved encrypted session. A new handshake establishes directional keys. Live control waits for acknowledgement of a fresh frame. A deliberate pause stays in effect. Disconnect, revocation, page suspension or exhausted recovery requires a fresh invitation. During an outage a disconnected peer may continue looking for its counterpart until recovery times out, but the side that stopped cannot be rejoined.

### Optional relay

The current web client and desktop app starting with version 1.6 accept a private TURN server. The v1.5.0 downloads lack this setting. On each restricted endpoint open **Network settings** before starting or joining. Choose **Use Cloudflare TURN address** only with temporary credentials issued by [Cloudflare Realtime TURN](https://developers.cloudflare.com/realtime/turn/). For another provider enter its TLS URL (for example `turns:relay.example.org:443?transport=tcp`), temporary username and temporary credential. Keep the settings expanded. Use credentials valid for the session duration. Do not enter a provider API key or the invitation password. Relay settings are per attempt. The relay can see addresses, timing and traffic volume. Remoq does not supply TURN credentials.

### Public pairing smoke test

From `apps/web`, run `npm run build:desktop && node panel.mjs && npm run build` without local signaling overrides. Serve with `npm run preview -- --host 127.0.0.1 --port 5178`. In another terminal run `CHROME=/path/to/chromium node tests/public-pair.cjs`. This uses real public discovery, two isolated browser contexts and generated frames. It covers web to web and both directions with the bundled panel. It does not exercise physical desktop capture, OS input, TURN service availability or different networks.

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
