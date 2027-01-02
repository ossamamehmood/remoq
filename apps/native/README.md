# Remoq desktop

Run Remoq.exe on Windows, Remoq.app on macOS or ./Remoq on Linux X11 from the extracted folder. Keep the resources folder with the executable. This build has no publisher signature. Do not disable operating system protections to run it.

1. Open Connect on both devices. Copy **Your ID** on the host and share those nine digits with the intended guest. Leave the panel open. The optional [private directory](../../deploy/transport/DIRECT.md) is for separate self-hosted networks.
2. Enter a display name and the host ID, choose Human or AI Agent, then click Connect. Requesting a recent device always needs new approval.
3. Verify the caller separately. Both the displayed name and role are self-reported. Deny unexpected requests. For view only, leave input unchecked. To allow live input, check the permission box, accept and confirm the separate system prompt. This gives the guest the ability to operate applications as you, including irreversible actions. Close private windows and try a disposable account first.
4. Guests click the video to focus it. Escape releases keyboard focus. Select Full screen to enlarge the session. The toolbar shows the guest and lets the host pause or disconnect. Ctrl+Shift+X stops sharing globally on Windows and Linux. Use Command+Shift+X on macOS. Always disconnect before leaving.
5. Text opens a live draft. Pause first for privacy or local dictation. Windows offers local dictation if a compatible speech recognizer is installed. Use system dictation or type on other systems. Send message delivers the draft to the connected viewer. It does not submit to a provider chat or run any commands.

## Desktop updates

Starting in 1.7, a newer stable release triggers a startup prompt. Choose **Later** to keep working, **Check for updates** to retry, or **Update and restart** to download, verify and apply the package. End active sessions first. Checks repeat every six hours while idle. Close other copies and local MCP clients before updating.

Windows runs the per-user installer silently. This also converts portable use to an installed copy. Mac and Linux require a writable parent folder and the original Remoq.app or Remoq-linux-x64 name. Keep personal files outside these folders. After a successful update, the previous copy stays in a hidden .remoq-previous-* folder next to the installation. If the new version fails to open, quit Remoq, move the new copy aside and rename the previous copy back to its original name. Remove old backups after verifying the new version works.

## Connection quality

Choose **Connection stats** in a connected viewer. The panel samples WebRTC measurements every two seconds while open and visible. Missing values depend on your browser and the active stream. Close it to stop sampling. The original 1.5.0 desktop packages do not contain the new panel.

## Limits

Requires one display and a compatible desktop to grant live input. Multiple displays and Wayland do not support live input here. Host on Windows, Linux X11 or macOS with screen recording and accessibility permission. A browser alone can view or control a consenting desktop host, but cannot grant full input into its own OS. AI guests need WebRTC signaling and interactive video, focus, pointer and keyboard support. No named provider is certified. No unattended operation, audio, redaction, clipboard or file transport. Screen contents can be recorded. Stop before sensitive prompts. The [compatibility relay](../../docs/sessions/README.md#compatibility-relay) retries brief interruptions during an attended session. End the session explicitly when done. PeerJS, Google STUN and Cloudflare STUN can observe network metadata. Remoq 1.6 supports an [optional private relay](../../docs/sessions/README.md#optional-relay). Restrictive NAT or firewalls can prevent direct connectivity.

## Build from source

Use Node 24, stable Rust and the usual Electron platform prerequisites. Install libxkbcommon development files for Linux. From the repository root run the following commands.

```sh
cargo build --locked --release -p remoq-cli --features enigo --bin remoq-input --bin remoq
(cd apps/web && npm ci && npm run build:desktop && node panel.mjs)
cp apps/web/build/panel.html apps/native/
(cd apps/native && npm ci && python3 package.py)
```

For local development build the input binary without --release and run npm start in apps/native. The app opens a local package resource. No local HTTP server or external browser is required.

## Local agent without a video stream

Open **Connect a local AI agent** and select the client running on this computer. Merge the copied entry into its settings, restart the client and ask it to call `remoq_connect`. Refresh the entry if you move the application or its install path changes.

The local connector does not charge Vercel for session traffic. Screenshots are unmasked and may be sent to the client's model provider. Approve only expected actions. The tool supports screenshots, left clicks and short printable ASCII input. Linux requires X11, Zenity, xdotool and ImageMagick import. macOS may require Screen Recording and Accessibility permissions. Stop the MCP server in your client to disconnect. A cloud browser cannot use this local connector.

## Connect with a nine-digit ID

Open **Connect** on the desktop and copy **Your ID**. Leave the panel open. In the browser viewer or desktop client, select **AI Agent** or **Human**, enter the nine digits under **Connection ID**, then select **Connect**. No invitation link or password is needed. Check the caller before accepting. Enable mouse and keyboard control only if needed.

The ID locates the device. Both peers must still have a working network route. **Direct only** requires WebRTC. **Direct first** on the official viewer and updated desktop can use an encrypted Remoq room. The host can disconnect at any time. Matching desktop hosts and viewers can rejoin the same approved participant while both clients remain open. Permanent WebRTC failure can switch an approved direct session to an encrypted Vercel room. Ending a session requires fresh approval for the next one. See the [deployment guide](../../deploy/transport/PUBLIC.md).
