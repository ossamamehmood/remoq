# Attended session review

## Release scope in 1.3.0

Public sharing now rejects monitor and window sources before negotiation and rechecks the surface on each frame. A video processor forwards frames only within both wall-clock and monotonic time limits. Browsers without the required interfaces fail closed. Browser scheduling can still delay local cleanup. Any image already shared can be retained. There is no automatic redaction inside a tab.

The findings below apply to the original development build. Full-monitor sharing with input remains restricted to a separately launched loopback development environment. Do not distribute that companion for production use. The packaged control center links to the public view-only site.

## Original review

Targeted self-review with the Cloudflare security-audit diff tooling at ff8913ca900023b4b50b7d0db54fb9c321d7d29f. The findings below come from code inspection. The gate applies a medium severity threshold. Freeze events now close capture, and focus changes, visibility changes and sensitive operations check wall time. These measures still depend on browser scheduling. Keep this build off stable channels.

### Security review of this change: 2 blocking findings

**MEDIUM: Whole-display sharing lacks sensitive-window masking**  
`apps/web/src/session.ts:292` · confidence high · introduced · information-disclosure

- Impact: Private notifications and credential prompts can reach the approved guest while sharing. Reviewed input requires sharing the full display.
- Fix: Require a validated capture exclusion or isolation boundary before production use. Use a disposable test desktop meanwhile.

**MEDIUM: Browser timing alone cannot guarantee the screen capture cutoff**  
`apps/web/src/session.ts:326` · confidence medium · introduced · session-management

- Impact: Browser suspension or scheduling delays can delay the host-side timeout and leave a session active beyond the expected lifetime.
- Fix: Enforce expiration with an independent native capture watchdog and test suspension and resume.

- Not reviewed: Hosted services, external agents, dependencies and multi-machine native behavior
- Reviewer note: Targeted self-review only. Block promotion on unresolved medium findings.

<sub>Automated review of the diff. Gate: severity medium, confidence medium. It does not replace human review.</sub>
