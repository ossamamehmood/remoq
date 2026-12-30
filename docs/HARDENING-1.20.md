# Hardening after Remoq 1.20.0

**Development results only.** The reference release is `bbcea2b`. A local encrypted WebSocket fixture with two Chromium pages exercises the nine-digit ID, zero-candidate fallback, denial, host approval and input. The test relay, generated screen and scratch editor run on the runner. There is no live Muse, Dots or production Vercel session in these results.

## Input and continuity

| Symptom and cause | Implementation | Evidence and limit |
| --- | --- | --- |
| A send could outlive its widget. The sender counted writes without knowing what the host had applied. | Pending keyboard events belong to the approved session. The host serializes numbered entries and confirms its applied position after native input returns. A replacement channel reconciles that position before replay. | The supplied Muse case stopped at 407/560. It was not reproduced on an unchanged Muse host here. See the forced disconnect tests below. |
| Shift could depend on separate events or layout. | Actual glyphs, physical keys and modifier state travel together. The native adapter reconciles modifiers for shortcuts. System Meta shortcuts remain local. | Linux editor results below. The old Linux fixture also passed, so it does not establish a Windows speed or accuracy gain. |
| Expiring transport interrupted the current stream. An early replacement implementation left the player attached to an obsolete track. | Prepare another authenticated room in advance, keep the current display until a replacement frame decodes, then transfer the writer. Account for time already spent listening. Suspend input on an unplanned interruption. | See renewal results below. A static marker can detect a missing picture at the sampled point but cannot rule out a frozen or partially corrupted frame elsewhere. |
| Approval and disconnects were hard to diagnose. | Show request time remaining, interruption codes and transport changes. Retry the same ID after expiration. | Deny and retry exercised by the browser fixture. Real approval delays and host toolbar overlap are N/A. |
| Large changes overloaded image pacing. A stalled first encode disabled motion for the session. | Negotiate VP9 where available, retry timed-out encoders, use small exact fills even for widely separated changes, and discard obsolete pending deltas only for a new independent motion keyframe. | A 1440×810 four-edge recolor previously exceeded the fill bounding-box limit. The new 45-byte payload reconstructs every pixel in the unit test. Prior image-codec bytes for that case are N/A. |

### Reproduce keyboard checks

Run from `apps/web` with Node 24. Use disposable desktops only. Follow the [Attended rooms workflow](../.github/workflows/rooms.yml) for dependencies and test-only environment variables. Use the same test files for both builds.

- `node tests/delivery.mjs` exercises duplicate receipts, Unicode boundaries, uncertain ranges and pause. `node tests/image-pacing.mjs` checks priority spending and pixel reconstruction.
- `xvfb-run -a python3 tests/input-readback.py PATH_TO_INPUT_BINARY` checks a real Linux text widget. Add `--legacy` for the release helper, which requires individual key events. Both binaries returned the exact 171/171 normal block, 105/105 Shift sequence, 171/171 second block and 5,000/5,000 uninterrupted paragraph. Selection, Backspace and Delete passed on both. The new text operation also returned 11/11 Unicode characters. The old client has no comparable text operation.
- `ROOM_RECOVERY=integrity STARTUP=editor ROUTE=none node tests/public.cjs` verifies strings against an in-memory receiver and closes a socket after at least 128 characters of each long send. Waiting for the field measures UI recovery, not time to the next confirmed edit. `tests/native.cjs` separately reads a real editor. Native receipts confirm the OS call, not the final contents of an arbitrary application. A pause, a rejected event or a lost grant can require manual verification of the reported unconfirmed range. Never blindly resend a command.
- Set `SOAK_MINUTES=20`, `60` or `720` for a local endurance run. The hour includes the 20-minute checkpoint. The test sends one message a minute, verifies the accumulated string and single capture, and polls one marker every 50 ms. It does not type continuously. For accelerated renewal only, build with `VITE_TEST_RENEW=1` alongside the two localhost test flags and set `CHECK_RENEW=1` at runtime. Production does not use this shortened interval.

### Verified continuity results

