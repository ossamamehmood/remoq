# Benchmark history

## Field evidence

Earlier entries summarize owner-provided Muse reports. Each row reflects its own workload. Keep historical results when appending a run.

| Build | Route and outcome |
|---|---|
| 1.9.0 | Relay, 48+ min, 3.9–12.8 FPS, 380–479 ms RTT |
| 1.10.0 | Relay, peak 29 FPS, reported 22.995 Mbps at 1080p. Expensive traffic, Shift and recovery problems |
| 1.12–1.16 | Repeated failures on restricted guests. No usable ICE route, proxy WebSocket timeout or unavailable fallback. 1.16 failed 6/6 |
| 1.17.0 | Encrypted relay reached approval and Notepad. 0.5–1 FPS and 469–774 ms |
| 1.17.1 | 16–26.5 active FPS, 390–427 ms, about 95–160 kbps. 165/165 exact, two rooms expired around two minutes |
| 1.18.0 | Two closures around 3:40. Peak 30.5 FPS. Remote 165 and 510 exact, ordinary Shift failed |
| 1.20.0 | [Full field report](../../Remoq-Real-World-Agent-Benchmark.md). Two reconnects in 17 minutes, 416–447 ms, fullscreen video 0.9 FPS. Overall 4.5 |
| 1.21.0 earlier | About 17 minutes stable, takeover banner visible. Accepted 638, roughly 684 in editor. Overall 4 |
| 1.21.0 · 0a3efec | [1 January report](2027-01-01.md). Stable second session, normal typing exact, all three bulk sends corrupt. Overall 3.8 |

## Controlled evidence

[Windows 484c0b5](https://github.com/ossamamehmood/remoq/actions/runs/53063265609) reported a 55 ms request and exact Notepad readback after 638 and 5,638 cumulative synthetic characters. [Chrome 484c0b5](https://github.com/ossamamehmood/remoq/actions/runs/53063697271) reported 93 frames in three seconds scrolling and 180 frames in three seconds with a moving caret. These tests used local transport and simulated agent responses. They cannot establish live provider audio, long-distance latency or sustained video performance.

For each run append the date, host and viewer builds, OS, agent, route, workload, viewport, resolution, duration, samples, failed attempts and missing measurements. Separate active and idle, RTT and visible delay, source and delivered FPS, and requested and delivered resolution. Compare repeated matching workloads. A peak cannot establish a sustained result.

[Windows 272169a](https://github.com/ossamamehmood/remoq/actions/runs/53154573838) used synthetic text matching the three reported lengths. Notepad matched at 255, 893, 2,893 and 7,893 cumulative characters after sends of 255, 638, 2,000 and 5,000. The last send included a forced transport interruption. The guest alert arrived in 79 ms. A local Chromium fixture checked the visible stats report, automatic expansion, 1:1 mode and restoration to 1920×1080 after pause. These are development results. The original Muse documents and Windows desktop environment were unavailable.
