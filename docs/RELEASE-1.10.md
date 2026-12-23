# Remoq 1.10.0 — Adaptive streaming and input

Update the desktop host and refresh the guest browser before pairing. Use the default route first. Direct WebRTC remains preferable when available.

- Capture follows the system and browser defaults. The encrypted relay removes the old fixed 30 FPS capture preference, 18 ms spacing floor, 1280 × 900 resize and 4.8 Mbps pacing target.
- The host adapts to encrypted viewer feedback, encoding time and queued data. The guest replaces obsolete frames while decoding and keeps control messages moving. Connection stats show superseded frames on the guest and viewer feedback time on the host.
- Pointer movement follows browser rendering without the extra delay. Windows and macOS printable input uses the actual character when available. New desktop checks exercise short clicks, mixed case and shifted punctuation.

Performance depends on display capture, encoding, browser policy, network route and server load. Shared relay capacity, packet safety checks and provider socket lifetimes still apply. Faster links can use more bandwidth. Recovery pauses input and does not replay actions. Live control requires host consent. Windows binaries are unsigned and macOS packages are ad hoc signed.
