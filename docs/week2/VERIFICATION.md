# Week 2 transport verification

## Standalone viewer and directory

[Run 52225614443](https://github.com/ossamamehmood/remoq/actions/runs/52225614443/job/161501414604) served the dedicated Connect page and the ID directory on one loopback origin. Registration made no off-site HTTP or WebSocket requests. The page revalidated from cache and the device ID survived a directory process restart. Relay upgrades and a Vercel frontend origin were refused. Device-to-device negotiation still uses STUN.

The simulated desktop and browser-host suites recorded 85,575 and 85,276 combined signaling bytes respectively, with zero relay bytes in both. Both roles passed the consent checks. Only the simulated desktop granted input. A separate 17.8-second 1080p trial requested 120 Hz, decoded 78.6 FPS and observed 45.8 video callbacks per second. Median frame age was 41 ms. Key-to-video latency was 60 / 91 / 92 ms at p50 / p95 / p99 across 100 sequential inputs. The browser and host ran on the same runner. These are not physical display measurements or public internet results.

An [additional run on main](https://github.com/ossamamehmood/remoq/actions/runs/52195183368/job/161403888201) of the earlier 120 Hz experiment decoded 69.9 FPS with 43.5 callbacks/s and 71 ms median key-to-video delay. A higher capture request cannot guarantee lower delay.

## Direct-only development build

[Run 52170349567](https://github.com/ossamamehmood/remoq/actions/runs/52170349567/job/161323791737) exercised revision a2e9189 with two Chromium contexts on one GitHub Linux runner. Both direct tests used moving synthetic 1920 × 1080 content, 100 sequential key acknowledgements encoded into video and no relay. The client measured frame callbacks and decoded RTP frames separately. Neither count measures a physical display.

| Requested capture | Decoded FPS | Video callbacks/s | Median frame age | Key to video p50 / p95 / p99 | Direct video | Relay |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 60 Hz | 59.8 | 45.4 | 45 ms | 57 / 89 / 102 ms | 2.48 Mbps | 0 B |
| 120 Hz | 90.2 | 46.8 | 36 ms | 56 / 88 / 91 ms | 2.44 Mbps | 0 B |

The higher request increased decoded throughput much more than browser callback rate. Durations were 17.02 and 16.78 seconds. These results do not establish sustained 120 FPS, WAN latency, native hardware capture performance, agent-provider compatibility or a speed advantage over another application.

The separate direct-only pairing suite measured 85,560 combined application bytes on the directory sockets, zero relay bytes and zero unexpected WebSocket bytes. It covered both guest roles, reload, approval, scope, pause and denial from Recents. With no candidates, both retries preserved the host invitation. The directory refused relay upgrades. These counts exclude STUN, static downloads and network overhead. They are not provider billing data.


The [initial benchmark revision](https://github.com/ossamamehmood/remoq/commit/061b215b01e332d859fcc3122ad2e12f97100759) is staged. The public site and v1.10.0 installers still use the previous protocol.

## Latest verification

[Revision 454e645](https://github.com/ossamamehmood/remoq/actions/runs/52153438794) passed the native Windows, Linux, Intel Mac and Apple silicon jobs, browser and directory tests, proxy configuration checks and both 45-minute jobs. The earlier legacy pairing and separate startup jobs were excluded by workflow conditions. All tests used controlled local services.

| Final run | Playback counter | Signaling bytes | Relay bytes |
| --- | ---: | ---: | ---: |
| [Direct WebRTC](https://github.com/ossamamehmood/remoq/actions/runs/52153438794/job/161269479586) | 81,008 | 73,162 | 0 |
| [Encrypted WebSocket](https://github.com/ossamamehmood/remoq/actions/runs/52153438794/job/161269479515) | 80,967 | 12,625 | 7,562,513,700 |

Both runs reported 1920 × 1080 at 105 samples, with input checks throughout. Each five-second interval in the first 90 seconds advanced at least 150 frames. Neither run needed sender reattachment. Counters include the browser's playback pipeline and may include dropped frames. Combined WebSocket bytes count both endpoints throughout each test suite. They cannot be used as provider billing figures.

The earlier startup stalls occurred while approved frames continued arriving at the forwarding filter. The direct sender now checks for stalled source counters during active motion, suspends control and reattaches only the original filtered track. The guest must confirm fresh video before control resumes. [Two 90-second tests with induced starvation after the playback period](https://github.com/ossamamehmood/remoq/actions/runs/52153034829) verified blocked input during the interruption and successful input after recovery. The exact browser-level cause of the intermittent stalls remains unknown.

## Earlier automated evidence

[GitHub Actions run 52145534016](https://github.com/ossamamehmood/remoq/actions/runs/52145534016) used disposable desktops and local services. Each OS job paired within one runner. No cloud agent accounts, user desktops or third-party relay credentials were involved.

| Check | Observed result |
| --- | --- |
| [Windows](https://github.com/ossamamehmood/remoq/actions/runs/52145534016/job/161244153349), [Intel Mac](https://github.com/ossamamehmood/remoq/actions/runs/52145534016/job/161244153442), [Apple silicon](https://github.com/ossamamehmood/remoq/actions/runs/52145534016/job/161244153424) and [Linux X11](https://github.com/ossamamehmood/remoq/actions/runs/52145534016/job/161244153306) | The native host and Chrome guest passed direct and forced relay paths. Each disposable editor recorded the click and exact text `remoqRCRReCa!!`. Toolbar pause, resume and stop passed. |
| Linux native host and native guest | Two separate Xvfb displays passed both paths with the same editor assertions. |
| [Browser and directory](https://github.com/ossamamehmood/remoq/actions/runs/52145534016/job/161244153434) | Synthetic tab hosts remained view only. The recording bridge checked both view-only and permitted input. Denial produced zero captures and input. Saved keys, device ID persistence, aliases, favorites, forgetting, signed registration, replay rejection, conflicts, private presence, blocks and ticket revocation passed. |
| Direct selection | Chrome reported a selected host-to-host pair. Direct browser-only tests counted 72,104 combined WebSocket application bytes for signaling and zero relay bytes. These counts span several requests. |
| Fallback and recovery | An intentionally stalled answer exercised fallback after approval. Forced relay, retry before approval, a 16-second interruption, a second loss while paused and restart with retained registry storage passed. The fixture observed new input after recovery. |
| Isolation | Two simultaneous test streams each delivered 5 MiB within one simulated second. A single stream also delivered 65 MiB over 260 simulated seconds. The relay previously treated traffic from unrelated rooms as one budget. Per-socket admission and abuse checks remain. |
| [Hosting](https://github.com/ossamamehmood/remoq/actions/runs/52145534016/job/161244153419) | The unit template, local Caddy proxy, health response and unknown-route rejection passed. Production builds rejected a missing endpoint locally. Public DNS and TLS remain untested. |

## Earlier duration tests

The [direct run](https://github.com/ossamamehmood/remoq/actions/runs/52145534016/job/161244153009) and [relay run](https://github.com/ossamamehmood/remoq/actions/runs/52145534016/job/161244153289) on 061b215 passed all 90 samples over 45 minutes. Both retained 1920 × 1080 at every sample. The fixture checked frame advancement, key delivery and unchanged signaling traffic every 30 seconds.

| Route | Final playback counter | Combined signaling bytes | Combined relay bytes |
| --- | ---: | ---: | ---: |
| Selected WebRTC host → host | 79,295 | 72,390 | 0 |
| Forced encrypted WebSocket | 80,993 | 12,625 | 7,564,510,967 |

The direct path started slowly. Its first three playback counters were 83, 95 and 996. The second interval advanced by just 12 frames in 30 seconds. The cause remains unconfirmed. The duration test verifies continued activity, not a minimum frame rate. Investigate startup before claiming smooth 1080p. The relay advanced by at least 804 frames between samples. Playback counters can include dropped frames. WebSocket counts cover the entire test suite per job, sum both endpoints and include both directions. They are not billed egress. No outside WebSocket was observed. These tests used loopback, not a public provider.

The earlier [direct](https://github.com/ossamamehmood/remoq/actions/runs/52107152017/job/161121462893) and [relay](https://github.com/ossamamehmood/remoq/actions/runs/52107152017/job/161121462481) jobs on e4aa9b9 each passed 90 samples across 45 minutes. The final browser frame counters were 79,468 and 81,007 respectively at 1920 × 1080. The workflow also contained a canceled Mac job. Later revisions changed rendering, capture handoff and relay accounting.

## Matched local performance

The [benchmark](../../apps/web/tests/performance.cjs) used two Chromium contexts on one Linux cloud computer with a four-core CPU quota, a moving 1920 × 1080 canvas, forced local relay and 100 sequential keyboard acknowledgments per run. Each host acknowledgment was encoded in the video pixels. The guest timed from the DOM key event to the returned frame callback. This includes rendering and queuing in this fixture. It excludes OS input injection, a physical display, public internet and agent decision time.

| Revision in execution order | FPS | Median width | Key to video p50 / p95 / p99, ms | Frame age p50 / p95 / p99, ms | Guest Mbps | CPU cores | Median / peak PSS, MiB |
| --- | ---: | ---: | --- | --- | ---: | ---: | --- |
| v1.10.0 | 15.8 | 1920 | 154 / 282 / 451 | 110 / 222 / 350 | 14.6 | 2.31 | 1190 / 1242 |
| 061b215 | 9.4 | 1728 | 214 / 498 / 852 | 135 / 384 / 655 | 7.1 | 2.39 | 1120 / 1208 |
| 061b215 | 17.1 | 1920 | 129 / 316 / 521 | 85 / 182 / 337 | 15.9 | 2.31 | 1150 / 1202 |
| v1.10.0 | 9.6 | 1728 | 250 / 533 / 1007 | 154 / 373 / 778 | 6.9 | 2.57 | 1154 / 1238 |

CPU and proportional set size estimates include the Playwright process and its browser descendants, sampled every half second. Separate relay and directory processes are excluded. The two fast runs had comparable CPU usage. The faster candidate run used more bandwidth and had worse tail latency than the faster baseline run. With variable host load and a small sample there is no demonstrated universal speed multiplier.

To reproduce, build v1.10.0 separately with its localhost PeerJS and relay fixtures on ports 9019 and 9099. Serve it on 5178. Serve the independent test web build on 5194 with its own directory. Run `BASELINE=1 node tests/performance.cjs` and `node tests/performance.cjs` from apps/web, then repeat in reverse order. Keep other desktop workloads idle.

## Extended recovery test

A local Chromium run restored the approved relay session after the independent process was stopped for 90 seconds with persistent state. A fresh keypress reached the recording bridge. The test also passed a separate 16-second interruption, pause, permission scope and disconnect. These checks use synthetic pixels and input. Reproduce with `REMOQ_LONG_OUTAGE=1 node tests/restart-service.cjs` and the [restart fixture](HOSTING.md). The 120-second client retry budget does not extend server authorization.

## Release blockers

1. Provision a persistent, authorized independent WSS directory with durable identity storage. An independent media relay is optional for direct-only deployments and necessary for fallback testing on restricted networks. The [self-hosting instructions](HOSTING.md) cover the server and proxy. A free software license alone supplies no public bandwidth.
2. Verify distinct networks, actual restricted cloud browsers, Windows-to-Mac and reverse sessions, public TLS and separate provider byte counts. Test consent with a real human present. Do not send test credentials in logs.
3. Complete the remaining reliability and security checks, including longer outages, overnight sessions, privacy review, resource benchmarks across hardware classes, and real transfer accounting before enabling file access. Direct connections that fail after establishment may still require a new invitation.
4. Complete subsequent roadmap work and installer validation before promotion. No production release or agent-provider compatibility claim follows from these local tests.
