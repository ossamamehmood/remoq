# Remoq Direct 1.11.0 · Self-hosted edition

**Requires your own Remoq Direct directory and HTTPS hostname.** Use the matching desktop software and browser page together. The public v1.10.0 website cannot pair with this edition. Existing public users should stay on [v1.10.0](https://github.com/ossamamehmood/remoq/releases/tag/v1.10.0) unless they have a directory.

## Start a session

1. The operator deploys **Remoq-Direct-Source.zip** on an independent host using its README. The server handles IDs and signaling. No Vercel account or relay is needed.
2. Install the desktop host and enter the HTTPS address of the trusted directory once. Each directory has its own IDs and device history. Verify the hostname independently.
3. Select **Start invitation**. A person or agent with an interactive WebRTC-capable browser opens the same HTTPS address, enters their name and your nine-digit ID, selects a role and requests access. Both desktop clients can also join by ID.
4. Verify the caller separately before accepting. Names are self-reported. Grant keyboard and mouse control only to someone you trust. Pause or stop locally using the session toolbar.

## Downloads

- Windows x64 · Remoq-Setup-x64.exe or the portable ZIP. The installer uses a separate Remoq Direct folder.
- macOS · Select arm64 for Apple silicon or x64 for Intel. Extract into a separate writable directory and grant Screen Recording and Accessibility access as needed.
- Linux x64 · Extract into a separate writable directory. Use X11 for live control.
- Verify the download against SHA256SUMS.txt. The Windows installer lacks an Authenticode signature. macOS builds are ad hoc signed and not notarized. Follow your operating system and organization’s security requirements.

## Scope and limitations

Direct WebRTC only. A blocked WebRTC route cannot be relayed. Browser hosts share video only. Desktop input requires one compatible display. The agent role works through the viewer and requires an agent environment that can interact with it. No specific provider is certified. No zero-latency or fixed FPS guarantee. The [benchmark notes](https://github.com/ossamamehmood/remoq/blob/v1.11.0/docs/week2/VERIFICATION.md) describe controlled runs.
