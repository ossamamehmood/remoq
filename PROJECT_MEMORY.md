# Remoq project memory

Run `python3 tools/memory.py` for the checkout revision, last reported live builds, outstanding problems and next checks. It uses only local files and Git. Start a new development session with “Read AGENTS.md and PROJECT_MEMORY.md, run the memory command and work on the highest relevant open issue.”

## Where work stopped on 1 January 2027

The latest field report tested the **v1.21.0 browser at 0a3efec**. The desktop build was not recorded. [PR #4](https://github.com/ossamamehmood/remoq/pull/4) contains the changes prepared for 1.21.1. No field result in this snapshot establishes how those changes perform. Check current branch, PR, tags and deployment before asking for another retest. A desktop update and a viewer refresh are separate operations.

The main risk is silent input corruption. Preserve normal typing and calculator clicks while testing bulk text. First match the builds, then check exact destination contents. Keep the approved session alive through call requests and restore detail after pause. Capture performance on real restricted networks separately.

| Need | Source |
|---|---|
| Next work, priority, evidence and unresolved issues | [Issue ledger](docs/memory/state.json) · [Roadmap](docs/memory/ROADMAP.md) |
| Latest field run with timeline | [January benchmark](docs/memory/2027-01-01.md) |
| Prior measurements and controlled tests | [Benchmark history](docs/memory/BENCHMARKS.md) |
| Code ownership and transport | [Architecture](docs/memory/ARCHITECTURE.md) |
| Choices to preserve or revisit | [Decisions](docs/memory/DECISIONS.md) |
| How to catch repeat failures | [Regression tests](docs/memory/REGRESSIONS.md) |
| Publication and update checks | [Release checklist](docs/memory/RELEASE_CHECKLIST.md) |
| Version history | [Changelog](CHANGELOG.md) · [GitHub releases](https://github.com/ossamamehmood/remoq/releases) |

For full changes use `git log --first-parent --oneline` and `git log v1.20.0..v1.21.0 -- apps/web/src`. This index summarizes the history. The original commits, release notes and reports retain the details. An agent needs access to this repository to read the memory.
