# Direct video benchmark

**Remoq is not ranked in the published WAN comparison.** TailRemote's [EU240 result](https://github.com/LewisOrton/remote-desktop-benchmark/blob/b6200eeb2aa10ffc5d8b37a529b6a8e7a0971fdd/results/v1.0/eu240/win_eu240_tailremote.json) reports 53.22 unique FPS overall, 11.41% dropped, zero freezes and 33.33 ms p95 intervals. Its code-scroll segment reports 53.58 FPS. These are publisher measurements. Remoq's tests below used two Chromium pages on the same GitHub-hosted Linux runner.

## What changed

Direct agent calls now prefer VP9 profile 0 where the browser can negotiate it. Other compatible codecs remain available. Human sessions retain browser codec ordering. The encrypted fallback for browsers without ICE candidates is a separate path. See the [relay report](HARDENING-1.20.md) for its results and Vercel constraints.

The direct sender now checks encoder progress before resetting a stalled source. Recovery replaces the sender track with a clone of the permission-filtered output. A new frame must be confirmed before input resumes. The clone follows pause and disconnect. Connection stats show the negotiated codec, recent payload rate, capture or encode/decode FPS and browser freeze counters when available. Browser freeze definitions can differ from the 200 ms benchmark threshold.

## 720p local comparisons

The [codec trial](https://github.com/ossamamehmood/remoq/actions/runs/52911266822) used two 32-second runs per option. Entries are averages across runs, except freezes which are summed. Capture targeted 60 FPS. VP9 used less bandwidth with higher encode time. Codec choice depends on the endpoint hardware.

| Trial | Unique FPS | Freezes over 200 ms | Mean encode ms/frame |
| --- | ---: | ---: | ---: |
| VP8 text | 43.23 | 2 | 5.07 |
| VP8 motion | 43.77 | 0 | 5.82 |
| VP9 text | 44.78 | 0 | 11.49 |
| H.264 text | 40.77 | 2 | 8.17 |

The [default negotiation test](https://github.com/ossamamehmood/remoq/actions/runs/52912181994) then used the application without codec overrides for two calls between forced VP8 controls. The workflow failed because the first VP8 call stalled. All four rows are included.

| Run | Encoded FPS | Unique FPS | Payload kbps | Freezes | Worst gap ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| VP8 control | 26.38 | 21.72 | 1,078 | 1 | 16,260 |
| Default VP9 | 59.97 | 46.13 | 1,913 | 0 | 50.1 |
| Default VP9 | 59.91 | 46.38 | 1,935 | 0 | 50.1 |
| VP8 control | 56.88 | 48.72 | 2,216 | 0 | 133.3 |

The first VP8 run stopped advancing both source and encoder counters. Its low average bitrate reflects a stall. VP9 averaged 46.25 unique FPS and 1,924 kbps. The second VP8 control delivered more unique frames. The discrepancy between encoded and displayed frames warrants separate decoder, compositor and sampling measurements. A frame reaching the encoder is not proof it reached the screen.

## Reproduction and limits

The [direct job](../.github/workflows/rooms.yml) runs on a push with `[direct-bench]` in the commit message on a supported branch. It checks out the [MIT-licensed workload](https://github.com/LewisOrton/remote-desktop-benchmark/tree/b6200eeb2aa10ffc5d8b37a529b6a8e7a0971fdd) at a pinned revision. Only the test runner loads it. The guest must have an open direct data channel and no guest relay socket. The test has a one-second hard stall failure threshold and reports every gap over 200 ms.

The [adapter](../apps/web/tests/direct-bench.cjs) feeds the generated code-scroll canvas into the normal approved media path. At each viewer video callback it samples the barcode row, checks sync and CRC-8, and counts changed IDs. It includes leading and trailing gaps. A callback can miss a displayed frame. This is a diagnostic integration, not the upstream recording analyzer. No physical screen recording, WAN impairment, native desktop capture, human readability score or live Muse test was included. No public Vercel session was used.

A comparable ranking requires the full workload on the same host, viewer, network, resolution and capture cadence as the other products. Record the viewer and use the upstream analyzer, retaining recordings of synthetic content only. Report repeated runs including freezes, decode errors, text quality, bandwidth and click latency separately. A direct benchmark cannot predict restricted cloud-agent relay FPS.

## Remaining reliability checks

The [desktop and relay suite](https://github.com/ossamamehmood/remoq/actions/runs/52912908302) passed. [Public ID checks](https://github.com/ossamamehmood/remoq/actions/runs/52912908334) passed on retry, including community discovery and Apple silicon. On a failed Apple silicon run, the scratch editor lost focus during input. Other runs stopped partway through physical typing. The successful retry read back 190 cumulative characters after the physical sample and 361 after Remote keyboard. The test now records focus and session status on readback mismatch. The intermittent failure has not been conclusively resolved.

Do not use these results to claim a WAN win or a release-ready build. The VP8 control stall, intermittent Mac input issue and unverified restricted-browser performance remain open.
