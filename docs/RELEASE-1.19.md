# Remoq Direct 1.19.0

## Keep your approved connection

Update your desktop host and refresh the [web viewer](https://remoq.vercel.app/#connect). Share your nine-digit ID privately. Verify the caller before granting access.

- Approved public rooms keep retrying after a network interruption while both clients stay open. The former 45-second recovery deadline is gone. Input stays suspended during recovery. A manual pause survives reconnection.
- Matching clients start with WebRTC when possible. If an approved direct desktop session loses its transport, the clients can use an encrypted Vercel room for the rest of the session. This changes bandwidth usage. To try direct again, disconnect and start a new session.
- Use **Disconnect** to revoke access before leaving your device. A disconnected network is not a revocation. Reconnection requires the original device identity and an in-memory session key. Restarting an app, reloading the page or ending capture requires a new approval. No background service or permanent access is installed.

## Motion and traffic

Compatible browsers negotiate low-latency VP8 for large screen changes and retain sharp compressed regions and exact color fills for small edits. Unsupported endpoints keep the image path. The sender skips identical images and adapts to viewer feedback. Display refresh, capture, encoding, decoding, network and provider capacity determine actual FPS.

Direct WebRTC video and input bypass Vercel. An encrypted room uses Vercel transfer. The server adjusts its suggested image rate with shared capacity. Safeguards include a 24 MB hourly application payload budget per function instance, message size and abuse limits. These do not cap account-wide spending. The 300-second Vercel function lifetime can interrupt a socket. Recovery can pause video and input. Capacity limits, unavailable services, blocked WebSockets or a failed identity check can still interrupt or end a session.

## Downloads

Use **Remoq-Setup-x64.exe** on Windows. The separate remoq.exe is the CLI. On macOS select arm64 for Apple silicon or x64 for Intel. Linux x64 requires X11. Verify the archive against SHA256SUMS.txt. Windows builds are unsigned. macOS builds are ad hoc signed and not notarized.
