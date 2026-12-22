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
        Use the desktop app to grant control. Guests can join from a browser.
        Upgrading from 1.4? Install this version manually.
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
        <a href={release + "Remoq-macOS-x64.tar.gz"}>macOS Intel ↗</a>
        <a href={release + "Remoq-Windows-x64.zip"}>Portable Windows ↗</a>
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
        Choose Start invitation. Send the ID and password privately. The guest
        opens <a href="#connect">Connect</a>, enters a name and chooses Human or
        AI Agent. Verify who is joining before accepting. For live control,
        check Allow mouse and keyboard control and confirm the system prompt.
      </p>
      <h3>03　Give instructions</h3>
      <p>
        Voice / text pauses sharing. Send a note to the viewer or use{" "}
        <a href={repo + "/tree/main/apps/voice"}>Remoq Voice</a> on your chosen
        chat tab. Review the draft before sending. A cloud agent needs its own
        browser that can interact with WebRTC video. Provider support varies.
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
          "A guest needs a valid invitation and host approval. Names are self-reported. Verify identity separately. Live control lets guests act as you without approval for each action.",
        ],
        [
          "What can an agent see?",
          "Live control shares your entire display, including notifications. Close sensitive windows first. The separate local MCP tools ask before each screenshot.",
        ],
        [
          "How do I stop?",
          "Pause or disconnect on the host toolbar. Remote sessions end after eight hours or connection loss. Local MCP sessions expire after ten minutes.",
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
        <small>Attended desktop tools</small>
        <h1>
          Remote control.
          <br />
          <em>Your call.</em>
        </h1>
        <p>
          Invite a person or a browser agent to your desktop. Choose what they
          can do and pause whenever you need to.
        </p>
        <div className="actions">
          <a className="cta" href="#downloads">
            Get Remoq <ArrowDownToLine />
          </a>
          <a href="#connect">
            Connect by ID <ArrowUpRight />
          </a>
        </div>
      </section>
      <Film />
      <div className="features">
        {[
          {
            I: Scan,
            t: "Share an invitation",
            d: "Send your nine-digit ID and one-time password to a trusted guest.",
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
        {
          [
            <Home />,
            <Preview />,
            <Setup />,
            <Security />,
            <Downloads />,
            <Connect />,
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
