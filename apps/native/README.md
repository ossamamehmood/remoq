# Remoq desktop

Run Remoq.exe on Windows, Remoq.app on macOS or ./Remoq on Linux X11 from the extracted folder. Keep the resources folder with the executable. This build has no publisher signature. Do not disable operating system protections to run it.

1. Use the desktop application on the host. Check the suggested display name, then select Start invitation. Wait until Remoq confirms that the invitation is ready. Share the nine-digit ID and twelve-character single-use password privately with one trusted guest.
2. The guest uses the same desktop build or a matching Remoq web build. Enter a display name, choose Human or AI Agent, enter the credentials and click Connect. An older web client may reject the new credentials.
3. Verify the caller separately. Both the displayed name and role are self-reported. Deny unexpected requests. For view only, leave input unchecked. To allow live input, check the permission box, accept and confirm the separate system prompt. This gives the guest the ability to operate applications as you, including irreversible actions. Close private windows and try a disposable account first.
4. Guests click the video to focus it. Escape releases keyboard focus. Select Full screen to enlarge the session. The toolbar shows the guest and lets the host pause or disconnect. Ctrl+Shift+X stops sharing globally on Windows and Linux. Use Command+Shift+X on macOS. Always disconnect before leaving.
5. Voice / text pauses sharing and opens a private draft. Windows offers local dictation if a compatible speech recognizer is installed. Use system dictation or type on other systems. Send message delivers the draft to the connected viewer. It does not submit to a provider chat or run any commands.

## Desktop updates

Starting in 1.7, a newer stable release triggers a startup prompt. Choose **Later** to keep working, **Check for updates** to retry, or **Update and restart** to download, verify and apply the package. End active sessions first. Checks repeat every six hours while idle. Close other copies and local MCP clients before updating.

Windows runs the per-user installer silently. This also converts portable use to an installed copy. Mac and Linux require a writable parent folder and the original Remoq.app or Remoq-linux-x64 name. Keep personal files outside these folders. After a successful update, the previous copy stays in a hidden .remoq-previous-* folder next to the installation. If the new version fails to open, quit Remoq, move the new copy aside and rename the previous copy back to its original name. Remove old backups after verifying the new version works.

## Connection quality

Choose **Connection stats** in a connected viewer. The panel samples WebRTC measurements every two seconds while open and visible. Missing values depend on your browser and the active stream. Close it to stop sampling. The original 1.5.0 desktop packages do not contain the new panel.

## Limits

Requires one display and a compatible desktop to grant live input. Multiple displays and Wayland do not support live input here. Host on Windows, Linux X11 or macOS with screen recording and accessibility permission. A browser alone can view or control a consenting desktop host, but cannot grant full input into its own OS. AI guests need WebRTC signaling and interactive video, focus, pointer and keyboard support. No named provider is certified. No automatic reconnection, unattended operation, audio, redaction, clipboard or file transport. Screen contents can be recorded. Stop before sensitive prompts. WebRTC sessions last up to eight hours. The [compatibility relay](../../docs/sessions/README.md#compatibility-relay) allows up to four minutes or 64 MiB of host traffic. PeerJS, Google STUN and Cloudflare STUN can observe network metadata. Remoq 1.6 supports an [optional private relay](../../docs/sessions/README.md#optional-relay). Restrictive NAT or firewalls can prevent direct connectivity.

## Build from source

Use Node 24, stable Rust and the usual Electron platform prerequisites. Install libxkbcommon development files for Linux. From the repository root run the following commands.

```sh
cargo build --locked --release -p remoq-cli --features enigo --bin remoq-input --bin remoq
(cd apps/web && npm ci && npm run build:desktop && node panel.mjs)
cp apps/web/build/panel.html apps/native/
(cd apps/native && npm ci && python3 package.py)
```

For local development build the input binary without --release and run npm start in apps/native. The app opens a local package resource. No local HTTP server or external browser is required.
