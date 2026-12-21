# Desktop preview review

## Design and motion

The new website uses locally bundled Geist and Geist Mono, a single chartreuse action color, visible focus states and reduced-motion behavior. The control center is the same HTML document in the offline app and embedded preview. Only the installed app populates machine-specific paths. The native Windows launcher remains available for stable updates.

Reviewed the [Design-Intelligence library](https://github.com/ossamamehmood/Design-Intelligence/tree/main/skills) for typography, anti-slop design, precision UI, scroll motion, launch film and Remotion guidance. Reviewed the [RustDesk desktop home page](https://github.com/rustdesk/rustdesk/blob/master/flutter/lib/desktop/pages/desktop_home_page.dart) for permission discovery and [Deskflow's main window](https://github.com/deskflow/deskflow/blob/master/src/lib/gui/MainWindow.cpp) for application state. The film uses original animated vector geometry, illustrative prompts, a synthesized soundtrack and no URL or version. The README uses a silent WebP preview linked to the player.

## Verification boundaries

The workflow runs workspace tests, builds a universal macOS bundle, exercises Unix MCP discovery and denial before connection, and exercises Windows setup, GUI launch, MCP discovery, reinstall and uninstall. The Linux display test uses an isolated virtual display. Monitor scaling, regional keyboards, interactive macOS consent, Apple notarization and named third-party client integrations still need validation.

Local Chromium checks covered all five routes at 320, 390 and 1360 CSS pixels, including the interactive permissions panel and Linux setup tab. The film was checked across six shots. On-demand capture and a local control file avoid background video streaming and an additional network listener. The bench command measures library operations. There is no measured throughput or latency advantage over commercial remote desktop products.

## Security review

Used the [Cloudflare security-audit diff workflow](https://github.com/cloudflare/security-audit-skill/tree/ff8913ca900023b4b50b7d0db54fb9c321d7d29f/skills/security-audit) to build a review packet and run its gate for the desktop change. This was a targeted self-review. It does not constitute independent verification or certification.

The gate recorded one medium finding about literal text in helper process arguments. The implementation now pipes text to Linux helpers and passes it in process-scoped macOS environment variables with fixed scripts. Same-user and privileged process inspection remains possible. Helpers are launched from fixed system paths. Windows rechecks the session lifetime after consent. Linux declines Wayland sessions. Capture output is bounded, but helpers can still allocate memory internally and macOS uses a temporary private directory. The generated configuration contains a local path, escapes embedded markup, and has a restrictive network policy. No credentials are embedded.

RustSec and npm dependency audits are point-in-time checks. GitHub release integrity still depends on publisher account security. Avoid granting access to clients you do not trust.
