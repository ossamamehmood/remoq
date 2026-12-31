# Remoq real-world agent benchmark

## Muse baseline

The user supplied these results for v1.20.0, build `bbcea2b`. Muse used the encrypted relay. The observed round trip was 416–447 ms. The first room expired. The tester reported two reconnects in 17 minutes. There was no independent trace identifying the cause of either reconnect.

| Workload | Observed result |
| --- | --- |
| Notepad | Exact 221-character and 500-character samples |
| Interactive typing | `v1.20.0` became `v1.00` and `encrypted` became `rrrrypted`. The em dash was blocked. |
| Calculator | 18 of 18 clicks landed. Result 30,767. |
| 2048 and Sudoku | Merged a 16 tile. Sudoku selection worked. |
| YouTube | Player set to 1080p60. Fullscreen viewer measured 0.9 FPS at 40 kbps. Small text was hard to read. |

The tester scored mouse 7/10, keyboard 4/10, video 2/10, stability 5/10 and overall experience 4.5/10. The player setting is separate from the frames the viewer received. The measured 40 kbps does not identify the server pacing hint.

## Development checks

The following tests ran with generated content and local or hosted test machines. No production agent scores have been assigned to these changes.

* **Typing.** The native tests read the scratch editor after normal typing of `v1.20.0 encrypted` and Remote keyboard submission of `v1.20.0 encrypted —`. A simulated 430 ms acknowledgment path delivered 152 characters in seven packets. This exercises the delivery queue and excludes screen feedback.
* **Takeover.** A separate X11 client moved the cursor and held a drag past the 1.25 s idle threshold. The adapter rejected text and mouse movement, then accepted a new move after release and inactivity. A separate browser fixture verified that manual Pause survives the agent yielding control.
* **Recovery.** A forced zero-candidate test interrupted two encrypted rooms, checked exact 560- and 5,000-character readback, rotated through two more rooms on accelerated timers and preserved approval. The observation window does not establish weeks of uptime.
* **Dense motion.** The fixture requested 60 FPS and panned a synthetic texture on a 1440×810 canvas. A local copy of the relay advertised 5,000 image bytes/s. Ten approximately two-second viewer bins per run gave the following results. Local server advertising avoids adding a proxy to the measurement path. Browser timing, processor load, burst credit and message overhead affect each sample. A service hint is not a hard per-second payload limit.

| Build | Median active FPS | Mean active FPS | Mean guest kbps | Settled dimensions |
| --- | ---: | ---: | ---: | --- |
| v1.20.0 | 0.99 | 1.14 | 38.62 | 407×229 |
| Development run 1 | 9.01 | 8.75 | 51.25 | 1440×810 |
| Development run 2 | 9.41 | 7.70 | 47.30 | 1440×810 |

The development runs moved at 438×246 before returning to the full test canvas on a compressible still image. Some two-second bins still fell below 1 FPS. The change spends existing burst credit more effectively and uses more payload than the baseline in this scenario. The shared service budget is unchanged. No Vercel billing inference can be drawn from local guest payloads. The benchmark is not YouTube or a replication of another product's WAN test.

See the [direct benchmark](docs/DIRECT-BENCHMARK.md) and [relay methodology](docs/HARDENING-1.20.md) for separate workloads.

## Reproducible agent acceptance exercise

Use a matching viewer and host, a temporary test desktop and a known tester. Never include a device ID, IP, screenshot of private content, invitation or token in the report. Stop on unexpected access, privacy or permission prompts.

1. Record the build, role, route, approval wait, time to first moving frame and actual viewer dimensions. Use the same route and workload for comparisons.
2. In a blank unsaved editor, type the two samples above ten times through ordinary keys and the Remote keyboard separately. Count missing, repeated or substituted characters. Check selection, Shift, Backspace, arrows and undo. Read the resulting text before retrying failed input.
3. Move the editor to a screen corner, resize it and target the first and last characters. Open Calculator and verify 127 × 243 − 94 = 30,767. Report hits and misses. Try a short local puzzle with arrow keys. Avoid account changes.
4. Scroll readable text for a minute, then play a permitted motion clip for a minute. Record active viewer FPS, gaps over 200 ms, longest freeze, image dimensions, bitrate, round trip and input-to-visible latency when measurable. Keep still periods separate.
5. Have the host take over the pointer and hold a drag. Check there is no guest input during takeover or stale input afterwards. Test manual Pause, Resume and Disconnect independently. Test a brief network interruption with an unsent draft. Keep the session active for 15–20 minutes. Log every reconnect, whether approval persisted and the exact first error if it fails.
6. Close only the test documents without saving. Report unmeasured results as N/A. Never infer input delay from ping or count display refreshes as unique frames.
