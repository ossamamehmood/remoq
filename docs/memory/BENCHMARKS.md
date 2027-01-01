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

## 1 January 2027 · Dot regression work

[Field baseline](2027-01-01-dot.md). Local Chromium, 800×450, simulated zero ICE, encrypted loopback relay, 12 seconds after 2.5 seconds of warm-up. Count distinct frame markers read from the displayed video. Bytes are WebSocket payload received by the guest, excluding transport overhead, upstream traffic and hosting costs. These are short synthetic trials.

| Local conditions | 1.21.1 distinct frames | Candidate distinct frames | 1.21.1 bytes | Candidate bytes |
|---|---:|---:|---:|---:|
| Default rate | 13 | 278 | 480687 | 275373 |
| 8 KB/s hint, run 1 | 3 | 113 | 111351 | 96069 |
| 8 KB/s hint, run 2 | 3 | 105 | 110879 | 96516 |
| 8 KB/s hint, 318 ms added each way | 3 | 110 | 111175 | 105013 |

Use the Attended rooms loopback setup and `MEASURE_WS=1 STARTUP=strip ROUTE=none node tests/public.cjs` on each build with the same fixture. For constrained runs a disposable local copy of the room server fixed the pace hint to 8 bytes/ms and delayed binary forwarding by 318 ms each way for the last row. No jitter or packet loss was simulated. The hint allows burst credit. The candidate repeated at 303 distinct frames and 284144 bytes at default rate. No measured improvement to WAN RTT is implied.

[Baseline Windows](https://github.com/ossamamehmood/remoq/actions/runs/53176205759) and [candidate Windows](https://github.com/ossamamehmood/remoq/actions/runs/53176759323) both read the exact 43-character ordinary typing fixture and all 7936 cumulative characters from Notepad. Dot's ordinary digit failure did not reproduce. The local viewer stayed paused across socket replacement, rejected input and accepted text after explicit resume. A local call request appeared in 90 ms. Voice activation was not tested.

[Windows toolbar test](https://github.com/ossamamehmood/remoq/actions/runs/53177293131) confirmed matching pause state through the second socket loss and unchanged Notepad contents on resume. Native Call reached the banner in 54 ms. [Direct CI](https://github.com/ossamamehmood/remoq/actions/runs/53176903522) used the pinned LewisOrton benchmark fixture. Four 32-second 720p runs averaged 44.66 distinct FPS (43.31, 44.44, 46.31 and 44.56), with zero gaps over 200 ms. Competitors were not run under matching conditions.

The deployed b0c7708 relay passed pause recovery. A separate forced interruption during 5,000 characters missed the 35-second recovery deadline. A diagnostic repeat passed with two initial 4404 rejections, recovering in 4.996 and 4.827 seconds. The delayed-policy fixture reproduced early guest rejection locally and passed with a private slot wait. This only addresses arrival order on one instance. Different Vercel instances cannot share in-memory slots. Retest with both live builds and record any missed deadlines.
