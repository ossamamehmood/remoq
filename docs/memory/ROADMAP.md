# Next development run

Use the [issue ledger](state.json) as the ordered work queue. The issue IDs here are stable across releases.

1. **INPUT and CALL**. Confirm both builds before testing. Capture actual editor text in a disposable fixture, watch for late input, then verify the call alert, real provider response and desktop continuity separately.
2. **DETAIL and PRIORITY**. Verify resolution recovery after host movement and pause. Make sure a local drag cancels guest actions immediately. Never auto-resume a manual pause.
3. **RECOVERY**. Induce a short interruption mid-send. Compare the destination before, after and five seconds later. Preserve deliberate disconnect and clean shutdown.
4. **LATENCY**. Profile small typing updates, scrolling, full motion and idle separately. Optimize the largest measured delay. Compare the same route and bandwidth budget. Track sustained 60 FPS as an aspiration.
5. **STATS**. Verify visible reports and build labels on both clients. Investigate host capture FPS, jitter and freezes where measurable. Use unavailable for unsupported metrics.

Later work includes mobile hosting feasibility, real Android and iOS hardware tests and per-provider audio adapters. Do not count desktop browser emulation as device verification.
