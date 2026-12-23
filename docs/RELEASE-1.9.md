# Remoq 1.9.0 — Attended session recovery

Update the host and refresh the guest before starting a new invitation. Both endpoints need 1.9 for automatic relay recovery. The host must still approve the caller and separately grant input.

- Approved live sessions have no fixed application lifetime or cumulative byte allowance. Invitation and approval deadlines remain unchanged. Local MCP is separate.
- The encrypted relay pauses input during a connection loss, releases held keys and buttons and retries the approved pair for up to 90 seconds. Recovery needs fresh session authentication and a new video frame before live input resumes. Deliberate pause survives reconnection. Either participant can disconnect.
- WebRTC remains the default. A temporary disruption can recover on the original connection. A failed WebRTC transport requires a fresh invitation.
- Relay statistics now show encoded or decoded FPS, video bitrate and round trip when available. Video pacing responds to frame size and queue depth. Keyboard forwarding handles uppercase letters sent without a physical Shift event.

The relay depends on Vercel function lifetime, routing and capacity. A socket can close mid-session. Relay use consumes bandwidth. Closing the app, suspending the page, revoking screen capture or losing the session secret requires pairing again. Keep the host attended. Windows packages are unsigned and macOS builds are ad hoc signed.
