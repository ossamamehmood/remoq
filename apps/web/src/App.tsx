import { useState, useEffect } from "react";
import {
  ShieldCheck,
  Zap,
  Bot,
  Users,
  Lock,
  Pause,
  Play,
  X,
  Copy,
  Check,
  Terminal,
  EyeOff,
  RefreshCw,
  ArrowUpRight,
  Cpu,
  Github
} from "lucide-react";

type Mode = "human" | "agent";
type HudStatus = "live" | "paused" | "terminated";

const AGENTS = [
  "ChatGPT Dots",
  "Claude Duet",
  "Grok Bot",
  "Muse",
  "Hermes",
  "Claude Code",
  "Cursor",
  "Any MCP Agent"
];

export default function App() {
  const [mode, setMode] = useState<Mode>("agent");
  const [hudStatus, setHudStatus] = useState<HudStatus>("live");
  const [copiedId, setCopiedId] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);
  const [clipEnabled, setClipEnabled] = useState(false);
  const [filesEnabled, setFilesEnabled] = useState(false);

  const sampleId = "741-902-518";
  const cliCmd =
    mode === "agent"
      ? "remoq agent mcp   # connects ChatGPT Dots, Claude Duet, Grok Bot, Muse, Hermes"
      : "remoq connect 741-902-518 --mode human";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "p" || e.key === "P") {
        if (hudStatus === "paused") setHudStatus("live");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hudStatus]);

  const copyText = (text: string, which: "id" | "cli") => {
    navigator.clipboard?.writeText(text).catch(() => {});
    if (which === "id") {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1600);
    } else {
      setCopiedCli(true);
      setTimeout(() => setCopiedCli(false), 1600);
    }
  };

  return (
    <div className="min-h-screen bg-void text-zinc-50 overflow-x-hidden">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-line/70 glass-hud">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <a href="#" className="flex items-center gap-2.5 group">
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#111114" stroke="#27272A" strokeWidth="1.5" />
              <circle cx="15" cy="15" r="7" stroke="#FAFAFA" strokeWidth="2.5" />
              <path d="M19.5 19.5L25 25" stroke="#22D3EE" strokeWidth="2.8" strokeLinecap="round" />
            </svg>
            <span className="font-display font-bold text-lg tracking-tight">Remoq</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm text-zinc-400">
            <a href="#modes" className="hover:text-zinc-100 transition-colors">Modes</a>
            <a href="#film" className="hover:text-zinc-100 transition-colors">Film</a>
            <a href="#security" className="hover:text-zinc-100 transition-colors">Security</a>
            <a href="#benchmarks" className="hover:text-zinc-100 transition-colors">Benchmarks</a>
          </nav>

          <a
            href="https://github.com/ossamamehmood/remoq"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-elevated px-3.5 py-2 text-xs font-medium hover:border-cyan-400/60 transition-colors"
          >
            <Github className="w-3.5 h-3.5" />
            <span>GitHub</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
          </a>
        </div>
      </header>

      {/* Hero */}
      <section className="hero-glow pt-20 pb-16 px-6">
        <div className="max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs text-zinc-300 mb-7">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Built in Rust · P2P QUIC · 534 KB binary</span>
          </div>

          <h1 className="font-display font-bold text-5xl md:text-7xl tracking-tight leading-[1.03] mb-6">
            Your PC, at the <br className="hidden sm:block" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-cyan-400 to-emerald-400">
              speed of QUIC.
            </span>
          </h1>

          <p className="text-lg md:text-xl text-zinc-400 max-w-2xl mx-auto leading-relaxed mb-9">
            Ultra-fast remote desktop for friends and <span className="text-zinc-100">AI agents</span>.
            Never install third-party agents on your PC—let them connect remotely with one Approve/Reject popup,
            password masking, and a rock-solid 24/7 link.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <a
              href="#modes"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 text-void font-semibold px-6 py-3 text-sm hover:bg-cyan-300 transition-colors"
            >
              <Zap className="w-4 h-4" />
              Try Interactive Demo
            </a>
            <a
              href="https://github.com/ossamamehmood/remoq/releases"
              target="_blank"
              rel="noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-6 py-3 text-sm font-medium text-zinc-100 hover:border-zinc-500 transition-colors"
            >
              <Terminal className="w-4 h-4 text-cyan-400" />
              Download Remoq
            </a>
          </div>

          {/* Agent Strip */}
          <div className="mt-14 pt-8 border-t border-line/60">
            <p className="text-xs uppercase tracking-widest text-zinc-500 mb-4">
              Built for every AI agent &amp; MCP client
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {AGENTS.map((a) => (
                <span
                  key={a}
                  className="rounded-md border border-line bg-surface/80 px-3 py-1.5 text-xs font-mono text-zinc-300"
                >
                  {a}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Evergreen Launch Film */}
      <section id="film" className="py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="rounded-2xl border border-line bg-surface overflow-hidden shadow-2xl">
            <video
              controls
              playsInline
              preload="metadata"
              poster="/film/poster.png"
              className="w-full aspect-video bg-void"
            >
              <source src="/film/remoq-launch.mp4" type="video/mp4" />
            </video>
          </div>
        </div>
      </section>

      {/* Dual Modes Interactive Showcase */}
      <section id="modes" className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="font-display font-bold text-3xl md:text-5xl tracking-tight mb-4">
              Two modes. One tiny binary.
            </h2>
            <p className="text-zinc-400 max-w-xl mx-auto">
              Choose <strong className="text-zinc-100">Human Mode</strong> for instant friend-to-friend help,
              or <strong className="text-zinc-100">Agent Mode</strong> so AI agents work inside your desktop safely.
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-6 items-stretch">
            {/* Mode Switcher Card */}
            <div className="rounded-2xl border border-line bg-surface p-6 md:p-8 flex flex-col justify-between">
              <div>
                <div className="inline-flex rounded-xl border border-line bg-void p-1 mb-6">
                  <button
                    onClick={() => {
                      setMode("human");
                      setClipEnabled(true);
                    }}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                      mode === "human"
                        ? "bg-elevated text-zinc-50 border border-line"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <Users className="w-4 h-4 text-cyan-400" />
                    Human Mode
                  </button>
                  <button
                    onClick={() => {
                      setMode("agent");
                      setClipEnabled(false);
                      setFilesEnabled(false);
                    }}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                      mode === "agent"
                        ? "bg-elevated text-zinc-50 border border-line"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <Bot className="w-4 h-4 text-emerald-400" />
                    Agent Mode
                  </button>
                </div>

                <h3 className="font-display font-bold text-2xl mb-3">
                  {mode === "agent"
                    ? "Agents connect to you. Never install them locally."
                    : "Fast, crisp desktop control for real people."}
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed mb-6">
                  {mode === "agent"
                    ? "Your agent downloads the 534 KB Remoq binary or runs remoq agent mcp in its own environment. You paste your 9-digit ID, approve the popup, and pause anytime with Esc."
                    : "Both people launch Remoq, share a 9-digit ID, and connect over direct P2P QUIC with zero lag, hardware encoding, and automatic Wi-Fi failover."}
                </p>

                {/* Pairing ID box */}
                <div className="rounded-xl border border-line bg-void p-4 mb-4 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Your Remoq ID</div>
                    <div className="font-mono text-2xl font-semibold tracking-wider tabular-nums text-zinc-50">
                      {sampleId}
                    </div>
                  </div>
                  <button
                    onClick={() => copyText(sampleId, "id")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-2 text-xs hover:border-cyan-400/50 transition-colors"
                  >
                    {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId ? "Copied" : "Copy ID"}
                  </button>
                </div>

                {/* CLI box */}
                <div className="rounded-xl border border-line bg-void p-3.5 flex items-center justify-between gap-3">
                  <code className="font-mono text-xs text-cyan-300 truncate">{cliCmd}</code>
                  <button
                    onClick={() => copyText(cliCmd, "cli")}
                    className="shrink-0 text-zinc-400 hover:text-zinc-100 transition-colors"
                    aria-label="Copy command"
                  >
                    {copiedCli ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="mt-6 pt-5 border-t border-line/70 flex flex-wrap gap-4 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" /> Ed25519 E2EE
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-cyan-400" /> 24/7 Auto-Reconnect
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5 text-amber-400" /> Password Masking ON
                </span>
              </div>
            </div>

            {/* Interactive Approval & Top HUD Simulator */}
            <div className="rounded-2xl border border-line bg-surface p-6 md:p-8 flex flex-col justify-between">
              <div>
                <div className="text-xs uppercase tracking-widest text-zinc-500 mb-3">
                  Interactive Host Controls Preview
                </div>

                {/* Always-on-top translucent HUD bar */}
                <div className="rounded-full border border-line glass-hud px-4 py-2 mb-6 flex items-center justify-between gap-3 shadow-lg">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        hudStatus === "live"
                          ? "bg-emerald-400"
                          : hudStatus === "paused"
                          ? "bg-amber-400"
                          : "bg-rose-500"
                      }`}
                    />
                    <span className="text-xs font-medium truncate">
                      {hudStatus === "live"
                        ? `LIVE · ${mode === "agent" ? "Muse" : "Friend"}`
                        : hudStatus === "paused"
                        ? "PAUSED · Press P to resume"
                        : "DISCONNECTED"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {hudStatus === "live" ? (
                      <button
                        onClick={() => setHudStatus("paused")}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2.5 py-1 text-[11px] font-medium hover:bg-amber-500/25 transition-colors"
                      >
                        <Pause className="w-3 h-3" /> Esc Pause
                      </button>
                    ) : (
                      <button
                        onClick={() => setHudStatus("live")}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-medium hover:bg-emerald-500/25 transition-colors"
                      >
                        <Play className="w-3 h-3" /> Resume
                      </button>
                    )}
                    <button
                      onClick={() => setHudStatus("terminated")}
                      aria-label="Kill session"
                      className="rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 p-1 hover:bg-rose-500/30 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Approve / Reject Popup Card */}
                <div className="rounded-xl border border-line bg-elevated p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider mb-1.5 ${
                          mode === "agent"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-cyan-500/15 text-cyan-300"
                        }`}
                      >
                        {mode === "agent" ? "AI Agent Request" : "Human Request"}
                      </span>
                      <div className="font-display font-semibold text-lg">
                        {mode === "agent" ? "Muse · Video Task" : "Alex's Laptop"}
                      </div>
                    </div>
                    <div className="text-right font-mono text-[11px] text-zinc-400">
                      <div>Fingerprint</div>
                      <div className="text-zinc-100">A3F9-88C2</div>
                    </div>
                  </div>

                  <div className="space-y-2.5 text-xs border-t border-line/70 pt-4 mb-5">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-300">View screen + password redaction</span>
                      <span className="text-emerald-400 font-mono">ALWAYS ON</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-300">Mouse &amp; keyboard control</span>
                      <span className="text-emerald-400 font-mono">GRANTED</span>
                    </div>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-zinc-300">Clipboard sync</span>
                      <input
                        type="checkbox"
                        checked={clipEnabled}
                        onChange={(e) => setClipEnabled(e.target.checked)}
                        className="accent-cyan-400"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-zinc-300">File transfer</span>
                      <input
                        type="checkbox"
                        checked={filesEnabled}
                        onChange={(e) => setFilesEnabled(e.target.checked)}
                        className="accent-cyan-400"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setHudStatus("terminated")}
                      className="rounded-lg border border-line bg-void py-2.5 text-xs font-medium text-rose-300 hover:border-rose-500/50 transition-colors"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => setHudStatus("live")}
                      className="rounded-lg bg-emerald-500 py-2.5 text-xs font-semibold text-void hover:bg-emerald-400 transition-colors"
                    >
                      Approve Session
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Benchmarks */}
      <section id="benchmarks" className="py-16 px-6 border-y border-line/70 bg-surface/40">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div className="rounded-2xl border border-line bg-surface p-6">
              <div className="font-mono text-3xl md:text-4xl font-semibold text-cyan-400 tabular-nums">534 KB</div>
              <div className="text-xs text-zinc-400 mt-2">Stripped Rust release binary</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-6">
              <div className="font-mono text-3xl md:text-4xl font-semibold text-emerald-400 tabular-nums">1.67 µs</div>
              <div className="text-xs text-zinc-400 mt-2">Control frame encode + decode</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-6">
              <div className="font-mono text-3xl md:text-4xl font-semibold text-zinc-50 tabular-nums">18.6 µs</div>
              <div className="text-xs text-zinc-400 mt-2">1080p password-box masking</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-6">
              <div className="font-mono text-3xl md:text-4xl font-semibold text-amber-400 tabular-nums">24/7</div>
              <div className="text-xs text-zinc-400 mt-2">Bounded RAM + QUIC reconnect</div>
            </div>
          </div>
          <p className="text-center text-xs text-zinc-500 mt-5">
            Measured directly via <code className="font-mono text-zinc-300">remoq bench</code> in release mode.
          </p>
        </div>
      </section>

      {/* Security & Cloudflare Audit */}
      <section id="security" className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-12">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-emerald-400 mb-3">
              <ShieldCheck className="w-4 h-4" />
              Audited with Cloudflare Security Audit methodology
            </div>
            <h2 className="font-display font-bold text-3xl md:text-5xl tracking-tight mb-4">
              Zero local agent installs. Zero silent leaks.
            </h2>
            <p className="text-zinc-400 leading-relaxed">
              Every trust boundary—from untrusted control frames to password pixels and clipboard permissions—is
              enforced in Rust at the host daemon layer and audited using a multi-phase adversarial checklist.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-line bg-surface p-6">
              <EyeOff className="w-6 h-6 text-amber-400 mb-4" />
              <h3 className="font-display font-semibold text-lg mb-2">Pre-Encode Password Masking</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Password inputs and denylisted managers (1Password, Bitwarden, KeePass, Keychain) are blacked out
                before video encoding and stripped from the AI accessibility tree.
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-6">
              <Lock className="w-6 h-6 text-cyan-400 mb-4" />
              <h3 className="font-display font-semibold text-lg mb-2">Strict Capability Isolation</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Clipboard sync and file transfer default to OFF for all AI agents and are hard-rejected by the daemon,
                even if an agent requests them directly over MCP.
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-6">
              <Cpu className="w-6 h-6 text-emerald-400 mb-4" />
              <h3 className="font-display font-semibold text-lg mb-2">Tamper-Evident Audit Log</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Every request, approval, pause, and kill event is SHA-256 hash-chained inside a bounded ring buffer—flat
                memory for multi-week sessions with zero secret logging.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line py-10 px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-zinc-200">Remoq</span>
            <span>· Apache-2.0 Open Source · Designed with Design-Intelligence</span>
          </div>
          <div className="flex items-center gap-5">
            <a
              href="https://github.com/ossamamehmood/remoq"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-200 transition-colors"
            >
              GitHub
            </a>
            <a
              href="https://github.com/ossamamehmood/remoq/blob/main/SECURITY.md"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-200 transition-colors"
            >
              Security
            </a>
            <a
              href="https://github.com/ossamamehmood/remoq/releases"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-200 transition-colors"
            >
              Releases
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
