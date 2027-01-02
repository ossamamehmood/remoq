import React, { useState, useEffect, useRef } from "react";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import {
  ArrowUpRight,
  ArrowDownToLine,
  Play,
  Monitor,
  Command,
  Terminal,
  Check,
  Copy,
  Menu,
  X,
  MousePointer2,
  Keyboard,
  Scan,
} from "lucide-react";
const Connect = React.lazy(async () => {
  const [panel, registry] = await Promise.all([import("./Connect"), import("./registry")]);
  await registry.prepareRoutes();
  return panel;
});
const repo = "https://github.com/ossamamehmood/remoq",
  release = repo + "/releases/latest/download/";
const systems = [
  {
    icon: Monitor,
    name: "Windows",
    arch: "x64",
    file: "Remoq-Setup-x64.exe",
    setup:
      "Run setup as a standard user. Open Remoq from Start, then share your ID or connect with the host’s ID.",
    note: "Includes the agent CLI. Windows may warn about an unsigned publisher.",
  },
  {
    icon: Command,
    name: "macOS",
    arch: "Apple silicon",
    file: "Remoq-macOS-arm64.tar.gz",
    setup:
      "Extract the archive, move Remoq.app to Applications, then open it. Check Accessibility, Automation and Screen Recording in System Settings.",
    note: "Ad hoc signed, without Apple notarization. Gatekeeper may block launch. Use a source build if needed.",
  },
  {
    icon: Terminal,
    name: "Linux",
    arch: "x64 · X11",
    file: "Remoq-Linux-x64.tar.gz",
    setup:
      "Extract the archive and run ./Remoq inside the folder. Install xdg-utils, zenity, xdotool and imagemagick with your package manager.",
    note: "Requires an X11 desktop. Wayland sessions are unsupported.",
  },
];
const links = [
  "Product",
  "Interface",
  "Setup",
  "Security",
  "Downloads",
  "Connect",
];
function Film() {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  async function toggle() {
    const player = video.current;
    if (!player) return;
    if (!player.paused) {
      player.pause();
      return;
    }
    setFailed(false);
    try {
      await player.play();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setFailed(true);
    }
  }
  return (
    <div className="film" id="film">
      <video
        ref={video}
        src="/film/remoq-launch.mp4"
        poster="/film/poster.png"
        playsInline
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        aria-label="Remoq launch film with narration"
      >
        <track
          kind="captions"
          src="/film/english.vtt"
          srcLang="en"
          label="English"
        />
      </video>
      <button
        className="film-toggle"
        onClick={toggle}
        aria-label={playing ? "Pause film" : "Play film with sound"}
      >
        {!playing && (
          <span>
            <Play fill="currentColor" aria-hidden="true" />
          </span>
        )}
      </button>
      {failed && (
        <a className="film-error" href="/film/remoq-launch.mp4">
          Open film directly
        </a>
      )}
    </div>
  );
}
function Preview() {
  return (
    <section>
      <div className="intro">
        <div>
          <small>Control center</small>
          <h2>Try the interface.</h2>
        </div>
        <p>
          Switch tabs, inspect permissions and copy a sample configuration. This
          demo cannot see or control your computer.
        </p>
      </div>
      <div className="shell">
        <iframe loading="lazy" title="Interactive Remoq setup preview" src="/console.html" />
      </div>
    </section>
  );
}
function Downloads() {
  return (
    <section className="downloads">
      <small>Desktop downloads</small>
      <h2>Choose your platform.</h2>
      <p>
        Use the desktop app to grant control. Guests can join from a browser.
        Upgrading from 1.4? Install this version manually.
      </p>
      {systems.map(({ name, arch, file, note, icon: Icon }) => (
        <article key={name}>
          <Icon />
          <div>
            <h3>
              {name} <small>{name === "macOS" ? "Apple silicon + Intel" : arch}</small>
            </h3>
            <p>{note}</p>
          </div>
          <div className="platform-links">
            <a className="cta" href={release + file}>
              <ArrowDownToLine /> {name === "macOS" ? arch : "Download " + name}
            </a>
            {name === "macOS" && <a href={release + "Remoq-macOS-x64.tar.gz"}>Intel Mac <ArrowDownToLine /></a>}
            {name === "Windows" && <a href={release + "Remoq-Windows-x64.zip"}>Portable ZIP <ArrowDownToLine /></a>}
          </div>
        </article>
      ))}
      <div className="actions">
        <a href={release + "Remoq-Voice.zip"}>
          Remoq Voice for Chrome and Edge ↗
        </a>
        <a href={release + "remoq.exe"}>Windows CLI only ↗</a>
        <a href={release + "SHA256SUMS.txt"}>SHA-256 checksums ↗</a>
        <a href={repo + "/releases/latest"}>Release notes ↗</a>
      </div>
    </section>
  );
}
function Setup() {
  const [platform, S] = useState(0),
    [label, L] = useState("Copy");
  const code = JSON.stringify(
    {
      mcpServers: {
        remoq: {
          command: [
            "C:\\Tools\\remoq.exe",
            "/Applications/Remoq.app/Contents/MacOS/remoq",
            "/absolute/path/to/resources/remoq",
          ][platform],
          args: ["agent", "mcp"],
        },
      },
    },
    null,
    2,
  );
  return (
    <section>
      <small>Setup guide</small>
      <h2>Make the connection.</h2>
      <div className="actions">
        {systems.map((s, i) => (
          <button
            aria-pressed={platform === i}
            key={s.name}
            onClick={() => S(i)}
          >
            {s.name}
          </button>
        ))}
      </div>
      <h3>01　Install the desktop tools</h3>
      <p>{systems[platform].setup}</p>
      <h3>02　Invite a person or browser agent</h3>
      <p>
        Keep Connect open. Copy Your ID and send it privately. The guest
        opens <a href="#connect">Connect</a>, pastes the ID and chooses Human or
        AI Agent. Verify who is joining before accepting. For live control,
        check Allow mouse and keyboard control and confirm the system prompt.
      </p>
      <h3>03　Give instructions</h3>
      <p>
        Text keeps sharing live. Pause before opening private content. Send a note to the viewer or use{" "}
        <a href={repo + "/tree/main/apps/voice"}>Remoq Voice</a> on your chosen
        chat tab. Review the draft before sending. A cloud agent needs its own
        browser that can interact with live video. Provider support varies.
      </p>
      <h3>Optional · Local MCP client</h3>
      <p>
        Copy the JSON from the control center or edit this example to match your
        executable path. Merge the entry into your client's MCP settings and
        restart it.
      </p>
      <div className="code">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              L("Copied");
            } catch {
              L("Select manually");
            }
            setTimeout(() => L("Copy"), 1800);
          }}
        >
          {label === "Copied" ? <Check /> : <Copy />}
          {label}
        </button>
        <pre>{code}</pre>
      </div>
      <h3>Test the MCP connection</h3>
      <p>
        Ask your client to run remoq_connect, approve the prompt, then run
        remoq_status. Use remoq_disconnect to end the session. The client must
        support local MCP over stdio.
      </p>
    </section>
  );
}
function Security() {
  return (
    <section>
      <small>Security & privacy</small>
      <h2>Review before sharing.</h2>
      {[
        [
          "Who can connect?",
          "A guest needs the host’s ID and host approval. Names are self-reported. Verify identity separately. Live control lets guests act as you without approval for each action.",
        ],
        [
          "What can an agent see?",
          "Live control shares your entire display, including notifications. Close sensitive windows first. The separate local MCP tools ask before each screenshot.",
        ],
        [
          "How do I stop?",
          "Pause or disconnect on the host toolbar. A new connection requires fresh approval. Local MCP sessions expire after ten minutes.",
        ],
        [
          "Can I trust a download?",
          "Compare the file with the release checksums. The Windows build lacks publisher signing and the Mac app lacks notarization. GitHub controls both the downloads and checksums.",
        ],
        [
          "What about updates?",
          "The Windows app checks stable GitHub releases and verifies the installer digest after you approve an update. On Mac and Linux, download the new archive when prompted.",
        ],
      ].map(([q, a]) => (
        <article key={q}>
          <div>
            <h3>{q}</h3>
            <p>{a}</p>
          </div>
        </article>
      ))}
      <a className="cta" href={repo + "/security/advisories/new"}>
        Report privately <ArrowUpRight />
      </a>
    </section>
  );
}
function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
        <small>Remote desktop for people and agents</small>
        <h1>
          Your desktop.
          <br />
          <em>Your call.</em>
        </h1>
        <p>
          Join from a browser or share your screen from the app. Give a trusted
          guest mouse and keyboard access, then pause or disconnect at any time.
        </p>
        <div className="actions">
          <a className="cta" href="#downloads">
            Get Remoq <ArrowDownToLine />
          </a>
          <a href="#connect">
            Connect by ID <ArrowUpRight />
          </a>
        </div>
        </div>
        <div className="art" aria-hidden="true">
          <svg viewBox="0 0 500 374" fill="none">
            <defs>
              <linearGradient id="sky" x2=".25" y2="1">
                <stop stopColor="#152c31"/><stop offset="1" stopColor="#7cafa0"/>
              </linearGradient>
              <linearGradient id="ridge" x2=".3" y2="1">
                <stop stopColor="#baff64"/><stop offset="1" stopColor="#26523d"/>
              </linearGradient>
              <clipPath id="viewport"><rect x="30" y="54" width="440" height="270" rx="9"/></clipPath>
            </defs>
            <rect x="20" y="14" width="460" height="320" rx="18" fill="#191f20" stroke="#56635f"/>
            <g fill="#84908e"><circle cx="42" cy="34" r="4"/><circle cx="55" cy="34" r="4"/><circle cx="68" cy="34" r="4"/></g>
            <text x="250" y="39" textAnchor="middle" fontSize="13" fill="#eef7ee">Studio desktop</text>
            <g clipPath="url(#viewport)">
              <path fill="url(#sky)" d="M30 54h440v270H30z"/>
              <circle cx="334" cy="163" r="68" fill="#e3ffb6"/>
              <path fill="#386357" d="M0 217L91 132L121 151L151 142L225 198L285 183L380 218L500 157V345H0Z"/>
              <path fill="url(#ridge)" d="M0 297Q105 170 218 212T500 127V350H0Z"/>
              <path fill="#123730" d="M0 207Q94 194 215 265T500 256V350H0Z"/>
              <path fill="#0e2120" d="M0 271Q150 365 328 243T510 193V340H0Z"/>
              {Array.from({length:15},(_,i) =>
                <path key={i} transform={"translate(0 " + i*6 + ")"} opacity=".32" stroke="#80b697"
                  d="M0 271Q150 365 328 243T510 193"/>)}
              <g className="art-pointer" transform="translate(176 139)">
                <path fill="#bcff55" stroke="#122411" strokeWidth="2" d="M0 0L9 32L15 17L30 12Z"/>
                <rect x="18" y="20" width="79" height="28" rx="8" fill="#bcff55"/>
                <text x="57" y="39" textAnchor="middle" fontWeight="600" fontSize="14" fill="#101817">Guest</text>
              </g>
            </g>
            <g transform="translate(84 298)">
              <rect width="332" height="54" rx="14" fill="#202728" stroke="#53605c"/>
              <circle cx="22" cy="27" r="5" fill="#bcff55"/>
              <g fontSize="14" fontWeight="500" fill="#f6faf5">
                <text x="37" y="32">Sharing</text><text x="151" y="32">Pause</text>
                <text x="221" y="32" fill="#ffb0a3">Disconnect</text>
              </g>
              <path d="M134 21v12m6-12v12" stroke="white" strokeWidth="3"/>
            </g>
          </svg>
        </div>
      </section>
      <Film />
      <div className="features">
        {[
          {
            I: Scan,
            t: "Copy your ID",
            d: "Send your nine-digit ID to a trusted guest.",
          },
          {
            I: MousePointer2,
            t: "Approve control",
            d: "Check the name. Allow viewing or grant mouse and keyboard access.",
          },
          {
            I: Keyboard,
            t: "Stop instantly",
            d: "Use the floating toolbar or press Ctrl + Shift + X. On Mac use Command + Shift + X.",
          },
        ].map(({ I, t, d }) => (
          <div key={t}>
            <I />
            <h3>{t}</h3>
            <p>{d}</p>
          </div>
        ))}
      </div>
      <Preview />
      <Downloads />
    </>
  );
}

