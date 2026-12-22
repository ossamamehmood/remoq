import React, { useState, useRef, useEffect } from "react";
import {
  Monitor,
  Bot,
  ArrowUpRight,
  ShieldCheck,
  Copy,
  Pause,
  Play,
  X,
} from "lucide-react";
import { Session, type Snapshot, type Role } from "./session";
import "./connect.css";
export default function Connect() {
  const [role, setRole] = useState<Role>("Human"),
    [address, setAddress] = useState(""),
    [password, setPassword] = useState(""),
    [token, setToken] = useState(""),
    [text, setText] = useState("");
  const [state, set] = useState<Snapshot>(),
    [copied, copy] = useState(""),
    session = useRef<Session | null>(null),
    video = useRef<HTMLVideoElement>(null);
  const host = session.current?.host;
  const active = state && state.status !== "closed";
  const linked = state?.status === "live" || state?.status === "paused";
  const paused = state?.status === "paused";
  function start(host: boolean) {
    const instance = new Session(
      host,
      set,
      role,
      address.trim().toLowerCase(),
      password.trim().toLowerCase(),
    );
    session.current = instance;
    setPassword("");
    setToken("");
    setText("");
    void instance.start(host ? token : "");
  }
  useEffect(() => {
    function end() {
      session.current?.end();
    }
    function key(e: KeyboardEvent) {
      if (e.ctrlKey && e.shiftKey && e.code === "KeyX") {
        e.preventDefault();
        end();
      }
    }
    window.addEventListener("keydown", key);
    window.addEventListener("pagehide", end);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pagehide", end);
      end();
    };
  }, []);
  useEffect(() => {
    if (video.current) video.current.srcObject = state?.stream ?? null;
  }, [state?.stream]);
  function detail(label: string, value: string) {
    return (
      <label>
        {label}
        <div className="pair">
          <input
            aria-label={label}
            readOnly
            value={value}
            onFocus={(e) => e.target.select()}
          />
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(value);
                copy(label);
              } catch {
                copy("manual");
              }
              setTimeout(() => copy(""), 1700);
            }}
          >
            {copied === label ? (
              "Copied"
            ) : copied === "manual" ? (
              "Select text"
            ) : (
              <Copy aria-label={"Copy " + label} />
            )}
          </button>
        </div>
      </label>
    );
  }
  return (
    <section className="connect">
      {!active ? (
        <>
          <small>Attended sessions · development build</small>
          <h2>Connect a desktop.</h2>
          {state && <p role="status">{state.message}</p>}
          <div className="panels">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                start(false);
              }}
            >
              <h3>Connect to someone</h3>
              <div className="modes">
                {(["Human", "AI Agent"] as Role[]).map((r, i) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    aria-pressed={role === r}
                  >
                    {i ? <Bot /> : <Monitor />}
                    {r}
                  </button>
                ))}
              </div>
              <label>
                Connection ID
                <input
                  required
                  autoComplete="off"
                  spellCheck={false}
                  value={address}
                  placeholder="Enter the host’s ID"
                  onChange={(e) => setAddress(e.target.value.trim())}
                  pattern="[a-fA-F0-9]{20}"
                  maxLength={20}
                />
              </label>
              <label>
                One-time password
                <input
                  type="password"
                  required
                  value={password}
                  autoComplete="off"
                  onChange={(e) => setPassword(e.target.value.trim())}
                  pattern="[a-fA-F0-9]{32}"
                  maxLength={32}
                />
              </label>
              <button className="cta">
                Connect <ArrowUpRight />
              </button>
              <p>
                {role === "Human"
                  ? "View the shared screen after approval."
                  : "For agents that can operate this browser. The host sees your role and approves the session."}
              </p>
            </form>
            <div className="hostbox">
              <ShieldCheck />
              <h3>Share this desktop</h3>
              <p>
                Give someone a single-use ID and password. Confirm who they are
                separately before you choose what to share.
              </p>
              {location.hostname === "127.0.0.1" && (
                <details>
                  <summary>Optional local input companion</summary>
                  <p>
                    Enter the private launcher token before sharing. Hide the
                    terminal. Use a single monitor and share the entire display
                    at 100% scale to request input. Each request needs desktop
                    confirmation.
                  </p>
                  <label>
                    Launcher token
                    <input
                      type="password"
                      autoComplete="off"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                    />
                  </label>
                </details>
              )}
              <button className="cta" onClick={() => start(true)}>
                Create invitation
              </button>
              <p>
                Browser sharing is view only. Input requires a separately
                started local companion and individual approvals. Close private
                windows first. Screens are unmasked.
              </p>
            </div>
          </div>
          <p>
            Pairing uses PeerJS signaling and Google STUN. Network addresses are
            visible to these services and potentially the other participant. No
            relay fallback.
          </p>
        </>
      ) : (
        <>
          <div className="bar">
            <b>
              {host ? "Sharing" : "Guest"} / {state.role}
            </b>
            <span role="status">{state.message}</span>
            {host && linked && (
              <button onClick={() => session.current?.pause()}>
                {paused ? <Play /> : <Pause />}
                {paused ? "Resume" : "Pause"}
              </button>
            )}
            <button className="stop" onClick={() => session.current?.end()}>
              <X />
              {host && state.status === "request" ? "Decline" : "Disconnect"}
            </button>
          </div>
          {linked && (
            <p>
              Ctrl + Shift + X disconnects while this page has focus. Sessions
              last up to ten minutes.
            </p>
          )}
          {host && state.status === "waiting" && (
            <div className="hostbox">
              <h3>Private invitation</h3>
              {detail("Your ID", state.id)}
              {detail("One-time password", state.secret)}
            </div>
          )}
          {host && state.status === "request" && (
            <div className="hostbox">
              <h3>{state.role} requests access</h3>
              <p>
                Share one window where possible. Everything visible in the
                selected surface can be recorded by the guest.
              </p>
              <button className="cta" onClick={() => session.current?.accept()}>
                Approve and choose screen
              </button>
            </div>
          )}
          {host &&
            state.status === "live" &&
            !state.control &&
            session.current?.canEnable() && (
              <button className="cta" onClick={() => session.current?.enable()}>
                Enable reviewed input
              </button>
            )}
          {host && state.request && (
            <div className="hostbox" role="alert">
              <h3>Review input</h3>
              <p>
                After you click Review, switch to the intended window within
                three seconds. Confirm again on the desktop.
              </p>
              <pre>
                {state.request.kind === "type"
                  ? JSON.stringify(state.request.text)
                  : "Click at " + state.request.x + ", " + state.request.y}
              </pre>
              <div className="actions">
                <button onClick={() => session.current?.decide(false)}>
                  Deny
                </button>
                <button onClick={() => session.current?.decide(true)}>
                  Review on desktop
                </button>
              </div>
            </div>
          )}
          {state.stream && (
            <video
              aria-label="Shared desktop"
              ref={video}
              muted
              playsInline
              autoPlay
              style={{ visibility: paused ? "hidden" : "visible" }}
              onClick={(e) => {
                if (!state.control || host || paused) return;
                const v = e.currentTarget,
                  r = v.getBoundingClientRect();
                // WebRTC can downscale the video independently of the host display.
                const u = (e.clientX - r.left) / r.width,
                  vRatio = (e.clientY - r.top) / r.height;
                if (window.confirm("Request a click here on the host screen?"))
                  session.current?.ask({ kind: "point", u, v: vRatio });
              }}
            />
          )}

          {!host && state.control && !paused && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                session.current?.ask({ kind: "type", text });
                setText("");
              }}
            >
              <label>
                Click the video to request a left click, or propose a line of
                text
                <input
                  value={text}
                  pattern="[ -~]{1,256}"
                  title="Use printable ASCII characters only"
                  onChange={(e) => setText(e.target.value)}
                  required
                  maxLength={256}
                />
              </label>
              <button>Request typing</button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
