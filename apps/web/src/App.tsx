import React from "react";
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  Copy,
  Github,
  Monitor,
  MousePointer2,
  Terminal,
  Timer,
  ShieldCheck,
} from "lucide-react";
const repo = "https://github.com/ossamamehmood/remoq";
const config = JSON.stringify(
  {
    mcpServers: {
      remoq: { command: "C:\\Tools\\remoq.exe", args: ["agent", "mcp"] },
    },
  },
  null,
  2,
);
function Artwork() {
  return (
    <svg className="art" viewBox="0 0 570 490" aria-hidden="true">
      <defs>
        <pattern id="dots" width="17" height="17" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.3" fill="#192929" opacity=".22" />
        </pattern>
        <pattern id="lines" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 2H6" stroke="#fff" opacity=".09" />
        </pattern>
      </defs>
      <rect x="20" y="30" width="515" height="420" fill="url(#dots)" />
      <g stroke="#192929" strokeWidth="3.5" strokeLinejoin="round">
        <ellipse cx="293" cy="425" rx="211" ry="23" fill="#192929" />
        <g transform="rotate(-6 265 250)">
          <path
            fill="#aec3bd"
            d="M135 330h254l15 74q0 13-16 13H130q-13 0-12-12Z"
          />
          <rect x="89" y="78" width="370" height="300" rx="44" fill="#b3c2ba" />
          <rect x="68" y="78" width="360" height="300" rx="43" fill="#fffef4" />
          <rect
            x="91"
            y="102"
            width="314"
            height="214"
            rx="30"
            fill="#8a9e99"
          />
          <rect
            x="100"
            y="111"
            width="305"
            height="205"
            rx="27"
            fill="#213b38"
          />
          <rect
            x="100"
            y="111"
            width="305"
            height="205"
            rx="27"
            fill="url(#lines)"
          />
          <path
            d="M123 162q0-27 26-27h40"
            stroke="#59726b"
            strokeWidth="7"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M204 187v25m78-25v25m-68 26q30 33 61 0"
            stroke="#bbf69b"
            strokeWidth="14"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="117" cy="346" r="8" fill="#b8f697" />
          <path d="M290 346h91" strokeWidth="9" strokeLinecap="round" />
        </g>
        <g transform="rotate(8 419 140)">
          <rect
            x="340"
            y="52"
            width="184"
            height="107"
            rx="20"
            fill="#192929"
          />
          <rect
            x="334"
            y="45"
            width="184"
            height="107"
            rx="20"
            fill="#c3b6ff"
          />
          <text
            x="356"
            y="80"
            fontFamily="Arial"
            fontWeight="700"
            fontSize="18"
            stroke="none"
            fill="#192929"
          >
            Allow click?
          </text>
          <rect x="355" y="96" width="65" height="36" rx="12" fill="#fffef4" />
          <path d="m381 108 13 13m0-13-13 13" strokeLinecap="round" />
          <rect x="431" y="96" width="65" height="36" rx="12" fill="#b8f697" />
          <path d="m453 113 8 8 14-15" fill="none" strokeLinecap="round" />
        </g>
        <path
          d="m382 237 132 67-58 14 31 58-36 19-31-59-39 39Z"
          fill="#192929"
        />
        <path
          d="m376 227 132 67-58 14 31 58-36 19-31-59-39 39Z"
          fill="#c2fa9d"
        />
        <path d="M358 237l-21-3m26-15-15-18m32 9 2-19" strokeLinecap="round" />
        <path
          d="M69 25q4 41 38 43-34 6-38 43-6-37-39-43 33-2 39-43ZM511 365q3 29 26 33-23 3-26 32-5-29-28-32 23-4 28-33Z"
          fill="#ffd375"
        />
      </g>
    </svg>
  );
}
export default function App() {
  const [copy, setCopy] = React.useState("Copy");
  const [available, set] = React.useState(false);
  React.useEffect(() => {
    Promise.all(
      ["Remoq-Setup-x64.exe", "remoq.exe"].map(async (f) => {
        const r = await fetch("/" + f, { method: "HEAD" });
        return r.ok && !r.headers.get("content-type")?.includes("text/html");
      }),
    )
      .then((results) => set(results.every(Boolean)))
      .catch(() => set(false));
  }, []);
  return (
    <>
      <header>
        <a className="brand" href="/">
          <img src="/mark.svg" width="38" alt="" />
          Remoq
        </a>
        <nav>
          <a href="#setup">Setup</a>
          <a href="#privacy">Privacy</a>
          <a href={repo}>
            <Github size={18} /> GitHub <ArrowUpRight size={15} />
          </a>
        </nav>
      </header>
      <main>
        <section className="hero">
          <div>
            <span className="tag">
              <i /> WINDOWS X64 · 1.1.0 PREVIEW
            </span>
            <h1>
              Your desktop.
              <br />
              <em>Your call.</em>
            </h1>
            <p>
              Give your local AI agent a way to see, click and type on Windows.
              You approve each action before it happens.
            </p>
            <div className="actions">
              {available ? (
                <>
                  <a className="primary" download href="/Remoq-Setup-x64.exe">
                    <ArrowDownToLine /> Windows setup
                  </a>
                  <a download href="/remoq.exe">
                    <Terminal /> Agent CLI
                  </a>
                </>
              ) : (
                <a href={repo + "/releases"}>
                  Check GitHub releases <ArrowUpRight />
                </a>
              )}
            </div>
            <small>
              Unsigned test build · Tested in Wine only{" "}
              {available && <a href="/SHA256SUMS.txt">Checksums ↗</a>}
            </small>
          </div>
          <Artwork />
        </section>
        <div className="strip">
          {[
            [Monitor, "Local connection", "MCP over standard input and output"],
            [
              MousePointer2,
              "One action at a time",
              "Review the request and choose Yes or No",
            ],
            [Timer, "10-minute sessions", "Reconnect to continue after expiry"],
          ].map(([Icon, title, desc]: any) => (
            <div key={title}>
              <Icon size={28} />
              <div>
                <b>{title}</b>
                <small>{desc}</small>
              </div>
            </div>
          ))}
        </div>
        <section id="setup">
          <div>
            <span className="tag">GET STARTED</span>
            <h2>Connect an agent</h2>
            <p>
              Run Windows setup and copy the configuration shown in Remoq. Merge
              it into your local MCP client settings and restart the client.
            </p>
            <p>
              For a portable setup, save the agent CLI at{" "}
              <code>C:\Tools\remoq.exe</code> and use this example. Adjust the
              path if needed.
            </p>
            <p>
              Ask your agent to call <code>remoq_connect</code>. Local stdio
              support is required. Hosted chat services cannot connect directly.
            </p>
          </div>
          <div className="code">
            <div>
              mcp.json
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(config);
                    setCopy("Copied");
                  } catch {
                    setCopy("Select text to copy");
                  }
                  setTimeout(() => setCopy("Copy"), 3000);
                }}
              >
                {copy === "Copied" ? <Check /> : <Copy />}
                {copy}
              </button>
            </div>
            <pre>{config}</pre>
          </div>
        </section>
        <section id="privacy">
          <ShieldCheck size={36} />
          <div>
            <h2>Before you share</h2>
            <p>
              Screenshots show the entire primary display without masking. Close
              private windows first. Decline unexpected requests. To stop,
              disconnect the MCP server in your client. Closing the setup window
              leaves the client running.
            </p>
          </div>
        </section>
      </main>
      <footer>
        Remoq · Windows preview{" "}
        <a href={repo + "/issues"}>Report an issue ↗</a>
      </footer>
    </>
  );
}
