# Remoq Direct 1.20.0

Update the desktop host and refresh the [browser viewer](https://remoq.vercel.app/#connect). Use your nine-digit ID, verify the caller and approve only the permissions you intend to grant.

## Faster visual feedback on constrained connections

- The relay can send small updates after a click, keystroke or scroll while a previous large frame is still being charged against the image budget. Continuous input cannot increase the allowance.
- Compatible clients adjust VP8 motion encoding to the available relay capacity. Motion can appear softer when bandwidth is scarce. Direct WebRTC keeps its own congestion control.
- The host discards frames still being processed across a pause or resume. Reconnection continues to require the original approved session. Disconnect to revoke access.

In a pacing simulation with a previous 24 KB image outstanding, a 512-byte response could be scheduled immediately at 5, 20 and 40 KB/s. This measures only the scheduler. Capture, encoding, application response, network travel and display still take time. There is no guaranteed frame rate or connection duration.

Direct WebRTC video and input bypass Vercel. An encrypted room uses Vercel transfer. The server adjusts its suggested image rate with shared capacity. Safeguards include a 24 MB hourly application payload budget per function instance, message size and abuse limits. These do not cap account-wide spending. The 300-second Vercel function lifetime can interrupt a socket. Recovery can pause video and input. Capacity limits, unavailable services, blocked WebSockets or a failed identity check can still interrupt or end a session.

## Downloads

Use **Remoq-Setup-x64.exe** on Windows. The separate remoq.exe is the CLI. On macOS select arm64 for Apple silicon or x64 for Intel. Linux x64 requires X11. Verify the archive against SHA256SUMS.txt. Windows builds are unsigned. macOS builds are ad hoc signed and not notarized.
