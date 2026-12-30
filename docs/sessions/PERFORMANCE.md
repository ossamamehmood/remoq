# Connection quality and performance

On the web or in the desktop app, join a session and open **Connection stats**. Close the panel when you finish. Readings refresh every two seconds during a visible, unpaused session. Browsers can omit some fields, especially during startup. Round-trip time measures network travel in both directions. It excludes capture, video encoding, display and application response.

| Reading | What to check |
| --- | --- |
| Frame width and height | The stream may be smaller than the physical display. Use full screen for a larger view. |
| Frames per second | Compare during motion. A still document may need very few new frames. |
| Round trip in milliseconds | Compare the same task on the same network before and after changing Wi-Fi or reducing other traffic. |

## Implementation

The web entry loads the connection interface on demand. The setup iframe uses native lazy loading and the launch film waits for playback. During a session, the development build samples connection metrics even with the panel closed. **Export stats** downloads newline-delimited JSON. At a two-second cadence the rolling memory buffer retains about 13 hours. A transport generation number identifies switches. A single sample completes before another is scheduled.

The viewer sends pointer movement immediately when the input channel is clear. During a backlog it keeps the most recent pending position and drops obsolete movement. Clicks and scrolls bypass that queue. The session still terminates when input exceeds the existing transport buffer limit.

## Reproduce checks

1. Run the [session workflow](../../.github/workflows/sessions.yml) with the local test broker. The browser suite checks narrow and wide viewports, delayed connection loading, statistics, host approval, pause, full screen and disconnect.
2. Use [native tests](../../.github/workflows/native.yml) and the [Apple silicon check](../../.github/workflows/apple.yml) to verify that a guest can click and type into an isolated editor after approval.
3. In browser developer tools, compare a fresh Product visit with Connect. Record transferred JavaScript, request count, time to usable controls, CPU and memory. Keep browser, network, screen resolution and task constant.
4. Compare a static document, scrolling, dragging and a video on both a local and a residential network. Record median and 95th-percentile input-to-display times separately from network round trip. Never include credentials or screenshots of private work.

These checks do not establish a speed advantage over another remote desktop product. Blocked direct connections may require an [optional private relay](README.md#optional-relay).

## Compatibility relay

Version 1.10 uses browser-selected display capture and encrypted feedback when both clients support it. Acknowledgements include the number of consumed and superseded frames. The sender uses feedback delay relative to the fastest recent round trip, queue depth and encoding time to adjust quality, frame dimensions and spacing. The guest keeps one pending image during decoding. The relay still enforces packet and capacity safeguards. A direct WebRTC session uses browser congestion control.

The same six-second, 800 × 450 local scrolling replay described below produced 179 rendered frames (29.8 FPS) at 19 ms median and 36 ms p95 frame age on the adaptive test build. The source requested 30 FPS. The v1.9 baseline was 51 frames. This comparison does not predict cloud browser performance. Network propagation, Vercel routing, source capture and the viewing device can dominate the result. Viewer feedback includes both directions and decode time, not click-to-screen latency.

A local Chromium comparison replayed an 800 × 450 scrolling image of Wikipedia's Remote desktop software article over a loopback relay for six seconds per build. The source requested 30 FPS. The guest counted video frame callbacks and read a timestamp embedded at the source. Version 1.8 rendered 16 frames (2.7 FPS) with 133 ms median and 1042 ms p95 frame age. The updated build rendered 51 (8.5 FPS) with 38 ms median and 58 ms p95. These single samples include timestamp and callback overhead. They do not measure a remote Windows desktop or provider-specific performance. YouTube playback was unavailable on the test network.

The Vercel function requests a 300-second execution window. Infrastructure can close a socket. Both endpoints need 1.9 for automatic recovery. In-memory rooms require the same function instance. If routing prevents reconnection, move the existing WebSocket handler to a long-lived service with room affinity and update the endpoint and desktop CSP together.

The relay enforces per-second byte and packet limits, a 32-socket instance limit and an 8 MiB/s instance ceiling. These are not a spending cap. Monitor Vercel bandwidth and set an account budget before scaling. Run `node tests/relay-budget.mjs` in apps/web for the cumulative traffic regression.

## HTTPS agent sessions

For an approved AI Agent session where either side needs HTTPS polling, current clients switch to low data mode. This applies only to the optional compatibility service. Public direct-only packages cannot reach it without a configured service. Direct WebRTC retains its own adaptive pacing.

The host normally checks for changes every 200 ms. After an approved live key, mouse button or wheel event, it checks as often as every 40 ms for half a second if frames and bandwidth are available. It can spend up to 42,000 bytes of idle credit on a burst and compares the complete encoded image with the previous one. These intervals are sampling targets, not end-to-end latency measurements. It skips identical images, keeps the longest side at or below 1440 pixels and targets 20,000 JPEG bytes per second while content changes. Control messages and heartbeats run separately. A large change can take over two seconds to refresh. This mode prioritizes reading and interacting with relatively static applications over continuous movement.

The byte target excludes HTTP headers, base64 framing, encryption, retransmission, signaling and input. It cannot enforce a provider's monthly allowance. The mixed transport regression in the Public ID workflow measures guest polling responses during three seconds each of changing text and an unchanged desktop, verifies the next change appears and checks input after idle.

## Measuring response on the public relay

Compare the same screen size and task on each build. Measure time from click to visible change separately from network RTT. Record median and 95th percentile over repeated clicks, exact text accuracy, active scrolling FPS, idle bytes and recovery after a network interruption. Report the route and client builds. A paused or static screen is unsuitable for a motion benchmark.

Run `node tests/image-pacing.mjs` from `apps/web` with Node 24 to reproduce the scheduler cases. After keyboard, button or wheel input the host can advance up to 3 KiB of small updates for 500 ms within the existing single-frame allowance. Pointer movement alone only wakes idle capture. A large new image can still wait for capacity. On the development branch, clients negotiate VP9 when both endpoints support it and use VP8 otherwise when available. Adaptive motion encoding uses 32, 56, 96 or 160 kbps targets depending on the relay hint. Targets exclude overhead and are not guaranteed rates.