The [20-minute check](https://github.com/ossamamehmood/remoq/actions/runs/52854162065) and [one-hour check](https://github.com/ossamamehmood/remoq/actions/runs/52855325458) used the same application code as the benchmark. Only test instrumentation and documentation changed after `ae3797e`. Early runs reached their last minute but failed the renewal assertion. The harness now explicitly refreshes the diagnostics panel and waits for timestamped entries before counting. The threshold is unchanged.

| Local encrypted test | Approvals | Planned renewals logged | Exact minute messages | Missing marker over 500 ms | Field recovery after forced cuts at 560 / 5,000 characters |
| --- | ---: | ---: | ---: | ---: | ---: |
| 20 minutes, 6310a77 | 1 | 5 | 20/20 | 0 | 207 / 311 ms |
| 60 minutes, d3dc834 | 1 | 15 | 60/60 | 0 | 308 / 208 ms |

The two socket cuts occurred during the initial long sends before the minute loop. Both runs matched the full 171-, 165-, 12-, 560- and 5,000-character samples with no missing or duplicate text. A separate Linux desktop job read back 193 cumulative characters after the physical block, 364 after Remote keyboard and 5,364 after the interrupted 5,000-character send, all exact. The editor already contained 22 test characters before the first block. [Public ID CI](https://github.com/ossamamehmood/remoq/actions/runs/52855325361) passed Windows, Linux, Intel macOS and Apple silicon macOS. The hour-long fixture used simulated input and a generated image, not a physical desktop. No equivalent timed 1.20.0 soak or cut-to-field baseline is available. A separate accelerated local test measured 1,679 / 807 ms field recovery, so a universal subsecond recovery claim is unsupported.

## Codec comparison

`node tests/codecs.cjs` encoded and decoded 36 synthetic scrolling frames per codec at 1440×810 in local Chromium. The configured target was 160 kbps. Rates use a 30 FPS media timeline, not observed live throughput. Quality is median red-channel PSNR over a 980×190 text crop. This is not an OCR or small-text readability test.

| Codec | First frame bytes | Median bytes | Median encode + flush ms | Nominal kbps | Crop dB |
| --- | ---: | ---: | ---: | ---: | ---: |
| VP8 | 28,791 | 3,573 | 33.8 | 1,156 | 28.03 |
| VP9 | 33,254 | 1,409 | 26.2 | 588 | 28.63 |
| AV1 | 34,901 | 4,695 | 40.8 | 1,332 | 25.92 |
| H.264 | 47,909 | 2,816 | 17.8 | 1,010 | 30.26 |

H.264 exceeded the 41,999-byte motion chunk limit on the first frame. VP9 used the fewest median bytes. For this serial encoder, 60 FPS allows 16.7 ms per frame before any other work. All four measured medians exceeded that. At the maximum 40,000 image bytes/s hint, 60 FPS also allows about 667 bytes per frame including overhead. This describes this workload on this runner only. It does not establish a universal frame rate ceiling.

## Local performance comparison

[Raw synthetic samples](relay-profile.ndjson) use the same `ae3797e` test harness against both builds. Run with `FRAME_AGE=1 STAGES=1 MEASURE_WS=1 PROFILE=1 STARTUP=scroll ROUTE=none node tests/public.cjs` against each build separately, using the workflow's local relay and test peer. The schedule was old/new, new/old, old/new on one four-vCPU workspace. Each run requests 120 FPS from a generated canvas, scrolls for ten approximately two-second bins, toggles the background 20 times with a click and then measures five seconds of still content. There is no AI reasoning or real desktop input in this benchmark.

| Metric | 1.20.0 bbcea2b | Candidate ae3797e |
| --- | ---: | ---: |
| Guest app ping RTT, median / p95 ms | 54.5 / 209 | 45 / 144 |
| Pointer down to visible pixel, median / p95 ms | 205.6 / 911.8 | 223.4 / 628.3 |
| First click after scrolling, three runs in ms | 808, 154, 126 | 260, 220, 398 |
| Screen marker age, median / p95 ms | 161 / 593 | 173 / 497 |
| Median delivered dimensions | 918×516 | 1440×810 |
| Median capture reads per second | N/A | 8.9 |
| Median encoded / decoded FPS | 7.5 / 7.25 | 8.9 / 8.7 |
| Active presented FPS, median / bin mean | 7.74 / 6.93 | 9.34 / 10.27 |
| Active inbound guest payload kbps, median | 253.01 | 170.23 |
| Median idle FPS / kbps | 0 / 0.25 | 0 / 0.17 |
| Guest browser drops / reported superseded frames | 0 / 0 | 0 / 0 |

Each build has 30 active bins and 60 clicks. P95 uses nearest rank. The repeated 16-bit millisecond marker uses the shared runner clock and a video frame callback. There were 438 and 645 accepted samples respectively, zero marker mismatches. Marker age includes browser scheduling. A zero drop count cannot detect frames that never reached the player. No matched human readability score was collected. A separate unmarked single run gave 791/1,237 ms versus 279/768 ms click median/p95 before the final presentation change. The large variance is a reason to avoid generalizing from a single run.

### Where time goes

| Loopback measurement, median / p95 ms | bbcea2b | ae3797e |
| --- | ---: | ---: |
| Guest pointer down to simulated host callback | 17.5 / 54 | 29.5 / 82 |
| Callback to next generated draw | 4 / 30 | 4 / 80 |
| Draw to changed pixel at guest | 170.4 / 884.8 | 182.7 / 412.9 |
| Host image processing, per-bin frame averages | 111.2 / 383.7 | 105 / 222.3 |
| Guest decode and submission, per-bin frame averages | 38.5 / 128.9 | 39.5 / 119.6 |

The first three rows divide the same click observations. Quantiles do not add. The last two rows are independent scrolling measurements. Processing includes pixel comparison, encoding and any final pacing wait. Median pre-read pacing and viewer backpressure accumulated 4 ms and 1 ms per candidate bin. Most time was spent producing and displaying pictures. The viewer now submits decoded motion frames directly and retains a separate canvas for later patches. Feedback from a local click marker does not count as a remote response.

The instrumented comparison shows lower median payload, higher median FPS and better tail latency, with **worse median click time and frame age**. Both click targets were missed. No fixed 30 FPS ceiling was demonstrated. The processor keeps one source frame, dependent updates retain their order, and unchanged frames can be skipped. Neither the 120 FPS source request nor the rate hint measures delivered FPS.

One earlier stress run on `e62a0ba` ended after scrolling with a decoder failure. The precise decoder cause is unknown. The candidate drops dependent patches, retires VP9 and requests a new full image inside the authenticated channel. `FAIL_DECODER=1 STARTUP=scroll ROUTE=none node tests/public.cjs` forced a decode error and verified a new color, one capture and subsequent text. All three candidate runs completed. The fault handler does not relax packet authentication.

## Release boundaries

- The owner's Muse reference reported roughly 445 ms RTT, 12–30 active FPS and incorrect punctuation despite 171 characters. Live Muse and Dots after these changes, native OS injection latency in those sessions, regional transit, separate return path and scan-out times, and production frame age are N/A. Local timings neither establish a route floor nor predict a provider's performance.
- Direct WebRTC remains first. Restricted clients can use the existing encrypted WebSocket service. No new TURN/TLS provider or regional route ranking was provisioned. Relayed sessions consume Vercel traffic. At 170.23 kbps sustained, one incoming stream alone would be about 76.6 MB/hour before overhead. This extrapolation is not a Vercel bill. The service already shares a 24,000,000-byte hourly instance budget and enforces per-second and abuse limits. It can reduce throughput or close with 4002. There is no promise of unlimited use. No spending limits have been lifted.
- The public service has a 300-second function lifetime and process-local pairing. A new authenticated room can fail to land on a common instance. Local tests exercise client renewal, not provider eviction. Optional private compatibility services have separate deadlines. A 12-hour session, live cross-region failover and sustained 60 FPS remain unverified. The performance and live-agent release criteria have not passed.
