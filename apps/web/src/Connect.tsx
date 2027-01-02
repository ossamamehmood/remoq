import TouchControls from "./TouchControls";
import {contacts,save,type Device} from "./devices";
import DirectorySetup from "./DirectorySetup";
import {publicPairing,listenPublic,resetPublicId,availability,register,service,attended,roomReady,allowRelay,selfHosted} from "./registry";
import React, { useState, useRef, useEffect } from "react";
import {
  Monitor, Phone, PhoneOff, MessageSquare, Camera, RotateCw, Trash2,
  Bot,
  ArrowUpRight,
  ShieldCheck,
  Copy,
  Pause,
  Play,
  X,
} from "lucide-react";
import { invitation, Session, type Snapshot, type Role } from "./session";
import "./connect.css";
import { attachViewer } from "./live";
function LocalAgent() {
  const [path, setPath] = useState<string>();
  const [codex, setCodex] = useState(true);
  const [feedback, setFeedback] = useState("");
  const getPath = window.remoq?.localAgentPath;
  if (!getPath) return null;
  const config = codex
    ? `[mcp_servers.remoq]\ncommand = ${JSON.stringify(path)}\nargs = ["agent", "mcp"]`
    : JSON.stringify({mcpServers:{remoq:{command:path,args:["agent","mcp"]}}}, null, 2);
  return <details className="local-agent" onToggle={e=>{
    if (e.currentTarget.open) getPath().then(setPath).catch(()=>setPath(""));
  }}>
    <summary>Connect a local AI agent</summary>
    <p>Use an MCP client on this computer without streaming video. Cloud browser chats cannot use this local connection.</p>
    {path === undefined ? <p>Checking connector…</p> : !path ?
      <p role="status">Connector unavailable. Check that the complete desktop package is installed.</p> :
      <>
        <label>Local client
          <select value={codex?"codex":"json"} onChange={e=>{setCodex(e.target.value==="codex");setFeedback("")}}>
            <option value="codex">Codex · TOML</option>
            <option value="json">Claude Desktop · MCP JSON</option>
          </select>
        </label>
        <p>Merge into <code>{codex?"~/.codex/config.toml":"claude_desktop_config.json"}</code> without replacing other servers. Restart the client and ask it to run <code>remoq_connect</code>.</p>
        <textarea readOnly aria-label="Local agent configuration" rows={5} value={config} onFocus={e=>e.target.select()}/>
        <button type="button" onClick={async()=>{
          try {await navigator.clipboard.writeText(config);setFeedback("Copied")}
          catch {setFeedback("Select the configuration and copy it manually.")}
        }}>Copy configuration</button>
        <span role="status">{feedback}</span>
        <p>Approve each screenshot, click or text entry. The client may send screenshots to its AI provider. Stop the MCP server in your client to disconnect.</p>
      </>}
  </details>;
}

type Launch = {
  name?: string;
  host: boolean;
  role: Role;
  id: string;
  secret: string;
};
const buildLabel = "Remoq v" + import.meta.env.REMOQ_VERSION +
  (import.meta.env.REMOQ_REVISION ? " · " + import.meta.env.REMOQ_REVISION : "");
function Diagnostics({session}: {session: Session}) {
  const [report, show] = useState("");
  const [label, setLabel] = useState("Copy diagnostics");
  const refresh = () => {
    const value = buildLabel + "\n" + session.trace.report();
    show(value);
    setLabel("Copy diagnostics");
    return value;
  };
  return (
    <details className="relay" onToggle={event => { if (event.currentTarget.open) refresh(); }}>
      <summary>Connection diagnostics</summary>
      <p>Local network events only. IP addresses, names, invitation details and relay credentials are excluded.</p>
      <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{report}</pre>
      <div className="actions">
        <button type="button" onClick={refresh}>Refresh</button>
        <button type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(refresh());
            setLabel("Copied");
          } catch { setLabel("Select and copy the text above"); }
        }}>{label}</button>
      </div>
    </details>
  );
}

