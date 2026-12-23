# Connection quality and performance

On the web or a desktop running Remoq 1.6, join a session and open **Connection stats**. Close the panel when you finish. Readings refresh every two seconds during a visible, unpaused session. Browsers can omit some fields, especially during startup. Round-trip time measures network travel in both directions. It excludes capture, video encoding, display and application response.

| Reading | What to check |
| --- | --- |
| Frame width and height | The stream may be smaller than the physical display. Use full screen for a larger view. |
| Frames per second | Compare during motion. A still document may need very few new frames. |
| Round trip in milliseconds | Compare the same task on the same network before and after changing Wi-Fi or reducing other traffic. |

## Implementation

The web entry loads the connection interface on demand. The setup iframe uses native lazy loading and the launch film waits for playback. The connection panel reads WebRTC reports only on request, keeping selected numeric values in memory. A single sample completes before another is scheduled.

The viewer combines high-frequency pointer movement and retains the last sample. Clicks and scrolls bypass that queue. The session still terminates when input exceeds the existing transport buffer limit.

## Reproduce checks

1. Run the [session workflow](../../.github/workflows/sessions.yml) with the local test broker. The browser suite checks narrow and wide viewports, delayed connection loading, statistics, host approval, pause, full screen and disconnect.
2. Use [native tests](../../.github/workflows/native.yml) and the [Apple silicon check](../../.github/workflows/apple.yml) to verify that a guest can click and type into an isolated editor after approval.
3. In browser developer tools, compare a fresh Product visit with Connect. Record transferred JavaScript, request count, time to usable controls, CPU and memory. Keep browser, network, screen resolution and task constant.
4. Compare a static document, scrolling, dragging and a video on both a local and a residential network. Record median and 95th-percentile input-to-display times separately from network round trip. Never include credentials or screenshots of private work.

These checks do not establish a speed advantage over another remote desktop product. Blocked direct connections may require an [optional private relay](README.md#optional-relay).

## Compatibility relay

When WebRTC gathers no guest candidates, Remoq 1.8 can carry encrypted JPEG frames and control messages over WebSockets. Encoding is capped at 1280 × 900, ten frames per second and a target of 240,000 image bytes per second. Detailed screens may update less frequently. Ordered delivery can increase latency under packet loss. Prefer direct video where available.

The relay limits each session to four minutes including setup, 64 MiB from the host and 4 MiB from the guest. Rooms live on one function instance. The instance limits of 32 sockets and 512 MiB per hour do not cap total deployment spend across instances. Monitor Vercel usage and apply an account budget before large rollouts.