function route() {
  const hash = location.hash;
  if (!hash.startsWith("#invite/")) return {page:hash.slice(1)};
  history.replaceState(null, "", "#connect");
  // Discard legacy private fragments without using their key or ID.
  return {page:"connect"};
}
const firstRoute = route();

export default function App() {
  const [{page}, set] = useState(firstRoute),
    [menu, open] = useState(false);
  useEffect(() => {
    const fn = () => {
      set(route());
      open(false);
      window.scrollTo(0, 0);
    };
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") open(false);
    };
    addEventListener("keydown", close);
    addEventListener("hashchange", fn);
    return () => {
      removeEventListener("keydown", close);
      removeEventListener("hashchange", fn);
    };
  }, []);
  const idx = Math.max(
    0,
    links.findIndex((l) => l.toLowerCase() === page),
  );
  useEffect(() => {
    document.title = "Remoq · " + links[idx];
    if (page === "film") document.getElementById("film")?.scrollIntoView();
  }, [idx, page]);
  return (
    <>
      <header>
        <a href="#product" className="brand">
          <img alt="" width="40" height="40" src="/mark.svg" />
          Remoq
        </a>
        <nav aria-label="Main" id="site-nav" className={menu ? "open" : ""}>
          {links.map((l, i) => (
            <a
              key={l}
              aria-current={i === idx ? "page" : undefined}
              onClick={() => open(false)}
              href={"#" + l.toLowerCase()}
            >
              {l}
            </a>
          ))}
        </nav>
        <a href={repo}>
          GitHub <ArrowUpRight />
        </a>
        <button
          className="menu"
          aria-expanded={menu}
          aria-label={menu ? "Close navigation" : "Open navigation"}
          aria-controls="site-nav"
          onClick={() => open(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </header>
      <main key={idx}>
        {
          [
            <Home />,
            <Preview />,
            <Setup />,
            <Security />,
            <Downloads />,
            <React.Suspense fallback={<p role="status">Opening connection panel…</p>}><Connect /></React.Suspense>,
          ][idx]
        }
      </main>
      <footer>
        <span>◩　Remoq</span>
        <a href={repo + "/issues"}>Support ↗</a>
        <a href="#security">Privacy</a>
        <a href={repo + "/blob/main/LICENSE"}>Apache 2.0</a>
      </footer>
    </>
  );
}
