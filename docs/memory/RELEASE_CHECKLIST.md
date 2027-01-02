# Release checklist

- [ ] Record source revision, supported OS and test route. Run the memory check. Compare against the latest real field baseline.
- [ ] Check Windows, macOS, Linux and browser CI plus the relevant [regression tests](REGRESSIONS.md) on the revision to ship. Keep the test links.
- [ ] Check permissions, privacy, rate controls, dependency advisories, installer launch and update path. Verify the artifacts match the release revision and checksums.
- [ ] Confirm the host binary and deployed guest actually include the change. Record both build labels before asking for another test. If unknown, mark the run inconclusive for that change.
- [ ] After publication, verify reported fixes in the affected environment. Record blocked provider and platform checks explicitly. Do not claim compatibility based on simulated callbacks.
- [ ] Update the changelog, release notes, ledger and benchmark history. Keep the last known good build available. With publication authorized, verify downloads and production after deployment.
