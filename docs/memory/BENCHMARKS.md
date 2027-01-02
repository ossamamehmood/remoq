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

## Dot 1.21.2 and draft PR 7

[Full baseline and sample windows](2027-01-01-dot-1212.md). The independent run and the 29m12s host-assisted QA window differ. Include handoff rows only when reporting the 38m27s extended window.

| 1.21.2 QA metric | Valid samples | Median | p95 | p99 |
|---|---:|---:|---:|---:|
| Decoded FPS including patches | 851 | 15.3 | 30.4 | 31.5 |
| Browser presented FPS | 868 | 13.35 | 28 | 30 |
| Round trip ms | 843 | 788 | 882 | 968 |
| Last keyboard receipt ms | 811 | 826 | 884 | 940 |
| Last native input call ms | 811 | 1 | 28 | 35 |
| Age since submission ms | 850 | 34 | 3171 | 7868 |
| Average decode and submit ms | 774 | 14.8 | 36.5 | 65.4 |

A last-value field can repeat across samples. The 811 rows are not 811 independent keypresses. Frame age includes pause and idle. In the playback interval the median was 2143 ms, with 0.235 decoded FPS mean. TestUFO median age was 25 ms and decoded mean 18.376. The old export cannot discriminate capture starvation, dropped encodes and pacing delays.

### Local reproduction

Use the [rooms workflow](../../.github/workflows/rooms.yml) loopback setup, same test script for both builds, isolated Chromium host and guest with synthetic content. The clip fixture pans dense seeded texture across a 1920×1080 source. The strip fixture moves a narrow band. Count distinct 16-bit marker values sampled from the video element over 12s after 2.5s warmup. Corrupted marker bits can bias this proxy. Use the separate validated benchmark for unique-frame scoring. Guest WebSocket payload excludes network overhead and cannot be used as Vercel billing data.

For the constrained clip experiment run `REMOQ_TEST=1 node tests/limited-room.mjs` in place of the ordinary loopback room, then `MEASURE_WS=1 STARTUP=clip ROUTE=none node tests/public.cjs`. Adds 394 ms to binary delivery each way and restricts the pacing hint to 8 kB/s. No simulated packet loss. This is a diagnostic stress case. At this budget a sustained 60 FPS would leave only 133 bytes per frame before overhead. Dense settings tested locally included CBR, forced quantization, altered codec timing, grid snapping and half-resolution keyframes. None reliably improved both motion and readability, so they were discarded.

### Paired local results, 35cb5c6 versus 5d8e525

Each cell lists two trials. Build order reversed on trial two. Fresh local rooms, same harness and synthetic video. Totals count frame markers in 12s, with received WebSocket bytes over the measurement interval. These are small samples under variable CPU scheduling.

| Test | Released markers | Draft markers | Released bytes | Draft bytes |
|---|---:|---:|---:|---:|
| First encoder call throws | 13, 13 | 212, 309 | 480349, 480195 | 232679, 301851 |
| Healthy narrow movement | 174, 323 | 227, 369 | 216586, 346021 | 249483, 382454 |
| Dense clip | 111, 107 | 87, 81 | 421492, 356408 | 289564, 317653 |
| Dense clip with 788 ms added binary RTT and 8 kB/s hint | 18, 19 | 21, 19 | 91533, 88749 | 98936, 97167 |

The injected error prevented encoder retries in both released trials. Both draft runs recovered. The new narrow-band motion runs delivered more frames but used more bytes. The ordinary dense clip delivered fewer frames in both draft runs despite lower bandwidth. The limited clip failed the minimum of more than 24 marker values in all four trials. The narrow motion win cannot close this issue. Review capture, sender budget and codec output together before changing the rate. An extra downsampling pass produced only 18 and 20 markers and was discarded.

A changing caret delayed the return to a 1920×1080 grid on 35cb5c6 by 4506 and 1808 ms. On 5d8e525 this took 1108 and 1098 ms. End-state synthetic text error was about 4/255. Measure time to text separately.

