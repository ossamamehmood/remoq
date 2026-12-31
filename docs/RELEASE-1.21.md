# Remoq Direct 1.21.0

Update the desktop host and refresh the [Connect page](https://remoq.vercel.app/#connect). Use the nine-digit ID and verify the caller before accepting. Grant mouse and keyboard control only to someone you trust.

- **Host priority in AI Agent mode.** Moving the local mouse or holding a button temporarily blocks guest input. Control returns after 1.25 seconds of detected inactivity. Video remains visible. Use Pause to hide your screen and keep control until you explicitly resume.
- **Typing and recovery.** Matching clients acknowledge applied keyboard input, batch queued keystrokes and reconcile pending text after a network interruption. Check interrupted text before continuing.
- **Relay video.** Constrained motion can use smaller frames and recover detail when the scene settles. Direct WebRTC remains first. The encrypted fallback uses Vercel bandwidth and requires WebSockets.
- **Calls and messages.** Human sessions offer two-way text and optional voice over direct WebRTC. In agent sessions, Text displays a message in the viewer. Call pauses sharing and shows how to use Remoq Voice on a selected provider tab. Provider support varies.
- **Recent devices.** You can save a small preview locally, choose a device style, reconnect with fresh approval or forget a device. Save only with permission.

## Downloads

Windows users should choose Remoq-Setup-x64.exe. For macOS choose arm64 for Apple silicon or x64 for Intel. Linux hosts require X11. SHA256SUMS.txt covers the downloadable packages. Remoq-Voice.zip is the optional browser extension.

[Benchmark and retest guide](https://github.com/ossamamehmood/remoq/blob/v1.21.0/Remoq-Real-World-Agent-Benchmark.md) · [Session guide](https://github.com/ossamamehmood/remoq/blob/v1.21.0/docs/sessions/README.md)

The tests use automated guests and synthetic workloads. Live Muse and Dots performance on this release remains unverified. The relay can reconnect across room rotations, but recovery depends on service availability. No specific frame rate or latency is guaranteed.
