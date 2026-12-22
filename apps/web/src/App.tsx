import Connect from "./Connect";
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
const repo = "https://github.com/ossamamehmood/remoq",
  release = repo + "/releases/latest/download/";
const systems = [
  {
    icon: Monitor,
    name: "Windows",
    arch: "x64",
    file: "Remoq-Setup-x64.exe",
    setup:
      "Run setup as a standard user. Open Remoq from Start, then choose Start invitation or connect with the host’s ID.",
    note: "Includes the agent CLI. Windows may warn about an unsigned publisher.",
  },
  {
    icon: Command,
    name: "macOS",
    arch: "Apple silicon + Intel",
    file: "Remoq-macOS-universal.tar.gz",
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
      "Extract the archive and run ./desktop inside the folder. Install xdg-utils, zenity, xdotool and imagemagick with your package manager.",
    note: "Requires an X11 desktop. Wayland sessions are unsupported.",
  },
];
const links = ["Product", "Interface", "Setup", "Security", "Downloads", "Connect"];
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
        <iframe title="Interactive Remoq setup preview" src="/console.html" />
      </div>
    </section>
  );
}
function Downloads() {
  return (
    <section>
      <small>Desktop downloads</small>
      <h2>Choose your platform.</h2>
      <p>
        Each package includes the local agent command. Check your system
        requirements before installing.
      </p>
      {systems.map(({ name, arch, file, note, icon: Icon }) => (
        <article key={name}>
          <Icon />
          <div>
            <h3>
              {name} <small>{arch}</small>
            </h3>
            <p>{note}</p>
          </div>
          <a className="cta" href={release + file}>
            <ArrowDownToLine /> Download {name}
          </a>
        </article>
      ))}
      <div className="actions">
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
            "/absolute/path/to/remoq",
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
      <h3>02　Configure your MCP client</h3>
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
      <h3>03　Test the connection</h3>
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
          "A local MCP client launches the server. The desktop app opens no remote listener. Connect by ID starts view-only. The optional local companion requires individual approval for every click and text request. A hosted chat cannot connect directly. Your client may forward the results to its provider.",
        ],
        [
          "What can an agent see?",
          "One unmasked screenshot per approval. Linux capture may include every monitor. Close private windows first.",
        ],
        [
          "How do I stop?",
          "Choose Deny, ask the client to disconnect, or stop its server process. Closing the control center alone leaves the client running. Sessions expire after ten minutes.",
        ],
        [
          "Can I trust a download?",
          "Compare the file with the release checksums. The Windows build lacks publisher signing and the Mac app lacks notarization. GitHub controls both the downloads and checksums.",
        ],
        [
          "What about updates?",
          "The installed Windows launcher checks stable releases only. Preview builds and portable copies require manual upgrades.",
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
        <small>Attended desktop tools</small>
        <h1>
          Local agents.
          <br />
          <em>Human permission.</em>
        </h1>
        <p>
          Connect a local AI client to your desktop. Review each screenshot,
          click and line of text before it happens.
        </p>
        <div className="actions">
          <a className="cta" href="#downloads">
            Get Remoq <ArrowDownToLine />
          </a>
          <a href="#interface">
            Explore the app <ArrowUpRight />
          </a>
        </div>
      </section>
      <Film />
      <div className="features">
        {[
          {
            I: Scan,
            t: "See the screen",
            d: "Approve a single unmasked image. Close sensitive windows first.",
          },
          {
            I: MousePointer2,
            t: "Check the click",
            d: "Review the coordinates before allowing one left click.",
          },
          {
            I: Keyboard,
            t: "Read every word",
            d: "Inspect the exact line of text before it reaches your app.",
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
export default function App() {
  const [page, set] = useState(location.hash.slice(1)),
    [menu, open] = useState(false);
  useEffect(() => {
    const fn = () => {
      set(location.hash.slice(1));
      open(false);
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", fn);
    return () => removeEventListener("hashchange", fn);
  }, []);
  const idx = Math.max(
    0,
    links.findIndex((l) => l.toLowerCase() === page),
  );
  useEffect(() => {
    document.title = "Remoq · " + links[idx];
  }, [idx]);
  return (
    <>
      <header>
        <a href="#product" className="brand">
          <img alt="" width="40" src="/mark.svg" />
          Remoq
        </a>
        <nav className={menu ? "open" : ""}>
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
          aria-label="Navigation"
          onClick={() => open(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </header>
      <main key={idx}>
        {[<Home />, <Preview />, <Setup />, <Security />, <Downloads />,<Connect />][idx]}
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
