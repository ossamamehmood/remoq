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
