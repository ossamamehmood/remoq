# Connection and input map

Read [session documentation](../sessions/README.md) and [security policy](../../SECURITY.md) before changing permission or network behavior. File paths below are relative to the repository root. Candidate features are tracked in the [ledger](state.json).

| Concern | Entry point | Invariant |
|---|---|---|
| ID discovery and viewer | apps/web/src/registry.ts, Connect.tsx | A nine-digit ID identifies a request. The host verifies and approves the caller |
| Session | apps/web/src/session.ts | Bind control to the current approved session. Reject stale input across permission changes |
| Video | apps/web/src/relay.ts, motion.ts, damage.ts, image-pacing.ts | Prefer direct WebRTC. On restricted routes pace encrypted updates separately from input and stop commands |
| Compatibility rooms | apps/web/api/attended.js | Check origin, identity, room phase and traffic limits. Preserve explicit close reasons |
| Keyboard | apps/web/src/delivery.ts → session.ts → apps/native/main.cjs → crates/remoq-cli/src/bin/input.rs | Sequence, acknowledge and guard against duplicate delivery. Only destination readback proves exact contents |
| Host controls | apps/native/bar.cjs, apps/native/main.cjs | Preserve pause, host priority, explicit resume and emergency disconnect |
| Voice | apps/web/src/voice.ts, apps/voice/README.md | Human audio requires direct WebRTC. Candidate agent requests use agent-call.ts and depend on a provider for audio |

A browser guest can operate an approved native host. Browser screen capture alone does not confer OS input privileges. Phone-as-viewer tests do not demonstrate Android or iOS system-wide hosting.