[Direct benchmark](https://github.com/ossamamehmood/remoq/actions/runs/53244511598/job/164887239267) on 5d8e525, GitHub Linux browser loopback, 1280×720, 32s per run. VP8 controls scored 43.56 and 43.34 unique FPS at about 2.21 Mbps. Default VP9 scored 45.31 and 44.63 at 1.92 and 1.89 Mbps. All four reported zero freezes by this benchmark's definition. 60 FPS sustained is unverified.

[Windows Notepad](https://github.com/ossamamehmood/remoq/actions/runs/53244511728) passed digest, exact equality and late-write checks for 255/638/2000/5000. Direct adapter times including settling were 437/594/1156/2406 ms. The encrypted local room checked the editor at cumulative lengths 43/298/936/2936/7936. This does not verify the live Sudoku site. [Browser room tests](https://github.com/ossamamehmood/remoq/actions/runs/53244511598/job/164887239189) passed encoder and decoder failures, direct pool rejection, 55s browser offline with control suspended, resumption and call signaling (43 ms to banner). Local restricted Chromium could not run the direct-only assertions even without injected pool rejection. The hosted direct test passed. No physical WAN disconnection, real agent voice or cloud Dot rerun claimed.

On dd1ee4c the [Apple silicon scratch test](https://github.com/ossamamehmood/remoq/actions/runs/53243308487) lost editor focus and a [separate Intel Mac run](https://github.com/ossamamehmood/remoq/actions/runs/53243316903) missed the synthetic first click. Moved the disposable target away from the dock and assert focus before each typing task. No refocus during text delivery and no application-side focus override. [Native packaging and installer checks](https://github.com/ossamamehmood/remoq/actions/runs/53244514439) and the [Apple silicon live test](https://github.com/ossamamehmood/remoq/actions/runs/53244519160) passed on 5d8e525.

### Final paired local comparison, 35cb5c6 versus c58a35a

After the dense clip regression, configuring WebCodecs with the detail content hint on dense encoder initialization improved throughput without changing the room budget. Narrow bands retain the default. These fresh runs again used two trials with reversed order. Compare only within the same table. Counts are distinct rendered marker values over 12s, not codec counter peaks.

| Workload | 1.21.2 markers | Candidate markers | 1.21.2 guest WS bytes | Candidate guest WS bytes |
|---|---:|---:|---:|---:|
| First encode throws | 13, 13 | 397, 362 | 479505, 480245 | 397555, 350300 |
| Healthy narrow motion | 367, 361 | 364, 383 | 387882, 372473 | 354289, 404298 |
| Dense clip | 111, 126 | 185, 130 | 424877, 458279 | 347447, 237273 |
| Dense clip, 8 kB/s hint and 788 ms simulated delay | 16, 15 | 58, 56 | 120860, 94611 | 105841, 108603 |

The ordinary dense case went from 9.88 to 13.12 distinct markers per second over nominal 24 seconds with about 34% fewer payload bytes. The limited case rose from 1.29 to 4.75. Its received resolution was still only about 686×386. The encoder-fault case specifically tests a permanent shutdown bug. No extrapolation to live YouTube, WebRTC or other providers. The moving-caret test measures elapsed wall time until the average error of bright strokes is below 30/255 at native resolution. Reference preparation happens before timing. Baseline took 4453 and 2885 ms. Candidate took 1498 and 2063 ms. These tests do not measure click-to-photon latency.

[Hosted direct benchmark](https://github.com/ossamamehmood/remoq/actions/runs/53247935467/job/164898266006) at c58a35a, 720p loopback, 32s per trial, CRC-validated frame IDs. Default VP9 delivered 44.72 and 49.06 unique FPS at 1.89 and 1.96 Mbps with 50 ms worst intervals. Forced VP8 delivered 44.78 and 28.84 unique FPS. Zero gaps above 200 ms in the four runs. The variance and different network conditions preclude any conclusion about a competitor lead.

[Room tests](https://github.com/ossamamehmood/remoq/actions/runs/53247935467/job/164898265699) passed a detached sender, fresh marker, pause, resume and the original approval. Host-to-banner delay was 38 ms. The 55s browser offline check and 5000-character adapter readback passed. [Hosted constrained motion](https://github.com/ossamamehmood/remoq/actions/runs/53247935467/job/164898265917) delivered 36 markers at 687×387 with 97,634 payload bytes. [Public ID](https://github.com/ossamamehmood/remoq/actions/runs/53247935737), [Apple silicon](https://github.com/ossamamehmood/remoq/actions/runs/53247945393), [native package](https://github.com/ossamamehmood/remoq/actions/runs/53247938813) and [Notepad readback](https://github.com/ossamamehmood/remoq/actions/runs/53247935413) passed.

Retained failures include a [VP8 video timeout on 0623146](https://github.com/ossamamehmood/remoq/actions/runs/53246460213/job/164893539959), a [Mac scratch focus loss](https://github.com/ossamamehmood/remoq/actions/runs/53246460501/job/164893546285), [direct-only fixture timeout](https://github.com/ossamamehmood/remoq/actions/runs/53246465891/job/164893563311) and [community pairing timeout on 4ae80e5](https://github.com/ossamamehmood/remoq/actions/runs/53247162737/job/164895801735). The sender stopped consuming frames even though forwarding advanced. Reattaching a clone alone did not always restore it. The final recovery test exercises the new independent filtered surface. A passing test cannot rule out recurrence in a different browser.

The field gates remain open. Rerun both original workloads, measure real outages, confirm native paused-input denial and held-key release, test Sudoku separately and record actual provider voice availability. No live agent, real phone OS control or WAN competitor claim follows from these fixtures.

### Continuity across candidate revisions

[Final build c58a35a](https://github.com/ossamamehmood/remoq/actions/runs/53247935467/job/164898265887) completed 32 minutes with eight planned renewals, one approval, exact synthetic input at every checkpoint and clean disconnect. [Earlier build 5d8e525](https://github.com/ossamamehmood/remoq/actions/runs/53244511598/job/164887238969) completed 60 minutes with 15 planned renewals, exact input and a single approval. Both used local encrypted rooms on hosted runners. The longer test predates the final encoder hint and direct recovery changes. [Attended desktop tests](https://github.com/ossamamehmood/remoq/actions/runs/53247942341) passed at c58a35a. Do not infer lossless WAN performance, stable playback under every source or indefinite uptime from these results.

## Dot 1.21.3 and PR 8

[Field results](2027-01-02-dot-1213.md) show the 5.5 to 5.0 decline despite better RTT. The biggest outlier was TestUFO at 0.27 versus 18.38 decoded FPS. No real 1.21.4 measurement yet.

Local Chromium replays using the same public.cjs and limited-room.mjs on each source tree. 394 ms simulated one-way binary delay and an 8 kB/s maximum rate hint. Distinct decoded visual markers read from the guest video in 12 seconds and guest WebSocket payload bytes. Bursts can exceed the hint. No calibrated latency or Vercel billing measurement.

| Workload | 1.21.2 markers / bytes | 1.21.3 markers / bytes | a20736e markers / bytes |
|---|---:|---:|---:|
| Moving band at 800×450 | 130 / 102313 | 143 / 108535 | 138 / 105292 |
| Dense clip around 686×386 | 13 / 97035 | 71 / 128409 | 58 / 115317 |
| Persistent rejection of detail hint | untested | 3 / 110823 | 66 / 107454 |

The fault test recovered detail rejection without repeated failed attempts. The 1.21.3 fault case shrank to 405×228. This models one possible failure, not a diagnosis of Dot's device. Ordinary motion is variable. Another healthy local pair returned 60 and 59 markers respectively, a band trial dipped to 30 before a repeat at 138. The [hosted constrained checks](https://github.com/ossamamehmood/remoq/actions/runs/53313149527/job/165104664102) returned 38 normal and 33 with rejection. No general speedup or sustained high resolution established. Repeat real TestUFO, windowed and fullscreen workloads with new counters.

[Windows fixture](https://github.com/ossamamehmood/remoq/actions/runs/53313028690) passed live Text, 31 ms to the agent alert on loopback, exact Notepad readbacks at cumulative 43, 298, 936, 2936 and 7936 characters and pause across forced socket loss. Provider call and external agent performance remain unverified.
