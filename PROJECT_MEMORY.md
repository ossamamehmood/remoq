# Remoq project memory

Run `python3 tools/memory.py` for the checkout revision, last reported live builds, outstanding problems and next checks. It uses only local files and Git. Start a new development session with “Read AGENTS.md and PROJECT_MEMORY.md, run the memory command and work on the highest relevant open issue.”

## Work in progress on 2 January 2027

[Latest Dot evidence](docs/memory/2027-01-02-dot-1213.md) covers 1.21.3 on both sides at 0ce37c2. Track the motion regression and host messaging in [PR #8](https://github.com/ossamamehmood/remoq/pull/8). Check the issue ledger before changing the media budget. Reproduce the YouTube/TestUFO split, preserve ordinary digits, verify Sudoku and compare independent destination text after recovery. The owner requests a tested release from main for live agent testing. Merge and publish after automated checks pass, verify public downloads and the updater, then collect field results separately. Keep field verification marked pending until the matching live report arrives.

| Need | Source |
|---|---|
| Next work, priority, evidence and unresolved issues | [Issue ledger](docs/memory/state.json) · [Roadmap](docs/memory/ROADMAP.md) |
| Latest field run with timeline | [January benchmark](docs/memory/2027-01-02-dot-1213.md) |
| Prior measurements and controlled tests | [Benchmark history](docs/memory/BENCHMARKS.md) |
| Code ownership and transport | [Architecture](docs/memory/ARCHITECTURE.md) |
| Choices to preserve or revisit | [Decisions](docs/memory/DECISIONS.md) |
| How to catch repeat failures | [Regression tests](docs/memory/REGRESSIONS.md) |
| Publication and update checks | [Release checklist](docs/memory/RELEASE_CHECKLIST.md) |
| Version history | [Changelog](CHANGELOG.md) · [GitHub releases](https://github.com/ossamamehmood/remoq/releases) |

For full changes use `git log --first-parent --oneline` and `git log v1.20.0..v1.21.0 -- apps/web/src`. This index summarizes the history. The original commits, release notes and reports retain the details. An agent needs access to this repository to read the memory.
