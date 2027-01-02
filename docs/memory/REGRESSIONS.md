# Regression checks

Use disposable synthetic documents and isolated rooms. Never point automated tests at someone’s live desktop. Run the workflows from the exact branch under review. Tests introduced in PR #4 require a checkout containing those changes.

| Area | Check | Stop condition |
|---|---|---|
| Input | Windows Notepad readback workflow. Compare 255, 638 and 2,000 characters plus 5,000 through recovery. Test a selection, caret change, repeated offset, mixed case and Unicode | Mismatch, delayed edits, replay or receipt presented as verified document text |
| Control | Attended rooms workflow. Exercise local takeover, drag, explicit pause, idle and disconnect | Guest input during pause or stale actions after return |
| Call | Test sender, incoming alert under two seconds, decline, stale callbacks, timeout and end while typing. Record provider audio independently | Missing alert, unintended pause or invented audio status |
| Video | Compare static, scroll and full motion on identical hosts. Check dimensions and text strokes, 1:1, zoom, fullscreen and post-pause recovery | Persistent blur, shrinking viewer or unexplained traffic increase |
| Transport | Test direct and zero-ICE guest separately. Race a final packet with close. Verify denial, approval, reconnect and deliberate termination | Direct-only deployment, stale permission, unapproved capture or reconnection after intentional stop |
| Field | Repeat the [January workload](2027-01-01.md) for at least 23 minutes on matched clients | Unverified tasks counted as passes or new failures in working controls |

Quick local checks with Node 24 from apps/web on the candidate branch:

```sh
node tests/delivery.mjs
node tests/agent-call.mjs
node tests/room-security.mjs
```

Use the workflow definitions for dependency and platform requirements. Log failed runs alongside passing reruns. Keep benchmark sampling separate from automated pass/fail smoke checks.

## Gates after Dot 1.21.2

Use the Attended rooms setup. Save measurements separately for direct and encrypted relay. Record build labels, source and viewer geometry, route, hardware, codec, data budget and wall time. Repeat each motion workload, including a static period, at the same rate on the baseline and candidate.

- [ ] Force one encoder exception with `FAIL_ENCODER=1 MEASURE_WS=1 STARTUP=strip ROUTE=none node tests/public.cjs`. Confirm motion retries, distinct marker progress, no duplicate permission and bounded payload. Also run the healthy case.
- [ ] Run `ACTIVE_CARET=1 HD_DETAIL=1 STARTUP=scroll ROUTE=none node tests/public.cjs` and ordinary HD detail. Require native grid and visible readable text within 3s, stable return to motion, no stale strips through pause and renewal. A full-size grid alone cannot pass.
- [ ] Run `MEASURE_WS=1 STARTUP=clip ROUTE=none node tests/public.cjs` with the same constrained server and delay. Test windowed and fullscreen 720p60 and 1080p60 plus TestUFO independently on Dot. Confirm source timeline, sustained unique markers, freezes, pixel error, throughput, active submission age and input-to-visible latency. No ranking across unmatched conditions.
- [ ] Exercise optional ICE pool rejection, zero candidates, restricted discovery, normal LAN/WAN and browser/native pairs. Verify direct has no room payload. Measure approval, first frame and p50/p95/p99 separately from route checks.
- [ ] Verify Windows keypad shortcuts and ordinary Sudoku Digit1–9 events separately from Unicode bulk exact editor readback of 255, 638, 2000, 5000. Check late writes, held modifiers, focus changes, denial, keyboard interruption and clipboard permission boundaries.
- [ ] Sustain 30+ minutes and a longer run. Disconnect networking mid-input, challenge paused control in an isolated editor, verify takeover, revoke, no replay, recovery without new permissions and clean disconnect. Confirm exact provider conversation, consent, two-way voice, independent hangup and text. Repeat with mobile permissions where the OS supports the action. Unsupported remains unavailable.

For tests added in PR 7 run `SENDER_STALL=1 ROOM_RECOVERY=direct ROUTE=direct node tests/public.cjs` and `NO_ICE_POOL=1 ROOM_RECOVERY=direct ROUTE=direct node tests/public.cjs` on WebRTC-capable machines. Require a new visual marker, pause with no keyboard, restored marker, original approval and no relay payload on the first path. Rejecting a pool must still allow a direct connection when ordinary ICE is available. Run the text fixture with `TEXT_GATE=1` to enforce 3s to measured text contrast. Build the synthetic reference before timing. Do not lower the threshold to accommodate a failing environment.

## Sender and host controls after 1.21.3

Use the constrained-motion workflow with the ordinary clip and FAIL_HINT=1. Reject the detail hint on every configuration. Require exactly one rejection, continued unique visual markers and the unchanged server budget. Also replay STARTUP=strip and FAIL_ENCODER=1. Compare distinct markers, dimensions and guest bytes. Recheck real TestUFO for 90 seconds and 1080p windowed then fullscreen separately. Retain long-tail stalls. Verify Text opens while live and leaves paused sessions paused. Verify selected tab, changed conversation, hidden/ambiguous control, denied microphone and expired binding. Check actual provider audio separately.