export default function Connect({ launch }: { launch?: Launch }) {
  const [role, setRole] = useState<Role>("Human"),
    [address, setAddress] = useState(""),
    [password, setPassword] = useState(""),
    [token, setToken] = useState(""),
    [text, setText] = useState("");
  const [state, set] = useState<Snapshot>(),
    [copied, copy] = useState(""),
    session = useRef<Session | null>(null),
    video = useRef<HTMLVideoElement>(null);
  const relay = useRef<HTMLDetailsElement>(null);
  const [settings, showSettings] = useState(false);
  const [forceRelay, useRelay] = useState(false);
  const [upgrade, showUpgrade] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [checking, setChecking] = useState(false);
  const prompted = useRef(false);
  const busy = useRef(false);
  const activeSession = useRef(false);
  const hasUpdate = !!upgrade && upgrade !== "offline";
  async function install() {
    if (!window.remoq || busy.current || activeSession.current) return;
    busy.current = true;
    setUpdating(true);
    try {
      await window.remoq.installUpdate();
    } catch {
      showUpgrade("offline");
    } finally {
      busy.current = false;
      setUpdating(false);
    }
  }
  async function check() {
    if (!window.remoq || busy.current || activeSession.current) return;
    busy.current = true;
    setChecking(true);
    let result = "offline";
    try {
      result = await window.remoq.checkUpdate();
    } catch {
      // Keep the manual retry button available.
    } finally {
      busy.current = false;
      setChecking(false);
    }
    if (activeSession.current) return;
    showUpgrade(result);
    if (result && result !== "offline" && !prompted.current) {
      prompted.current = true;
      await install();
    }
  }
  useEffect(() => {
    if (state && state.status !== "closed") return;
    activeSession.current = false;
    if(!window.remoq)return;
    void check();
    const timer = setInterval(check, 6 * 60 * 60 * 1000);
    return () => clearInterval(timer);
  }, [state?.status]);
  const managed=!launch && !import.meta.env.VITE_SIGNAL_HOST;
  const auto=managed && publicPairing;
  const incoming=useRef<()=>boolean>(()=>false);
  const [offline,setOffline]=useState("Getting your ID…");
  const directOnly = managed && !allowRelay;
  const [mine, rotate] = useState(()=>managed?{id:"",secret:""}:invitation());
  const [visible,publish]=useState(false);
  const [available,online]=useState(new Map<string,string>());
  const [devices,list]=useState<Device[]>([]);
  useEffect(()=>{
    if(!managed||(!service&&!auto))return;
    const refresh=()=>{try{list(contacts())}catch{setNotice("Local device history is unavailable.")}};
    refresh();
    window.addEventListener("remoq-devices",refresh);
    window.addEventListener("storage",refresh);
    return ()=>{window.removeEventListener("remoq-devices",refresh);window.removeEventListener("storage",refresh)};
  },[]);
  const [custom,edit]=useState("");
  const [renaming,setRenaming]=useState(false);
  async function changeId(next:string){
    if(renaming||!mine.id||active)return;
    setRenaming(true);
    try{
      const id=await register(next);
      rotate({id,secret:""});edit("");
      setNotice("Device ID updated. Your old ID has been released.");
    }catch{setNotice("ID unavailable. Try another ID or wait a minute.")}
    finally{setRenaming(false)}
  }
  useEffect(()=>{
    if(!managed)return;
    if(auto)return listenPublic((id,error)=>{rotate({id,secret:""});setOffline(error)},()=>incoming.current());
    if(!service){setNotice("This build needs an independent connection service.");return;}
    let alive=true;
    register().then(id=>{if(alive)rotate({id,secret:""})}).catch(()=>{if(alive)setNotice("Device registration failed. Check your network and site storage, then reload.")});
    return ()=>{alive=false};
  },[]);
  const displayNameField = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(() => {
    if (window.remoq?.name) return window.remoq.name;
    try { return managed ? sessionStorage.getItem("remoq.displayName") ?? (auto?"Browser guest":"") : ""; }
    catch { return ""; }
  });
  const [grant, permission] = useState(false);
  const [draft, compose] = useState("");

  const [writing, write] = useState(false);
  const [listening, listen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const native = !!window.remoq;
  const canShare = native || typeof navigator.mediaDevices?.getDisplayMedia === "function";
  const touch = navigator.maxTouchPoints > 0;
  const [expanded, expand] = useState(false);
  const [full, setFull] = useState(false);
  const [zoom, setZoom]=useState<"fit"|"actual"|"double">("fit");
  const [received,setReceived]=useState({width:0,height:0});
  const openedViewer=useRef(false);
  const [portrait, setPortrait] = useState(false);
  const [offset, movePanel] = useState(0);
  const dragOrigin = useRef(0);
  const positionPanel = (x: number) => {
    const width = video.current?.parentElement?.clientWidth ?? 0;
    const limit = Math.max(0, (width - (video.current?.clientWidth ?? width)) / 2 - 8);
    movePanel(Math.max(-limit, Math.min(limit, x)));
  };
  useEffect(() => {
    const reset = () => movePanel(0);
    reset();
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, [portrait, expanded, full, state?.stream]);
  const [mirror, selectMirror] = useState(false);
  const [desktop, allowDesktop] = useState(false);
  const [notice, setNotice] = useState("");
  const viewer = useRef<HTMLElement>(null);
  useEffect(() => {
    const changed = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  const host = session.current?.host;
  const active = state && state.status !== "closed";
  const linked = state?.status === "live" || state?.status === "paused";
  const [checkingDevices, checkDevices] = useState(false);
  const [checkedDevices, setChecked] = useState(false);
  const presenceRequest = useRef(0);
  useEffect(() => {
    presenceRequest.current++;
    online(new Map());
    setChecked(false);
    checkDevices(false);
  }, [active, mine.id]);
  async function refreshDevices() {
    if (checkingDevices || active || !mine.id) return;
    const request = ++presenceRequest.current;
    checkDevices(true);
    try {
      const result = await availability();
      if (request !== presenceRequest.current) return;
      online(result);
      setChecked(true);
    } catch {
      if (request === presenceRequest.current) {
        setChecked(false);
        setNotice("Availability unavailable. You can still request access.");
      }
    } finally {
      if (request === presenceRequest.current) checkDevices(false);
    }
  }
  const paused = state?.status === "paused";
  const [elapsed, setElapsed] = useState(0);
  const started = state?.started;
  useEffect(() => {
    if (!started) return;
    const tick = () => setElapsed(Math.max(0,Math.floor((Date.now()-started)/1000)));
    tick();
    const id = setInterval(tick,1000);
    return () => clearInterval(id);
  }, [started]);
  const [statsOpen, showStats] = useState(false);
  const [metrics, display] = useState<string[]>([]);
  const history=useRef<string[]>([]);
  const [remaining,countdown]=useState(0);
  useEffect(()=>{
    if(!state?.sent || linked || !session.current)return;
    const current=session.current;
    const tick=()=>countdown(current.secondsLeft());
    tick();
    const interval=setInterval(tick,1000);
    return ()=>clearInterval(interval);
  },[state?.sent,linked]);
  const [snapshot,showSnapshot]=useState<string>();
  const [exportNotice,reportExport]=useState("");
  const exportStats=()=>{
    const data=history.current.join("\n");
    showSnapshot(data);
    reportExport(data?"Download requested. If blocked, copy the report here.":"No samples yet. Try again after the next update.");
    if(!data)return;
    const url=URL.createObjectURL(new Blob([data],{type:"application/x-ndjson"}));
    const a=document.createElement("a");
    a.href=url;a.download="remoq-stats.ndjson";
    document.body.appendChild(a);
    try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  };
  const reportPanel=snapshot!==undefined && <div className="stats-export">
    <span role="status">{exportNotice}</span>
    {snapshot && <>
      <textarea aria-label="Session stats report" readOnly rows={3} value={snapshot} onFocus={e=>e.currentTarget.select()}/>
      <button onClick={async()=>{
        try{await navigator.clipboard.writeText(snapshot);reportExport("Report copied.")}
        catch{reportExport("Select the report and copy it manually.")}
      }}>Copy report</button>
    </>}
    <button onClick={()=>showSnapshot(undefined)}>Close report</button>
  </div>;
  useEffect(() => {
    const current = session.current;
    if (!linked || !current) return;
    let done = false;
    let timer: number;
    let last=performance.now(),previous=0,prevDrops=0,epoch=current.generation();
    async function sample(){
      if(done || !current)return;
      try{
        const now=performance.now();
        const values=paused?["Paused"]:await current.measurements();
        if(done)return;
        const quality=video.current?.getVideoPlaybackQuality?.();
        if(quality){
          const shown=quality.totalVideoFrames-quality.droppedVideoFrames;
          if(epoch===current.generation() && now-last>500 && shown>=previous && quality.droppedVideoFrames>=prevDrops)
            values.push(((shown-previous)*1000/(now-last)).toFixed(1)+" fps presented",
              (quality.droppedVideoFrames-prevDrops)+" browser frame drops");
          epoch=current.generation();previous=shown;prevDrops=quality.droppedVideoFrames;
        }
        last=now;
        if(current===session.current){
          history.current.push(JSON.stringify({at:new Date().toISOString(),build:buildLabel,hostBuild:host?buildLabel:current.remoteBuild(),transport:current.generation(),values}));
          if(history.current.length>24000)history.current.splice(0,1000);
          display(values);
        }
      }catch{if(!done)display([])}
      if(!done)timer=window.setTimeout(sample,2000);
    }
    void sample();
    return ()=>{done=true;clearTimeout(timer)};
  },[linked,paused]);
  incoming.current=()=>{
    if(activeSession.current||active||!mine.id||updating||settings)return false;
    start(true);
    return true;
  };
  function start(host: boolean, initial?: Launch, target=address) {
    if (updating || renaming) return;
    if(auto&&!host&&target===mine.id){setNotice("Enter the other device’s ID.");return;}
    let server: RTCIceServer | undefined;
    if (relay.current?.open) {
      const [url, user, key] = relay.current.querySelectorAll("input");
      if (!/^turns:[a-z0-9.-]+:[0-9]{1,5}(?:[?]transport=tcp)?$/i.test(url.value.trim()) ||
          !user.value.trim() || !key.value) {
        setNotice("Enter your trusted TURN server, username and credential or close the relay settings to connect directly.");
        url.focus();
        return;
      }
      server = { urls: url.value.trim(), username: user.value.trim(), credential: key.value };
    }
    if (managed && !host && !window.remoq) {
      try { sessionStorage.setItem("remoq.displayName", name.trim()); }
      catch { /* Tab storage is optional. */ }
    }
    activeSession.current = true;
    const identity = initial ?? (host ? mine : undefined);
    allowDesktop(false);
    selectMirror(false);
    permission(false);
    showStats(false);
    display([]);

    write(false);
    compose("");
    setNotice("");
    if (host && !initial && !managed) rotate(invitation());
    const instance = new Session(
      host,
      set,
      initial?.role ?? role,
      identity?.id ?? target.trim().toLowerCase(),
      identity?.secret ?? password.trim().toLowerCase(),
      !!identity,
      initial?.name ?? name,
      server,
      !host && forceRelay,
      host && visible,
    );
    publish(false);
    history.current=[];showSnapshot(undefined);
    display([]);
    session.current = instance;
    setPassword("");
    setToken("");
    setText("");
    void instance.start(host ? token : "");
  }
  useEffect(() => {
    if (launch) start(launch.host, launch);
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
    if(!active) {
      openedViewer.current=false;
      expand(false); setZoom("fit"); setPortrait(false);
      setReceived({width:0,height:0});
    }
    if (video.current) video.current.srcObject = state?.stream ?? null;
    if (
      !state?.stream &&
      document.fullscreenElement === viewer.current &&
      document.fullscreenElement
    )
      void document.exitFullscreen().catch(() => {});
  }, [state?.stream,active]);
  useEffect(()=>{
    if(linked && !host && state?.stream && !openedViewer.current){
      openedViewer.current=true;
      expand(true);
    }
  },[linked,host,state?.stream]);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [state?.status]);
  useEffect(() => {
    if (
      !host &&
      !paused &&
      state?.liveInput &&
      state.stream &&
      video.current &&
      session.current
    )
      return attachViewer(video.current, session.current, state.role === "AI Agent");
  }, [host, paused, state?.stream, state?.liveInput]);
  useEffect(
    () =>
      window.remoq?.action((cmd) => {
        if(cmd==="local" || cmd==="idle")session.current?.localMouse(cmd==="local");
        if(cmd==="call")session.current?.call();
        if (cmd === "disconnect") session.current?.end();
        // Toolbar commands express the intended state, even if React has
        // not committed the preceding pause or recovery render yet.
        if(cmd==="pause")session.current?.pause(true);
        if(cmd==="resume")session.current?.pause(false);
        if (cmd === "message"){write(true)}
        if (cmd === "resume") {

          write(false);
          setNotice("");
        }
      }),
    [],
  );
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
  const updateControls = native && (
    <div className="updates">
      <span role="status">
        {updating ? "Preparing update… Keep Remoq open." :
          checking ? "Checking for updates…" :
          hasUpdate ? "Remoq " + upgrade + " available" :
          upgrade === "offline" ? "Could not check for updates" :
          upgrade === "" ? "Up to date" : "Desktop updates"}
      </span>
      <button type="button" className={hasUpdate ? "cta" : ""}
        disabled={checking || updating}
        onClick={hasUpdate ? install : check}>
        {updating ? "Updating…" : hasUpdate ? "Update and restart" : "Check for updates"}
      </button>
    </div>
  );
  if (selfHosted && !active && settings) return (
    <section className="connect">{updateControls}<DirectorySetup /></section>
  );
  if (launch && !active)
    return (
      <section className="connect">
        <h2>{state ? "Session ended" : "Connecting…"}</h2>
        {state && (
          <p role="status">
            {state.message} Return to the Remoq app for a new connection.
          </p>
        )}
      </section>
    );
  return (
    <section ref={viewer} className={expanded ? "connect expanded" : "connect"}>
      {!active ? (
        <>
          <small>
            {buildLabel} · {native ? "Desktop" : "Browser"}
          </small>
          {updateControls}
          {selfHosted && service && <button type="button" disabled={updating || renaming} onClick={()=>showSettings(true)}>Change directory · {new URL(service).host}</button>}
          <h2>Connect by ID.</h2>
          {!managed && <p>Legacy pairing · use only with a matching older client.</p>}
          {(notice || state) && <p role="status">{notice || state?.message}</p>}
          {state?.status === "closed" && history.current.length>0 && <button onClick={exportStats}>Export stats</button>}
          {state?.status === "closed" && reportPanel}
          {state?.status === "closed" && session.current && <Diagnostics session={session.current} />}
          <div className="session-hint">
            <ShieldCheck aria-hidden="true" />
            <span>{native
              ? "You decide who gets control. Verify the guest before you accept."
              : "Join here to control an approved desktop. To give control, host from the desktop app."}</span>
            {!native && document.documentElement.dataset.panel !== "local" && location.protocol === "https:" &&
              <a href="#downloads">Get the app <ArrowUpRight /></a>}
          </div>
          <label className="display-name">
            Your display name
            <input
              maxLength={32}
              value={name}
              autoComplete="off"
              ref={displayNameField}
              placeholder="Name shown to the other participant"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {attended ? <p className="route-note"><strong>Direct first</strong> · {native ? (roomReady() ? "Ready for agent requests." : "Connecting to the agent service…") : "If WebRTC is unavailable, use the same ID with a desktop host running 1.17 or newer."} Keep both clients open for automatic recovery. Encrypted rooms use Vercel traffic and need WebSockets. Disconnect to revoke access.</p> : auto && !directOnly ? <p className="route-note"><strong>Direct first</strong> · Encrypted fallback configured. Remoq tries the relay if a direct connection fails. You approve every session.</p> : directOnly ? <p className="route-note"><strong>Direct only</strong> · Both sides need WebRTC. The HTTPS relay is unavailable. A browser with no ICE candidates cannot connect on this route.</p> : <details ref={relay} className="relay">
            <summary>Network settings · optional TURN relay</summary>
            <p>For restricted networks, use temporary credentials from your own trusted relay provider. The relay sees network metadata. Close this section to connect directly.</p>
            <button type="button" onClick={() => {
              const fields = relay.current?.querySelectorAll("input");
              if (!fields) return;
              fields[0].value = "turns:turn.cloudflare.com:443?transport=tcp";
              fields[1].value = fields[2].value = "";
              fields[1].focus();
            }}>Use Cloudflare TURN address</button>
            <p>Requires temporary TURN credentials from your provider. Never use an API token. Configure both devices when both networks restrict WebRTC.</p>
            <label>TURN over TLS<input autoComplete="off" spellCheck={false} placeholder="turns:relay.example.org:443?transport=tcp" /></label>
            <label>Relay username<input autoComplete="off" spellCheck={false} /></label>
            <label>Temporary relay credential<input type="password" autoComplete="off" /></label>
          </details>}
          <div className="panels">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) {
                  setNotice("Enter your display name to join.");
                  return;
                }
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
                  placeholder="123 456 789"
                  onChange={(e) =>
                    setAddress(e.target.value.replace(/[\s-]/g, ""))
                  }
                  inputMode="numeric"
                  pattern={managed?"[0-9]{9}":"([0-9]{9}|[a-fA-F0-9]{20})"}
                  maxLength={20}
                />
              </label>
              {!managed && <label>
                One-time password
                <input
                  type="password"
                  placeholder="Enter the host’s password"
                  required
                  value={password}
                  autoComplete="off"
                  onChange={(e) =>
                    setPassword(e.target.value.replace(/[\s-]/g, ""))
                  }
                  pattern="([a-zA-Z2-9]{12}|[a-fA-F0-9]{32})"
                  maxLength={32}
                />
              </label>}
              {!auto && !directOnly && <label className="permission">
                <input type="checkbox" checked={forceRelay} onChange={e => useRelay(e.target.checked)} />
                Use compatibility relay first
              </label>}
              {auto && !mine.id && offline.startsWith("Discovery") && <p>
                {attended && role==="AI Agent" ? "Your browser ID is offline. You can still request a desktop room if WebRTC is unavailable." : "Connect is waiting for discovery. Your ID has not changed."}
                {!allowRelay && " This build has no HTTPS fallback. Changing the host ID or guest role will not help."}
              </p>}
              <button disabled={updating || renaming || (!mine.id && !(attended && role==="AI Agent"))} className="cta">
                Connect <ArrowUpRight />
              </button>
              <p>
                {role === "Human"
                  ? "Click the video to use the keyboard if the host grants control."
                  : "For agents that can operate this browser. The host sees your role and approves the session."}
              </p>
              {managed && devices.length>0 && <section className="device-list">
                <h4>Recent devices</h4>
                <small>Verify the name before approving. Previews are optional and stay on this device.</small>
                {!auto && devices.some(d=>!d.blocked) && <button type="button" onClick={refreshDevices} disabled={checkingDevices || !mine.id}>
                  {checkingDevices ? "Checking…" : "Check availability"}
                </button>}
                {devices.map(d=><div key={d.key}>
                  {!d.blocked && <div className="device-art">
                    <div className={"device-frame "+(d.shape||"Computer")}>
                      {d.preview && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(d.preview) && <img src={d.preview} alt="Locally saved screen preview"/>}
                    </div>
                  </div>}
                  {!d.blocked && <strong>{d.alias || d.name || "Remote desktop"}</strong>}
                  {d.last && <small>{d.role} session · {new Date(d.last).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</small>}
                  {!d.blocked && checkedDevices && (available.get(d.id)===d.key?<span className="present">● Available at last check</span>:<span>Status private or offline</span>)}
                  <button type="button" disabled={d.blocked || !mine.id || updating} onClick={()=>{
                    setAddress(d.id);
                    if(!name.trim()){setNotice("Enter your display name to join."); displayNameField.current?.focus(); return;}
                    start(false,undefined,d.id);
                  }}>{!d.blocked && <RotateCw size={15}/>}{d.blocked?"Blocked":"Reconnect"} {d.id}</button>
                  {!d.blocked && <button type="button" aria-pressed={!!d.favorite} aria-label={"Favorite "+d.id} onClick={()=>save(contacts().map(item=>item.key===d.key?{...item,favorite:!item.favorite}:item))}>{d.favorite?"★":"☆"}</button>}
                  <button type="button" onClick={()=>save(contacts().filter(item=>item.key!==d.key))}><Trash2 size={15}/>{d.blocked?"Unblock":"Forget"}</button>
                  {!d.blocked && <details><summary>Device details</summary>
                    <label>Device style<select value={d.shape||"Computer"} onChange={e=>save(contacts().map(item=>item.key===d.key?{...item,shape:e.target.value as Device["shape"]}:item))}>
                      {["Computer","Laptop","Mobile"].map(style=><option key={style}>{style}</option>)}
                    </select></label>
                    {d.preview && <button type="button" onClick={()=>save(contacts().map(item=>item.key===d.key?{...item,preview:undefined}:item))}>Remove preview</button>}
                  <label>Local alias
                    <input aria-label={"Local alias for "+d.id} defaultValue={d.alias || ""} placeholder="Add a label" maxLength={32} onBlur={e=>{
                      const alias=e.target.value.trim().replace(/[\p{Cc}\p{Cf}]/gu,"");
                      if(alias!==(d.alias||""))save(contacts().map(item=>item.key===d.key?{...item,alias}:item))
                    }}/>
                  </label></details>}
                </div>)}
                <button className="clear-history" type="button" onClick={()=>{
                  if(window.confirm("Remove all recent devices, saved previews and identity keys? Blocked devices stay blocked."))save(contacts().filter(item=>item.blocked));
                }}>Clear history and saved keys</button>
              </section>}
            </form>
            <div className="hostbox">
              <ShieldCheck />
              <h3>Share your screen</h3>
              {managed && !auto && devices.some(d=>d.favorite) && <label className="permission"><input type="checkbox" checked={visible} onChange={e=>publish(e.target.checked)}/>Show availability to favorites for this invitation</label>}
              {auto && !mine.id?<p role="status">{offline}</p>:detail("Your ID", mine.id)}
              {!managed && detail("Your invitation password", mine.secret)}
              <p>
                {!canShare ? "This browser can join a computer but cannot broadcast this device’s screen. Enter the computer’s ID to connect." : auto?"Share only your nine-digit ID. Keep Connect open and approve the person or agent you expect.":"This ID is offline until you click Start invitation. Wait for Private invitation before sharing."}{" "}
                {canShare && "Verify the caller separately."}
              </p>
              <LocalAgent />
              {!auto && location.hostname === "127.0.0.1" &&
                document.documentElement.dataset.panel !== "local" && (
                  <details>
                    <summary>Optional local input companion</summary>
                    <p>
                      Enter the private launcher token before sharing. Hide the
                      terminal. Use a single monitor and share the entire
                      display at 100% scale to request input. Each request needs
                      desktop confirmation.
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
              <div className="actions">
                {auto?<details><summary>Advanced</summary>
                  <button onClick={resetPublicId}>Reset my ID</button>
                  {selfHosted && <button onClick={()=>showSettings(true)}>Use private directory</button>}
                </details>:<><button className="cta" disabled={updating || renaming || !mine.id} onClick={() => start(true)}>
                  Start invitation
                </button>
                {managed ? <details><summary>Change ID</summary>
                  <label>New nine-digit ID<input inputMode="numeric" maxLength={9} value={custom} onChange={e=>edit(e.target.value.replace(/[^0-9]/g,""))}/></label>
                  <p>Changing your ID releases the old number. It does not change the device key.</p>
                  <button type="button" disabled={custom.length!==9 || !mine.id || renaming} onClick={()=>changeId(custom)}>Save ID</button>
                  <button type="button" disabled={!mine.id || renaming} onClick={()=>changeId("")}>Reset to random ID</button></details> : <button onClick={() => rotate(invitation())}>New ID</button>}</>}
              </div>
              <p>
                {native
                  ? "You choose who can see or control your display. Ctrl or Cmd + Shift + X stops sharing."
                  : "Browser hosts share video. Use the desktop host for mouse and keyboard control."}
              </p>
            </div>
          </div>
          <p>
            {attended ? "ID connections use PeerJS and STUN for direct sessions. Remoq test rooms on Vercel carry encrypted screen updates and input only after approval." : <>Pairing uses {auto?(directOnly?"PeerJS discovery":"independent discovery, PeerJS"):"a device directory"} and Google and Cloudflare STUN. These services and the other participant may see your network address. {directOnly ? "No relay fallback. An ID requests access. Each connection needs your approval." : "When a direct route fails, an independent encrypted relay may carry the stream and see network metadata."}</>}
          </p>
        </>
      ) : (
        <>
          <div className="bar">
            <b>
              {host && (state.status === "starting" || state.status === "waiting")
                ? "Host / Human or AI Agent"
                : (host ? "Host / " : "Guest / ") + state.role}{" "}
              {state.peerName && <bdi> · {state.peerName}</bdi>}
            </b>
            <span role="status" className={state.localMouse?"host-priority":undefined}>{state.message}{state.recovering && state.interruption && " · "+state.interruption}</span>
            {linked && (
              <button aria-expanded={statsOpen} onClick={() => {
                showStats(!statsOpen);
              }}>Connection stats</button>
            )}
            {!host && linked && !portrait && received.width>0 && (
              <label className="display-scale">
                <span title="Captured screen and received video">{state.sourceSize && state.sourceSize!==received.width+"×"+received.height ? "Host "+state.sourceSize+" → " : ""}{received.width}×{received.height}</span>
                <select aria-label="Display scale" value={zoom} onChange={e=>setZoom(e.target.value as typeof zoom)}>
                  <option value="fit">Fit display</option>
                  <option value="actual">Actual pixels · 1:1</option>
                  <option value="double">Zoom 2×</option>
                </select>
              </label>
            )}
            {!host && linked && expanded && document.fullscreenEnabled &&
              <button onClick={async()=>{
                try {await viewer.current!.requestFullscreen();expand(false)}
                catch {setNotice("Browser full screen blocked. The desktop still fills this window.")}
              }}>Full screen</button>}
            {!host && linked && (
              <button
                onClick={async () => {
                  try {
                    if (expanded) expand(false);
                    else if (full) await document.exitFullscreen();
                    else await viewer.current!.requestFullscreen();
                  } catch {
                    expand(true);
                  }
                }}
              >
                {full ? "Exit full screen" : expanded ? "Windowed" : "Full screen"}
              </button>
            )}
            {linked && !state.recovering && (host || state.role==="Human") && <>
              {host && state.role==="AI Agent" && <button onClick={()=>session.current?.call()}>
                {["sending","delivered","reported"].includes(state.agentCall||"") ? <><PhoneOff/>End request</>:<><Phone/>Call</>}
              </button>}
              {state.role==="Human" && (host || (state.voice && state.voice!=="off" && state.voice!=="failed")) &&
                <button disabled={!state.canCall || paused || state.relayed} title="Voice requires a live direct WebRTC session" onClick={()=>session.current?.call()}>
                  {state.voice==="incoming"?<><Phone/>Accept call</>:!state.voice || ["off","failed"].includes(state.voice)?<><Phone/>Call</>:<><PhoneOff/>Hang up</>}
                </button>}
              {state.voice==="incoming" && <button onClick={()=>session.current?.hangup()}>Decline call</button>}
              <button aria-expanded={writing} onClick={()=>{write(!writing)}}><MessageSquare/>Text</button>
            </>}
            {!host && linked && state.role==="Human" && managed && state.peerId && !paused && !state.recovering &&
              <button title="Save a small screen image in local history" onClick={()=>{
                try{if(video.current && session.current?.savePreview(video.current)){
                  setNotice("Preview saved on this device. Remove it in Recent devices.");return}
                }catch{ /* local storage unavailable */ }
                setNotice("Could not save a preview. Check local storage and wait for a live frame.");
              }}><Camera/>Save preview</button>}
            {host && linked && state.recovering && (
              <button onClick={() => session.current?.pause(true)}>Keep paused</button>
            )}
            {host && linked && !state.recovering && (
              <button onClick={() => session.current?.pause(!paused)}>
                {paused ? <Play /> : <Pause />}
                {paused ? "Resume" : "Pause"}
              </button>
            )}
            <button className="stop" onClick={() => session.current?.end()}>
              <X />
              {host && state.status === "request" ? "Decline" : "Disconnect"}
            </button>
            {linked && state.agentCall && state.agentCall!=="idle" && <div className="agent-call"
              role={state.agentCall==="incoming"?"alert":"status"} aria-atomic="true">
              <Phone aria-hidden="true"/>
              <span>{{
                sending:"Requesting agent voice…",
                delivered:"Delivered to the agent viewer. Waiting for the agent to start voice.",
                incoming:"Incoming call from host. Start voice in your current agent conversation, then confirm here. If you cannot start voice, choose Unavailable.",
                reported:host?"Agent reports voice started. Audio runs in the provider app.":"Voice reported active. Use your provider to end audio.",
                unconfirmed:"No delivery confirmation. Check the guest version and connection.",
                declined:"Voice unavailable or declined. Text is still available.",
                ended:"Call request ended. Check the provider for any remaining audio."
              }[state.agentCall]}</span>
              {!host && state.agentCall==="incoming" && <>
                <button onClick={()=>session.current?.answerAgentCall("reported")}>I started voice</button>
                <button onClick={()=>session.current?.answerAgentCall("declined")}>Unavailable</button>
              </>}
              {!host && state.agentCall==="reported" && <button onClick={()=>session.current?.call()}>End request</button>}
            </div>}
          </div>
          {linked && statsOpen && (
            <div className="session-stats" aria-label="Connection measurements" role="group">
              <span>{buildLabel}</span>
              {!host && <span>Host build {state.hostBuild || "unknown"}</span>}
              <button onClick={exportStats}>Export stats</button>
              {reportPanel}
              {paused ? "Paused" : metrics.length ? metrics.map(value => <span key={value}>{value}</span>)
                : "Waiting for browser measurements…"}
            </div>
          )}
          {notice && <p role="status">{notice}</p>}
          {linked && !full && !expanded && (
            <p>
              Ctrl + Shift + X disconnects while this page has focus. {state.relayed ? "Encrypted relay" : "WebRTC"}{started && " · " + Math.floor(elapsed/60) + ":" + String(elapsed%60).padStart(2,"0")}
            </p>
          )}
          {host && state.status === "waiting" && (
            <div className="hostbox">
              <h3>{auto?"Incoming connection":"Private invitation"}</h3>
              {detail("Your ID", state.id)}
              {!managed && detail("One-time password", state.secret)}
            </div>
          )}
          {session.current && ((host && state.status === "waiting") || (linked && statsOpen)) &&
            <Diagnostics session={session.current} />}
          {!host && state.status === "waiting" && (
            <dialog
              className="invite"
              ref={dialog}
              onCancel={() => session.current?.end()}
            >
              <small>Outgoing connection</small>
              <h3>{state.sent ? "Waiting for approval" : "Connecting to host"}</h3>
              <p>{state.id} · {state.message}</p>
              {state.sent && remaining>0 && <p>Request expires in {remaining}s. If it expires, use Connect again with the same ID.</p>}
              {session.current && <Diagnostics session={session.current} />}
              <button className="stop" onClick={() => session.current?.end()}>
                Cancel
              </button>
            </dialog>
          )}
          {host && state.status === "request" && (
            <dialog
              className="invite"
              ref={dialog}
              onCancel={() => session.current?.end()}
            >
              <small>{state.role} requests access</small>{state.peerId && <p>Device {state.peerId} · Name unverified</p>}
              {state.peerId && <button onClick={()=>session.current?.block()}>Deny and block device</button>}
              {state.relayed && (attended ? <p>Encrypted Remoq room · while both apps stay open, this approved caller can reconnect automatically after an outage. Disconnect to revoke access. Verify the caller before sharing.</p> : <p>Encrypted independent relay. Brief outages can reconnect automatically. Verify the caller before allowing access.</p>)}
              {attended && native && !state.relayed && <p>Direct first. If the link fails, compatible viewers can reconnect using an encrypted Vercel room while both apps stay open. Disconnect to revoke access.</p>}
              <h3>
                <bdi>{state.peerName || "Unnamed guest"}</bdi>
              </h3>
              <p>
                Verify this person separately. Names and roles are
                self-reported. Anything shared may be recorded.
              </p>
              {!canShare ? <p role="alert">Screen capture is unavailable in this browser. Deny this request and use a supported host.</p> : native ? (
                <label className="permission">
                  <input
                    type="checkbox"
                    checked={grant}
                    onChange={(e) => permission(e.target.checked)}
                  />
                  Allow mouse and keyboard control
                </label>
              ) : (
                <label className="permission">
                  <input
                    type="checkbox"
                    checked={desktop}
                    onChange={(e) => { allowDesktop(e.target.checked); selectMirror(false); }}
                  />
                  Allow a window or an entire screen for this session
                </label>
              )}
              {canShare && !native && (
                <label className="permission">
                  <input type="checkbox" checked={mirror}
                    onChange={e => { selectMirror(e.target.checked); allowDesktop(false); }} />
                  Mirrored phone · one window only
                </label>
              )}
              <p>
                {!canShare ? null : native
                  ? grant
                    ? "The guest can act as you. Only grant this to someone you trust."
                    : "View only · primary display"
                  : mirror
                    ? "Mirror your phone to this computer first. Select its window in the picker. The guest can see everything in that window. No remote control."
                  : desktop
                    ? "Close private windows and hide notifications."
                    : "Tab only. Choose what to share next."}
              </p>
              <div className="actions">
                <button
                  className="stop"
                  autoFocus
                  onClick={() => session.current?.end()}
                >
                  Deny
                </button>
                <button
                  className="cta"
                  disabled={!canShare}
                  onClick={() => session.current?.accept(desktop, grant, mirror)}
                >
                  Accept
                </button>
              </div>
            </dialog>
          )}
          {linked && state.voice && state.voice!=="off" && <p role="status" className="instruction">{{
            ringing:"Calling guest…",incoming:"Host requests a voice call. Accept to share your microphone.",
            talking:"Voice connected · microphone active",joining:"Connecting microphone…",failed:"Call stopped. Check microphone and speaker permissions."
          }[state.voice]}</p>}
          {linked && !state.recovering && writing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                session.current?.instruct(draft);
                compose("");
                write(false);
                window.remoq?.closeDraft?.();
              }}
            >
              <label>
                Send to the {host?"guest viewer":"host"}
                <input
                  autoFocus
                  value={draft}
                  onChange={(e) => compose(e.target.value)}
                  maxLength={400}
                  required
                  placeholder="Type or use system dictation"
                />
              </label>
              <p>
                Visible in Remoq. Use Windows + H or macOS Dictation for voice
                input. This does not submit to an external chat.
              </p>
              <div className="actions">
                <button className="cta" disabled={listening}>
                  Send message
                </button>
                <button type="button" disabled={listening} onClick={()=>{
                  compose(""); write(false); window.remoq?.closeDraft?.();
                }}>Cancel message</button>
                {native && paused && draft.trim() && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(draft);
                        setNotice(
                          "Copied. Paste into Remoq Voice in your selected chat.",
                        );
                      } catch {
                        setNotice("Select the draft and copy it manually.");
                      }
                    }}
                  >
                    Copy for chat
                  </button>
                )}
                {window.remoq?.windows && paused && (
                  <button
                    type="button"
                    disabled={listening}
                    onClick={async () => {
                      listen(true);
                      setNotice("");
                      try {
                        const words = await window.remoq?.dictate();
                        if (words)
                          compose((previous) =>
                            [previous, words]
                              .filter(Boolean)
                              .join(" ")
                              .slice(0, 400),
                          );
                        else
                          setNotice(
                            "No speech detected. Check Windows speech and microphone settings or use Win + H.",
                          );
                      } catch {
                        setNotice("Dictation unavailable. Use Win + H.");
                      } finally {
                        listen(false);
                      }
                    }}
                  >
                    {listening ? "Listening…" : "Dictate with microphone"}
                  </button>
                )}
              </div>
            </form>
          )}
          {linked && state.instruction && (
            <p role="status" className="instruction">
              {host?"Guest":"Host"} message · <bdi>{state.instruction}</bdi>
            </p>
          )}
          {!host && state.liveInput && !paused && !full && (
            <p>
              {touch ? "Tap to click or drag to move. Use the keyboard below to send text." : "Mouse and keyboard enabled. Click the video to focus. Escape releases the keyboard."}
            </p>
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
            <div className={portrait ? "phone-view" : zoom!=="fit" ? "zoom-view" : "video-view"}>
            {portrait && <button className="phone-grip" aria-label="Move portrait screen"
              style={{transform: `translateX(${offset}px)`}}
              onPointerDown={e => {
                dragOrigin.current = e.clientX - offset;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={e => {
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  positionPanel(e.clientX - dragOrigin.current);
              }}
              onKeyDown={e => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  positionPanel(offset + (e.key === "ArrowLeft" ? -32 : 32));
                }
              }}
              onDoubleClick={() => movePanel(0)}>↔</button>}
            <video
              onResize={e => {
                const {videoWidth:width,videoHeight:height}=e.currentTarget;
                setPortrait(!host && height>width);
                setReceived({width,height});
              }}
              aria-label="Shared desktop"
              className={state.liveInput && !host ? "interactive" : undefined}
              tabIndex={state.liveInput && !host ? 0 : undefined}
              ref={video}
              muted
              playsInline
              autoPlay
              style={{ width: !portrait && zoom==="actual" && received.width ? received.width : undefined, visibility: paused ? "hidden" : "visible", transform: portrait ? `translateX(${offset}px)` : undefined }}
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
            </div>
          )}

          {!host && state.receipt && <p role="status">{state.receipt}</p>}
          {!host && state.stream && state.liveInput && !paused && !state.recovering && session.current &&
            <TouchControls session={session.current} busy={!!state.sending} />}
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
