# Remoq Direct 1.17.1

## Faster updates for browser agents

The desktop now sends just the changed rectangle for small screen edits on encrypted rooms. It skips identical captures before compression and sends a full image for large changes or a resize. The initial screen can use the existing one-frame burst allowance. No increase to the sustained image target or room limits.

Update the desktop and refresh the viewer to use incremental updates. Older 1.17.0 clients continue to exchange whole images. The biggest improvement is for typing and small UI changes. Full-screen motion and network round-trip time still limit responsiveness.

## Test with a browser agent

Update the computer being shared to **1.17.1** and leave Connect open. In the [web viewer](https://remoq.vercel.app/#connect), select **AI Agent**, enter the host’s nine-digit ID and press **Connect**. Verify the caller separately. Accept only an expected request and enable mouse and keyboard only if needed.

The viewer tries WebRTC first. If WebRTC cannot start or gathers no local candidates, it requests an encrypted room over a secure WebSocket to Remoq on Vercel. A web-only host cannot receive room requests. An older desktop cannot receive them either. Direct connections still use PeerJS discovery and STUN.

## Transfer and availability

- An attended room is a short test session, up to two minutes after approval or 2.5 MB of combined application messages. These limits do not affect direct WebRTC.
- Vercel carries encrypted room traffic. The image target is 20 KB/s, with short bursts. Transport overhead, signaling and traffic in both directions contribute to provider usage. Per-instance limits do not cap the whole account.
- Each room lives on one function instance. A different instance, restart, function timeout, capacity limit or blocked WebSocket can prevent pairing or end a session early. Reconnect with the same ID and fresh approval.
- The server stores no screen recording. The other participant can still record what you share. Pause or disconnect from the host toolbar.

This is an initial compatibility test for restricted browsers. Muse and Dots have not been independently verified.

## Downloads

Use **Remoq-Setup-x64.exe** on Windows. The separate remoq.exe is the CLI. On macOS select arm64 for Apple silicon or x64 for Intel. Linux x64 requires X11. Verify the archive against SHA256SUMS.txt. Windows builds are unsigned. macOS builds are ad hoc signed and not notarized.
