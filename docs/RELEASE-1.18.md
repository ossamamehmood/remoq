# Remoq Direct 1.18.1

## Attended room recovery and keyboard fixes

Update the desktop and refresh the viewer before testing. Both participants need 1.18.1 to resume an encrypted room after an interruption.

During recovery, input is suspended. The app attempts to reconnect for up to 45 seconds to the same device identity using an in-memory session key shared after approval. A manually paused host stays paused. For active sessions, control returns after the viewer receives a fresh frame. Do not close the tab or quit the app. Disconnect ends the grant, and a new session requires approval.

The normal keyboard now handles automation that sends the unshifted US key with a Shift modifier. Shortcuts and Caps Lock are handled separately.

## Responsive agent sessions

Update the desktop host and refresh the [web viewer](https://remoq.vercel.app/#connect). Use the host’s nine-digit ID, verify the caller separately and grant control only when needed. Pause or disconnect using the host toolbar. Never leave an approved session unattended.

- Approved rooms no longer stop after 120 seconds or 2.5 MB. The standby timer is retired when a guest pairs. Fresh requests still require approval.
- The viewer allows more updates in flight on high-latency connections. Small solid changes such as a caret can travel as exact color rectangles. More complex changes still use compressed images.
- Remote keyboard sends a printable ASCII character as one encrypted event when both endpoints support it. The desktop generates the same key sequence locally. Older viewers and hosts use the previous protocol.
- Screen updates follow capture when changing, with slower sampling while idle. Input wakes sampling. A static desktop can report zero FPS. Capture, encoding, bandwidth, decoding and display refresh all affect measured FPS.

## Limits and data usage

WebRTC remains the first choice. Encrypted WebSocket rooms use Vercel transfer and aim for 20 KB/s of image data with brief bursts. Infrastructure overhead and two-way traffic add usage. Shared abuse protection includes a 24 MB hourly application payload budget per function instance. This is not an account-wide spending cap.

The Vercel function is configured for 300 seconds. A connection can end sooner because host registration starts before pairing. A restart, capacity limit or blocked WebSocket can interrupt a room. If recovery fails, reconnect with the same ID and fresh approval. Direct WebRTC sessions do not use these rooms.

## Downloads

Use **Remoq-Setup-x64.exe** on Windows. The separate remoq.exe is the CLI. On macOS select arm64 for Apple silicon or x64 for Intel. Linux x64 requires X11. Verify the archive against SHA256SUMS.txt. Windows builds are unsigned. macOS builds are ad hoc signed and not notarized.
