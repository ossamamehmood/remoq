/// <reference types="vite/client" />
import {AgentCall,type CallStatus} from "./agent-call";
import { Voice, type VoiceState } from "./voice";
import {canViewMotion,supportsVP9} from "./motion";
import {Delivery} from "./delivery";
import {typeGlyph} from "./remote-key";
import {contacts,remember,save} from "./devices";
import {roomAge,reopenRoom,coordinate,attended,compatibility,publicPairing,allowRelay} from "./registry";
import { Relay, type Link } from "./relay";
import { RouteTrace } from "./routes";
import type { DataConnection, Peer } from "peerjs";
declare global {
  interface Window {
    remoq?: {
      name: string;
      windows: boolean;
      localAgentPath?: () => Promise<string>;
      checkUpdate: () => Promise<string>;
      installUpdate: () => Promise<boolean>;
      dictate: () => Promise<string>;
      prepare: (value: object) => Promise<boolean | number> | void;
      sharing: () => Promise<boolean>;
      inject?: (value:object)=>Promise<boolean|"local"|"interrupted">;
      input: (value: object) => void;
      closeDraft?:()=>void;
      guestMessage?:(message:string)=>void;
      callState?: (state:VoiceState|CallStatus, available:boolean)=>void;
      recovering?: (flag: boolean) => void;
      pause: (paused: boolean) => void;
      end: () => void;
      action: (fn: (cmd: string) => void) => () => void;
    };
  }
}
export type Role = "Human" | "AI Agent";
type State =
  | "starting"
  | "waiting"
  | "request"
  | "connecting"
  | "live"
  | "paused"
  | "closed";
export type Snapshot = {
  status: State;
  message: string;
  id: string;
  peerId?: string;
  secret: string;
  role: Role;
  peerName?: string;
  sent?: boolean;
  relayed?: boolean;
  recovering?: boolean;
  started?: number;
  stream?: MediaStream;
  request?: Action;
  control: boolean;
  liveInput?: boolean;
  confirmed?: boolean;
  sending?: boolean;
  receipt?: string;
  interruption?: string;
  sourceSize?:string;
  hostBuild?:string;
  agentCall?:CallStatus;
  voice?: VoiceState;
  canCall?: boolean;
  localMouse?: boolean;
  instruction?: string;
};
export type Action =
  | { kind: "click"; x: number; y: number }
  | { kind: "type"; text: string };
const random = (n: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
export function invitation() {
  // Rejection sampling avoids modulo bias. The ID is public and is never used as a password.
  let n: number;
  do {
    n = crypto.getRandomValues(new Uint32Array(1))[0];
  } while (n >= 4000000000);
  const alphabet = "23456789abcdefghijkmnpqrstuvwxyz";
  const secret = Array.from(
    crypto.getRandomValues(new Uint8Array(12)),
    (v) => alphabet[v & 31],
  ).join("");
  return { id: String(n % 1000000000).padStart(9, "0"), secret };
}
const bytes = new TextEncoder();
const localBroker = import.meta.env.VITE_SIGNAL_HOST;
const routeFailure =
  "Could not establish a WebRTC route. Try Use compatibility relay first or a trusted TURN relay. If the host still shows Private invitation, retry with the same details.";
function network(relay?: RTCIceServer): RTCConfiguration {
  const iceServers: RTCIceServer[] = localBroker ? [] : [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];
  if (relay) iceServers.push(relay);
  return { iceServers };
}
const port = Number(import.meta.env.VITE_SIGNAL_PORT || 9000);
async function proof(secret: string, body: string, tag?: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  if (tag !== undefined)
    return crypto.subtle.verify(
      "HMAC",
      key,
      Uint8Array.from(atob(tag), (c) => c.charCodeAt(0)),
      bytes.encode(body),
    );
  return btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.sign("HMAC", key, bytes.encode(body)),
      ),
    ),
  );
}
async function gather(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === "complete") return;
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", listen);
      resolve();
    };
    const timer = setTimeout(done, pc.getConfiguration().iceServers?.some(s => String(s.urls).includes("turns:")) ? 12000 : 4500);
    const listen = () => {
      if (pc.iceGatheringState === "complete") done();
    };
    pc.addEventListener("icegatheringstatechange", listen);
  });
}
const unavailable = "This device cannot share its screen from this browser. You can still join a computer.";
const unsupportedHost = "The host browser cannot share its screen. Use a supported computer as the host.";
const noCapture = () => !window.remoq && typeof navigator.mediaDevices?.getDisplayMedia !== "function";

export class Session {
  private refusingCapture = false;

  private refuseCapture() {
    // Give the authenticated reply time to drain before closing the transport.
    this.refusingCapture = true;
    this.update({message: unavailable});
    this.timeout(3000, unavailable);
  }
  readonly trace = new RouteTrace();
  private attemptTimer?: number;
  private peer?: Peer;
  private config: RTCConfiguration;
  private signal?: DataConnection;
  private pc?: RTCPeerConnection;
  private channel?: Link;
  private relay?: Relay;

  private relayTimer?: number;
  private timer?: number;
  private offer = "";
  private closed = false;
  private consumed = false;
  private paused = false;
  private pending = false;
  private epoch = 0;
  private direct = false;

  private token = "";
  private credential = "";
  private requestTimer?: number;
  private action?: AbortController;
  private inNative = false;
  private state: Snapshot;
  private readonly directOnly: boolean;
  private get routeError() {
    return this.directOnly
      ? "Direct connection unavailable. Try the desktop app or a network that permits WebRTC. No relay was used."
      : routeFailure;
  }
  constructor(
    readonly host: boolean,
    private emit: (state: Snapshot) => void,
    role: Role,
    id = "",
    secret = "",
    nativeInvitation = false,
    private readonly displayName = "",
    relay?: RTCIceServer,
    private forceRelay = false,
    private visible=false,
  ) {
    this.agentCall=new AgentCall(host,packet=>this.send(packet),agentCall=>{
      this.update({agentCall});
      if(host)window.remoq?.callState?.(agentCall,true);
    });
    this.voice=new Voice(host, action=>this.send({kind:"voice",action}), voice=>{
      this.update({voice});
      if(host)window.remoq?.callState?.(voice,!!this.voiceLine());
    });
    this.directOnly = !secret && !allowRelay;
    this.config = network(this.directOnly ? undefined : relay);
    if (this.directOnly) this.forceRelay = false;
    this.trace.note((host ? "host" : "guest") + (relay ? " TURN configured" : " WebRTC first"));
    const credentials =
      host && !nativeInvitation ? invitation() : { id, secret };
    this.state = {
      status: "starting",
      message: "Connecting to the rendezvous service…",
      id: credentials.id,
      secret: credentials.secret,
      role,
      control: false,
    };
  }
  private update(patch: Partial<Snapshot>) {
    if (!this.closed) {
      this.state = { ...this.state, ...patch };
      this.emit(this.directory?{...this.state,secret:""}:this.state);
    }
  }
  private deadline = Infinity;
  secondsLeft(){return Number.isFinite(this.deadline)?Math.ceil((this.deadline-Date.now())/1000):0}
  generation(){return this.transitions}
  remoteBuild(){return this.state.hostBuild}
  private reason = "Session expired.";
  private expired() {
    if (!this.closed && Date.now() >= this.deadline) this.end(this.reason);
    return this.closed;
  }
  private checkTime = () => {
    this.expired();
  };
  private freeze = () => this.end("Suspended. Reconnect when ready.");
  private timeout(ms: number, message: string) {
    this.reason = message;
    this.deadline = Date.now() + ms;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.end(message), ms);
  }
  private fail = () =>
    this.end(
      "Connection failed. Check the connection details, then reconnect.",
    );
  private attendedSocket?: import("./transport").Connection;
  private directory?:{send:(message:string)=>void;close:()=>void};
  private ticket="";
  private agentCall:AgentCall;
  answerAgentCall(action:"reported"|"declined"){
    if(!this.host && !this.closed && this.state.role==="AI Agent")this.agentCall.respond(action);
  }
  private voice:Voice;
  private voiceLine(){
    if(this.state.role!=="Human" || this.relay || this.state.recovering || this.closed)return;
    return this.pc?.getTransceivers().find(t=>t.receiver.track.kind==="audio" && t.currentDirection==="sendrecv");
  }
  call(){
    if(this.state.role==="AI Agent"){
      if(!this.closed && !this.state.recovering && this.channel?.readyState==="open" &&
         ["live","paused"].includes(this.state.status))this.agentCall.toggle();
      return;
    }
    const line=this.voiceLine();
    if(line && this.state.status==="live")this.voice.toggle(line);
  }
  hangup(){this.voice.stop()}
  savePreview(video:HTMLVideoElement){
    if(this.state.role!=="Human" || this.host || this.closed || this.state.status!=="live" || this.state.recovering ||
       !this.identity || !video.videoWidth || !video.videoHeight || video.readyState<2 ||
       video.srcObject!==this.state.stream)return false;
    const list=contacts();
    const device=list.find(d=>d.key===this.identity && d.id===this.state.peerId && !d.blocked);
    if(!device)return false;
    const canvas=document.createElement("canvas");
    const scale=Math.min(256/video.videoWidth,180/video.videoHeight,1);
    canvas.width=Math.round(video.videoWidth*scale);
    canvas.height=Math.round(video.videoHeight*scale);
    canvas.getContext("2d")!.drawImage(video,0,0,canvas.width,canvas.height);
    device.shape??=canvas.width<canvas.height?"Mobile":"Computer";
    device.preview=canvas.toDataURL("image/jpeg",.76);
    save(list);
    return true;
  }
  private identity="";
  private room="";
  block(){
    if(!this.host || this.state.status!=="request" || !this.state.peerId || !this.identity)return;
    try{remember(this.state.peerId,this.identity,true)}
    finally{this.end("Request denied.")}
  }
  private motion=false;
  private vp9=false;
  private async requestDevice(){
    if(attended)void supportsVP9(this.host).then(ok=>{this.vp9=ok});
    if(!this.host){
      this.update({status:"waiting",message:"Checking the network…"});
      if (attended) void canViewMotion().then(supported=>{this.motion=supported});
      if(!this.forceRelay) {
        try { await this.prepareOffer(); }
        catch(error){
          if (this.expired()) return;
          if (this.directOnly) return this.end("Direct connection unavailable. WebRTC could not start on this device. The host was not contacted. No relay is configured.");
          if (!compatibility && !attended) throw error;
          this.trace.note("WebRTC offer unavailable. Checking encrypted fallback.");
          this.discardOffer();
        }
        if(this.expired())return;
        if(!this.offer.includes("a=candidate:")){
          if (this.directOnly) {
            this.trace.note("No local ICE candidates. Stopped before contacting the host.");
            return this.end("Direct connection unavailable. This browser found no local ICE candidates. The host was not contacted. No relay is configured.");
          }
          this.trace.note(attended ? "No guest candidates. Requesting an attended room." : "No guest candidates. Using independent relay.");
          this.discardOffer();
        }
      }
    }
    if(publicPairing)this.update({status:"waiting",message:"Verifying device…"});
    const known=this.host?contacts():[];
    const socket=this.directory=coordinate(this.host?"listen":"join",this.host?"":this.state.id,async m=>{
      if(this.expired()||this.state.started)return;
      if(m.listening){
        if(m.listening!==this.state.id) return this.end("Device ID changed. Reload the page.");
        this.timeout(300000,"Invitation expired.");
        this.update({status:"waiting",message:"Listening for requests for five minutes. Only approve a caller you recognize."});
      }else if(m.left){
        if(publicPairing){
          if(!this.relay && this.state.status!=="connecting")this.end("The other participant disconnected.");
          return;
        }
        if(this.host && !this.consumed && this.state.status==="waiting"){
          clearTimeout(this.relayTimer);
          this.relay?.close();
          this.relay=undefined;
          this.room=this.ticket="";
          this.update({peerId:undefined,secret:"",message:"Guest left. The invitation is still active."});
        }else if(!this.relay && this.state.status!=="connecting")this.end("The other participant left or declined.");
      }else if(m.room && m.secret && m.ticket !== undefined){
        if(!m.peer || !m.identity || this.room || this.consumed || this.state.status!=="waiting")return this.end("Request changed. Please reconnect.");
        const devices=contacts();
        if(devices.some(d=>d.key===m.identity && d.blocked))return this.end("Blocked device.");
        if(devices.some(d=>d.id===m.peer && d.key!==m.identity))return this.end("Device key changed. Verify separately before removing the previous device from Recents.");
        this.identity=m.identity;
        this.room=m.room;
        this.ticket=m.ticket;
        this.update({peerId:m.peer,secret:m.secret});
        if(m.attendedSocket) {
          this.attendedSocket=m.attendedSocket;
          this.connectRelay(this.room,()=>{});
          return;
        }
        if(!this.host){
          if(this.offer)return this.offerGuest();
          socket.send(JSON.stringify({description:"relay"}));
          this.connectRelay(this.room,()=>{});
        }
      }else if(m.description && this.room){
        if(this.host && m.description==="relay")this.connectRelay(this.room,()=>{});
        else await this.receiveSignal(m.description);
      }
    },()=>{
      if(!this.closed && !this.state.started && !this.attendedSocket && this.state.status!=="connecting")
        this.end("Device unavailable. Check the ID and make sure both devices have Connect open.");
    },{
      needsRelay:!this.host&&!this.offer,
      visible:known.filter(d=>this.visible && d.favorite && !d.blocked).map(d=>d.key),
      blocked:known.filter(d=>d.blocked).map(d=>d.key),
    });
  }
  async start(credential = "") {
    document.addEventListener("freeze", this.freeze);
    document.addEventListener("visibilitychange", this.checkTime);
    window.addEventListener("focus", this.checkTime);
    if (
      this.host &&
      location.hostname === "127.0.0.1" &&
      /^[0-9a-f]{48}$/.test(credential)
    )
      this.credential = credential;
    this.update({});
    this.timeout(
      30000,
      "Signaling timed out. Check network access and try again.",
    );
    try {
      if(!this.state.secret) return await this.requestDevice();
      const { Peer } = await import("peerjs");
      if (this.expired()) return;
      const peer = (this.peer = new Peer(
        "remoq-" + (this.host ? this.state.id : random(10)),
        {
          config: this.config,
          ...(localBroker
            ? {
                host: localBroker,
                port,
                secure: location.protocol === "https:",
              }
            : { secure: true }),
        },
      ));
      peer.on("error", (error) => {
        if (this.closed || this.state.started || this.channel?.readyState === "open") return;
        this.trace.note("signaling error " + error.type);
        // PeerJS also sends EXPIRE to a host when a guest disappears.
        // An expired candidate for a previous guest must not cancel a retry.
        if (this.relay && (error.type === "webrtc" || this.state.relayed)) return;
        if (this.host && (error.type === "peer-unavailable" || error.type === "webrtc")) {
          const conn = this.signal;
          if (conn && !conn.open && error.type === "peer-unavailable" &&
              error.message === "Could not connect to peer " + conn.peer)
            this.routeLost(conn, "guest unavailable");
          // Unscoped WebRTC errors are handled by the connection's own
          // events and attempt deadline, never by destroying the listener.
          return;
        }
        if (error.type === "peer-unavailable")
          return this.end("This ID is offline. Ask the host to click Start invitation and keep Private invitation open. Copy the current ID and password.");
        if (error.type === "unavailable-id")
          return this.end("This ID is already in use. Please reconnect.");
        if (["network", "server-error", "socket-error", "socket-closed"].includes(error.type))
          return this.end("Cannot reach the pairing service. Check network access to 0.peerjs.com and try again.");
        if (error.type === "webrtc") return this.end(routeFailure);
        this.fail();
      });
      peer.on("disconnected", () => {
        if (!this.closed && !this.state.started && !this.state.relayed && this.channel?.readyState !== "open")
          this.end("Pairing service disconnected. Please reconnect.");
      });
      peer.on("call", (c) => c.close());
      peer.on("connection", (c) => {
        if (!this.host || this.signal || this.relay || this.state.status !== "waiting" || this.expired()) {
          c.close();
          return;
        }
        if (c.metadata?.transport === "remoq-wss-1") {
          void this.joinRelay(c).catch(() => c.close());
          return;
        }
        this.bind(c);
      });
      peer.on("open", async () => {
        this.trace.note("signaling ready");
        if (this.expired()) return;
        if (this.host) {
          this.update({
            status: "waiting",
            message:
              "Share these details privately. The invitation expires in five minutes.",
          });
          this.timeout(300000, "Invitation expired.");
        } else {
          this.update({
            status: "waiting",
            message: "Finding the host and checking the network…",
          });
          try {
            // Gather the actual media offer before contacting the host. If
            // the guest has no route, even an older host keeps its invitation.
            if (this.state.id.length === 9) {
              if (this.forceRelay) return await this.startRelay();
              await this.prepareOffer();
              if (this.expired()) return;
              if (!this.offer.includes("a=candidate:")) {
                this.trace.note("no guest candidates before dialing");
                return await this.startRelay();
              }
            }
            this.bind(peer.connect("remoq-" + this.state.id, {
              reliable: true, serialization: "raw",
            }));
          } catch { this.fail(); }
        }
      });
    } catch {
      this.fail();
    }
  }
  // Only arm this after the host has granted access and both endpoints
  // have the same authenticated offer and answer. A failure before that
  // point never grants permission to try a different transport.
  private fallbackTimer?:number;
  private async armFallback(answer:string){
    if(this.directOnly || !this.ticket || !this.room || this.state.started || this.expired())return;
    const token=await proof(this.state.secret,JSON.stringify(["remoq-approved-relay",this.room,this.state.role,this.offer,answer]));
    if(typeof token!=="string" || this.expired() || this.state.started)return;
    this.resumeKey=token;
    this.resumeRoom=this.room;
    this.fallbackTimer=window.setTimeout(()=>this.fallback(),8000);
  }
  private fallback(){
    if(this.directOnly || this.expired() || this.state.started || this.relay || !this.resumeKey ||
       !this.room || this.state.status!=="connecting")return false;
    clearTimeout(this.fallbackTimer);
    this.discardOffer();
    this.trace.note("Approved direct route unavailable. Trying independent relay.");
    this.update({relayed:true,message:"Trying the encrypted relay for the approved connection…"});
    this.timeout(20000,"No route available to the approved endpoint.");
    this.connectRelay(this.room,()=>{},true);
    return true;
  }
  private discardOffer(){
    // Discard the unused WebRTC offer without firing its terminal callbacks.
    if (this.pc) {
      this.pc.onconnectionstatechange=null;
      this.pc.ondatachannel=null;
      this.pc.ontrack=null;
    }
    if (this.channel) this.channel.onopen = this.channel.onclose = this.channel.onerror = null;
    this.channel?.close();
    this.channel = undefined;
    this.pc?.close();
    this.pc = undefined;
    this.offer = "";
  }
  private async startRelay() {
    if (!this.peer || (localBroker && !import.meta.env.VITE_RELAY_URL)) return this.end(routeFailure);
    this.discardOffer();
    const room = random(32);
    const tag = await proof(this.state.secret, "remoq-wss-1/" + this.state.id + "/" + room);
    if (this.expired()) return;
    this.timeout(25000, "Relay did not reach the host. Check the invitation and update both sides to Remoq 1.8 or later.");
    this.update({message: "Trying the encrypted compatibility relay…"});
    this.connectRelay(room, () => {
      if (this.expired()) return;
      // PeerJS delivers metadata on the signaling socket before ICE completes.
      this.peer!.connect("remoq-" + this.state.id, {
        serialization: "raw", reliable: true,
        metadata: {transport: "remoq-wss-1", room, tag},
      })?.on("error", () => {});
    });
  }
  private async joinRelay(conn: DataConnection) {
    const {room, tag} = conn.metadata;
    conn.on("error", () => {});
    if ((localBroker && !import.meta.env.VITE_RELAY_URL) ||
        typeof room !== "string" || !/^[0-9a-f]{64}$/.test(room) ||
        typeof tag !== "string" || tag.length !== 44 ||
        !(await proof(this.state.secret, "remoq-wss-1/" + this.state.id + "/" + room, tag))) {
      conn.close();
      return;
    }
    conn.close();
    if (this.expired() || this.signal || this.relay || this.consumed || this.state.status !== "waiting") return;
    this.connectRelay(room, () => {});
  }
  // The resume capability is generated only after approval, exchanged inside
  // the encrypted channel and kept in memory for this attended session only.
  private directBackup = false;
  private switchingRoom = false;
  // Establish recovery only over the live, verified data channel. A room
  // still requires the original device identity and the approved secret.
  private canBackUp() {
    return !!(attended && this.pc && !this.relay && this.state.started &&
      this.state.peerId && this.identity && (!this.host || window.remoq));
  }
  private lostDirect() {
    if(this.closed || !this.directBackup || !this.resumeKey || !this.canBackUp()) return false;
    this.directBackup=false;
    this.switchingRoom=true;
    this.replacementTrack?.stop();
    this.replacementTrack=undefined;
    this.repairSurface=undefined;
    clearTimeout(this.monitorTimer);
    clearTimeout(this.recoveryTimer);
    this.recoveryTimer=undefined;
    this.suspend("Direct connection lost. Reconnecting in an encrypted room.");
    this.discardOffer();
    this.update({relayed:true});
    this.retry();
    return true;
  }
  private resumeKey = "";
  private resumeRoom = "";
  private recoveryTimer?: number;
  private retryTimer?: number;
  private retries = 0;
  private offline = () => {
    if (this.relay && this.resumeKey && this.channel) this.recover(this.relay,"network_lost");
  };
  private online = () => {
    if (this.state.recovering && !this.relay && this.resumeKey) this.retry();
  };
  private suspend(reason: string) {
    this.agentCall.reset();
    this.voice.stop(false);
    this.retiring?.close(); this.retiring=undefined;
    this.cancelStandby?.();
    this.delivery.suspend();
    this.update({interruption:reason});
    this.trace.note(reason);
    this.epoch++;
    this.action?.abort();
    clearTimeout(this.requestTimer);
    if (this.host) window.remoq?.recovering?.(true);
    this.update({recovering:true, status:"paused", request:undefined,
      message:"Paused · reconnecting to the approved participant…"});
  }
  private restored() {
    clearTimeout(this.recoveryTimer);
    this.recoveryTimer = undefined;
    this.retries = 0;
    this.transitions++;
    this.trace.note("authenticated transport restored");
    this.scheduleRoom();
    if (this.host) window.remoq?.recovering?.(false);
    this.update({recovering:false, status:this.paused ? "paused" : "live",
      message:this.paused ? "Paused · video blacked out" : this.direct ?
        "Live · mouse and keyboard enabled" : "Live · view only"});
    if (this.host) this.sync();
  }
  private recover(link: Relay, reason: string) {
    if (this.closed || link !== this.relay) return;
    link.close();
    this.relay = undefined;
    this.channel = undefined;
    this.suspend(reason);
    // The room grant lives only in these two open clients. Losing the network
    // suspends input, without turning a long outage into an authorization reset.
    if (!this.attendedSocket && !this.recoveryTimer) this.recoveryTimer = window.setTimeout(() =>
      this.end("Recovery timed out. Please reconnect."), 120000);
    clearTimeout(this.relayTimer);
    // Register the host before the guest dials its private recovery slot.
    const delay = this.retries++===0 ? (this.host?0:120) : Math.min(5000,350*2**this.retries)+Math.random()*250;
    this.retryTimer = window.setTimeout(() => this.retry(),delay);
  }
  private retry() {
    if (this.closed || this.relay || !this.resumeKey || !this.state.recovering) return;
    clearTimeout(this.retryTimer);
    if (this.attendedSocket || this.switchingRoom) {
      if (navigator.onLine===false) return; // online event wakes the retry
      return this.rejoinRoom();
    }
    this.connectRelay(this.resumeRoom, () => {}, true);
  }
  private joining?: import("./transport").Connection;
  private rejoinRoom() {
    if (this.joining || !this.state.peerId || this.closed) return;
    const socket = this.joining = reopenRoom(this.host,this.state.peerId,this.resumeRoom,async m=>{
      if (this.closed || socket!==this.joining || !this.state.recovering) return;
      if (m.listening) return;
      if (!m.room || !m.ticket || !m.secret || m.attendedSocket!==socket ||
          m.peer!==this.state.peerId || m.identity!==this.identity ||
          contacts().some(d=>d.key===m.identity && d.blocked)) {
        return this.end("Recovery identity changed. Reconnect for approval.");
      }
      clearTimeout(deadline);
      this.joining=undefined;
      this.attendedSocket=socket;
      this.switchingRoom=false;
      this.ticket=m.ticket;
      this.connectRelay(m.room,()=>{},true);
    },()=>{
      clearTimeout(deadline);
      if (this.closed || socket!==this.joining) return;
      this.joining=undefined;
      this.retryTimer=window.setTimeout(()=>this.retry(),Math.min(30000,500*2**this.retries++)+Math.random()*250);
    });
    const deadline=window.setTimeout(()=>{if(this.joining===socket)socket.close()},this.host?40000:11000);
  }
  private refreshRoom?:number;
  private standby?:Relay;
  private cancelStandby?:()=>void;
  private transitions=0;
  private scheduleRoom(){
    clearTimeout(this.refreshRoom);
    if(!this.host || !this.attendedSocket || !this.relay || !this.resumeKey || !this.resumeRoom)return;
    // A shortened interval is only compiled for the disposable local fixture.
    const delay=import.meta.env.VITE_REMOQ_ROOM_TEST==="1" && location.hostname==="127.0.0.1"
      && import.meta.env.VITE_TEST_RENEW==="1" ? 18000 : Math.max(1500,240000-roomAge(this.attendedSocket));
    this.refreshRoom=window.setTimeout(()=>this.prepareRoom(random(32)),delay);
  }
  private prepareRoom(slot:string){
    const prior=this.relay, peer=this.state.peerId;
    if(!prior || !peer || !this.attendedSocket || !this.resumeKey || !this.resumeRoom ||
       this.closed || this.cancelStandby || this.state.status!=="live" || this.paused ||
       !/^[a-f0-9]{64}$/.test(slot))return;
    const valid=()=>this.cancelStandby===cancel && this.relay===prior &&
      this.state.status==="live" && !this.paused && !this.closed;
    let replacement:Relay|undefined;
    const cancel=()=>{
      if(this.cancelStandby!==cancel)return;
      this.standby=undefined;
      this.cancelStandby=undefined;
      clearTimeout(timeout);
      replacement?.close();
      socket.close();
      if(this.host && !this.closed && this.relay===prior){
        this.trace.note("Standby room unavailable · retaining current room");
        clearTimeout(this.refreshRoom);
        this.refreshRoom=window.setTimeout(()=>this.prepareRoom(random(32)),12000);
      }
    };
    this.cancelStandby=cancel;
    const timeout=window.setTimeout(cancel,15000);
    const socket=reopenRoom(this.host,peer,slot,async m=>{
      if(!valid())return cancel();
      if(m.listening){
        if(this.host)this.send({kind:"prepare",slot});
        return;
      }
      if(!m.room || !m.ticket || m.attendedSocket!==socket || m.peer!==peer ||
         m.identity!==this.identity || contacts().some(d=>d.key===m.identity && d.blocked))
        return cancel();
      const install=()=>{
        if(!valid())return cancel();
        clearTimeout(timeout);
        this.standby=undefined;
        this.cancelStandby=undefined;
        this.attendedSocket=socket;
        this.ticket=m.ticket!;
        next.onImageFallback=prior.onImageFallback;
        this.relay=next;
        this.channel=undefined;
        this.bindChannel(next);
        this.trace.note("planned renewal "+(++this.transitions)+" · new encrypted room");

      };
      const next=replacement=this.standby=new Relay(this.host,m.room,this.resumeKey,()=>{},()=>{
        if(!this.host)next.send(JSON.stringify({renew:"guest",vp9:prior.vp9,motion:prior.motion}));
      },value=>{
        const request=JSON.parse(value);
        if(!valid() || request.renew!==(this.host?"guest":"host"))return cancel();
        next.telemetry=next.adaptive=next.patches=next.compactUpdates=next.roomRecovery=next.economical=true;
        next.webp=prior.webp;
        next.detail=prior.detail;
        next.motion=prior.motion && request.motion===true;
        next.vp9=next.motion && prior.vp9 && request.vp9===true;
        if(this.host){
          next.send(JSON.stringify({renew:"host",vp9:next.vp9,motion:next.motion}));
          next.confirmRecovery();
          next.open();
          next.onmessage=e=>{
            if(!valid() || e.data!=='{"kind":"switch"}')return cancel();
            install();
            prior.close();
            this.sync();
            this.scheduleRoom();
          };
          this.startVideo(next);
        }else{
          next.open();
          next.firstFrame=()=>{
            if(!valid() || !next.adoptOutput(prior))return cancel();
            this.delivery.suspend();
            this.awaitingSync=true;
            install();
            this.send({kind:"switch"});
            this.retiring=prior;
          };
        }
      },(reason,retry)=>{
        if(this.relay!==next)return cancel();
        if(retry)this.recover(next,reason);
        else this.end(reason);
      },m.ticket,socket);
      next.connect();
    },cancel);
  }
  private retiring?:Relay;
  private awaitingSync=false;
  private startVideo(link: Relay) {
    const track = this.output!.clone();
    track.enabled = true;
    void link.video(track, () => (this.relay === link || this.standby===link) && !this.paused && !this.closed, () => this.epoch)
      .catch(() => { if (link === this.relay) this.end("Relay video stopped."); else if(link===this.standby)this.cancelStandby?.(); })
      .finally(() => track.stop());
  }
  private connectRelay(room: string, announce: () => void, resume = false) {
    if (this.directOnly || (this.directory && !this.ticket)) return this.end(this.routeError);
    this.trace.note("opening encrypted compatibility relay");
    const failed = (reason: string, retry = false) => {
      if (this.closed || this.relay !== link) return;
      if (retry && this.resumeKey && this.state.started) return this.recover(link,reason);
      this.trace.note(reason);
      if (!publicPairing && this.host && !this.consumed && this.state.status === "waiting") {
        link.close();
        this.relay = undefined;
        clearTimeout(this.relayTimer);
        this.update({message: "Relay attempt ended. The invitation is still active."});
      } else this.end(reason);
    };
    const link = new Relay(this.host, room, resume ? this.resumeKey : this.state.secret, announce, () => {
      // All agent fallback transports share the same image budget, including reconnects.
      link.economical = !!this.attendedSocket || this.state.role === "AI Agent";
      if (resume) {
        if(this.attendedSocket && this.host) return; // Authenticate the returning guest first.
        link.send(JSON.stringify({detail:true,adaptive:true,webp:true,vp9:this.vp9,motion:this.motion,lowData:link.economical,resume:this.host ? "host" : "guest"}));
        return;
      }
      if (!this.host && !this.expired()) {
        link.send(JSON.stringify({detail:true,recovery:true, vp9:this.vp9,motion:this.motion, roomRecovery:!!this.attendedSocket, adaptive:true, compactUpdates:true, patches:!!this.attendedSocket, webp:true, lowData:link.economical, role:this.state.role, name:this.displayName.trim().slice(0,32)}));
      }
    }, value => {
      if (this.expired() || this.relay !== link) return;
      const m = JSON.parse(value);
      if (resume) {
        if (m.lowData === true) link.economical = true;
        if (m.resume !== (this.host ? "guest" : "host")) throw Error();
        if (this.attendedSocket) {
          link.roomRecovery = true;
          link.motion = m.motion===true && (this.host ? typeof VideoEncoder!=="undefined" : this.motion);
          link.vp9 = link.motion && this.vp9 && m.vp9===true;
          link.patches = link.compactUpdates = true;
          link.detail=m.detail===true;
          if (this.host) {
            link.send(JSON.stringify({adaptive:true,webp:true,lowData:true,detail:link.detail,vp9:link.vp9,motion:link.motion,resume:"host"}));
            link.confirmRecovery();
          }
        }
        clearTimeout(this.relayTimer);
        link.telemetry = true;
        link.adaptive = m.adaptive === true;
        link.webp = m.webp === true;
        const stream = link.open();
        if (stream) {
          this.update({stream});
          link.firstFrame = () => {
            if (this.relay === link) this.send({kind:"fresh"});
          };
        }
        this.bindChannel(link);
        if (this.host) {
          if (this.paused) this.restored();
          this.startVideo(link);
        }
        return;
      }
      if (this.host) {
        if (this.consumed || !["Human","AI Agent"].includes(m.role) ||
            typeof m.name !== "string" || m.name.length > 32 || /[\p{Cc}\p{Cf}]/u.test(m.name))
          throw Error("Invalid request");
        clearTimeout(this.relayTimer);
        link.economical = !!this.attendedSocket || m.role === "AI Agent";
        link.telemetry = m.recovery === true;
        link.adaptive = m.adaptive === true;
        link.webp = m.webp === true;
        link.patches = !!this.attendedSocket && link.adaptive && m.patches === true;
        link.compactUpdates = link.patches && m.compactUpdates === true;
        link.detail=link.compactUpdates && m.detail===true;
        link.motion = link.compactUpdates && m.motion===true && typeof VideoEncoder!=="undefined";
        link.vp9 = link.motion && this.vp9 && m.vp9===true;
        link.roomRecovery = link.compactUpdates && m.roomRecovery === true;
        this.consumed = true;
        if (noCapture()) {
          this.refuseCapture();
          link.send('{"noCapture":true}');
          return;
        }
        this.timeout(90000, "Approval timed out. Ask the guest to reconnect.");
        this.update({role:m.role, peerName:m.name, relayed:true, status:"request",
          message:"Secure request. Confirm the caller separately before sharing."});
        link.send('{"pending":true}');
      } else if (m.noCapture === true && !this.state.sent) {
        this.end(unsupportedHost);
      } else if (m.pending === true && !this.state.sent) {
        this.timeout(90000, "Approval timed out. Choose Connect to request approval again with the same ID.");
        this.update({sent:true, relayed:true, message:"Encrypted relay connected. Waiting for host approval…"});
      } else if (m.accepted === true && this.state.sent) {
        link.economical = m.lowData === true;
        // Short-lived rooms still need decoder acknowledgements even without resume credentials.
        if (this.attendedSocket) {
          link.telemetry = true;
          link.patches = m.patches === true && m.adaptive === true;
          link.compactUpdates = link.patches && m.compactUpdates === true;
          link.detail=link.compactUpdates && m.detail===true;
          link.motion = link.compactUpdates && this.motion && m.motion===true;
          link.vp9 = link.motion && this.vp9 && m.vp9===true;
          if (link.compactUpdates && /^[a-f0-9]{64}$/.test(m.resumeKey) && /^[a-f0-9]{64}$/.test(m.room)) {
            this.resumeKey=m.resumeKey;
            this.resumeRoom=m.room;
            link.roomRecovery=true;
          }
          link.adaptive = m.adaptive === true;
          link.webp = m.webp === true;
        } else if (/^[a-f0-9]{64}$/.test(m.resumeKey) && /^[a-f0-9]{64}$/.test(m.room)) {
          link.telemetry = true;
          link.adaptive = m.adaptive === true;
          link.webp = m.webp === true;
          this.resumeKey = m.resumeKey;
          this.resumeRoom = m.room;
        }
        this.update({stream:link.open()});
        this.bindChannel(link);
      } else throw Error("Unexpected reply");
    }, failed,this.ticket,this.attendedSocket);
    link.onImageFallback=()=>{this.motion=this.vp9=false;this.trace.note("VP9 decode failed · requested fresh still image")};
    this.relay = link;
    if (this.host || resume) this.relayTimer = window.setTimeout(() => failed("Relay handshake timed out.",resume), resume ? 12000 : 20000);
    link.connect();
  }
  private routeLost(conn: DataConnection, reason: string) {
    if (this.signal !== conn || this.expired() || this.channel?.readyState === "open") return;
    this.trace.note("pair failed: " + reason);
    if (!this.host || this.consumed || this.state.status !== "waiting") {
      this.end(reason === "closed" ? "The invitation was declined or the connection ended." : routeFailure);
      return;
    }
    // Invalidate before close, since close can synchronously emit more events.
    // Never reset the original five-minute timeout or rearm a used password.
    this.signal = undefined;
    clearTimeout(this.attemptTimer);
    conn.close();
    this.trace.note("host still listening");
    this.update({ message: "Guest could not connect. This invitation is still active. Retry with the same ID and password before it expires." });
  }
  private bind(conn: DataConnection) {
    if (this.expired()) {
      conn.close();
      return;
    }
    this.signal = conn;
    const current = () => this.signal === conn && !this.expired();
    const fail = (reason: string) => this.routeLost(conn, reason);
    if (this.host) {
      this.update({ message: "Checking the incoming connection before approval…" });
      this.attemptTimer = window.setTimeout(() => fail("attempt timeout"), 30000);
    } else this.timeout(30000, this.routeError);
    const pc = conn.peerConnection;
    this.trace.watch(pc, "pair");
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete" && !conn.open &&
          pc.localDescription && !pc.localDescription.sdp.includes("a=candidate:"))
        fail("no candidates");
    });
    pc.addEventListener("signalingstatechange", () => {
      if (pc.signalingState === "closed") fail("closed");
    });
    conn.on("open", () => {
      if (!current()) return;
      this.trace.note("pair open");
      if (!this.host) {
        this.timeout(90000, "Pairing timed out. Check the invitation and try again.");
        this.offerGuest().catch(this.fail);
      }
    });
    conn.on("error", () => fail("data channel error"));
    conn.on("close", () => fail("closed"));
    conn.on("data", (data) => {
      if (!current() || this.consumed) return;
      clearTimeout(this.attemptTimer);
      this.consumed = true;
      this.receiveSignal(data).catch(this.fail);
    });
  }
  private waitForFrame(epoch: number) {
    const pc = this.pc;
    if (!pc) return;
    let baseline: number | undefined;
    const sample = async () => {
      if (this.closed || !this.state.recovering || epoch !== this.epoch) return;
      const stats = await pc.getStats();
      let count = 0;
      stats.forEach(s => {
        if (s.type === "inbound-rtp" && s.kind === "video") count += s.framesDecoded || 0;
      });
      baseline ??= count;
      if (count > baseline && pc.connectionState === "connected")
        this.send({kind:"fresh",epoch});
      else window.setTimeout(() => void sample().catch(this.fail),100);
    };
    void sample().catch(this.fail);
  }
  private transport() {
    // Overlap ICE gathering with transceiver setup on direct STUN routes.
    // Do not preallocate TURN resources or change the discovery connection.
    const pool=this.config.iceServers?.every(s=>String(s.urls).startsWith("stun:"));
    let pc:RTCPeerConnection;
    try{
      pc=new RTCPeerConnection(pool ? {...this.config,iceCandidatePoolSize:1} : this.config);
    }catch(error){
      if(!pool)throw error;
      // Candidate pooling is optional in embedded browsers. Keep all
      // configured ICE servers and the same network policy on retry.
      this.trace.note("Candidate pool unavailable · gathering on demand");
      pc=new RTCPeerConnection(this.config);
    }
    this.pc=pc;
    this.trace.watch(pc, "media");
    pc.onconnectionstatechange = () => {
      if (this.closed || pc !== this.pc) return;
      if (pc.connectionState === "disconnected" && this.state.started) {
        this.suspend("WebRTC disconnected");
        this.recoveryTimer ??= window.setTimeout(() =>
          { if(!this.lostDirect()) this.end("WebRTC recovery timed out."); }, 90000);
      } else if (pc.connectionState === "connected" && this.state.recovering) {
        // Only the original authenticated DTLS channel can recover in place.
        if (this.host) this.sync();
        else this.send({kind:"resync"});
      } else if (["failed","closed"].includes(pc.connectionState) && !this.lostDirect() && !this.fallback())
        this.end("WebRTC transport failed. Reconnect when the network is available.");
    };
    return pc;
  }
  private preferAgentVideo(video?:RTCRtpTransceiver) {
    if (!video?.setCodecPreferences || this.state.role!=="AI Agent")return;
    try {
      // Use the common 8-bit profile. Leave retransmission and all other
      // compatible codecs in the offer for older browsers and native hosts.
      const codecs=RTCRtpReceiver.getCapabilities("video")?.codecs;
      if(!codecs)return;
      const preferred=(c:typeof codecs[number])=>c.mimeType.toLowerCase()==="video/vp9" &&
        (!c.sdpFmtpLine || /(?:^|;)\s*profile-id=0(?:;|$)/.test(c.sdpFmtpLine));
      if(codecs.some(preferred))video.setCodecPreferences([
        ...codecs.filter(preferred), ...codecs.filter(c=>!preferred(c))
      ]);
    }catch{this.trace.note("Using browser video codec order")}
  }
  private iceSummary="";
  private async prepareOffer() {
    const pc = this.transport();
    this.preferAgentVideo(pc.addTransceiver("video", { direction: "recvonly" }));
    if(this.state.role==="Human")pc.addTransceiver("audio",{direction:"sendrecv"});
    pc.ontrack = (event) => {
      if(event.track.kind!=="video")return;
      if (Reflect.has(event.receiver, "jitterBufferTarget")) {
        try { event.receiver.jitterBufferTarget = 0; } catch { /* Browser managed */ }
      } else if ("playoutDelayHint" in event.receiver) {
        // Older engines expose the low-latency preference in seconds.
        try { event.receiver.playoutDelayHint = 0; } catch { /* Browser managed */ }
      }
      this.update({ stream: new MediaStream([event.track]) });
    };
    this.bindChannel(pc.createDataChannel("remoq"));
    await pc.setLocalDescription(await pc.createOffer());
    const began = performance.now();
    await gather(pc);
    this.trace.note("guest gathering " + pc.iceGatheringState + " after " + Math.round(performance.now()-began) + "ms");
    this.offer = pc.localDescription!.sdp;
    const kinds=new Set(Array.from(this.offer.matchAll(/^a=candidate:.*? typ (host|srflx|prflx|relay)\b/gm),m=>m[1]));
    this.iceSummary="Guest ICE "+pc.iceGatheringState+" in "+Math.round(performance.now()-began)+
      " ms · "+([...kinds].join(", ")||"no local candidates");
  }
  private async offerGuest() {
    if (!this.offer) await this.prepareOffer();
    if (this.expired()) return;
    await this.sendSignal(this.offer);
    if(publicPairing && !this.expired() && this.state.status==="waiting") this.timeout(95000,"No reply. Check that the host is available and try again.");
    if (!this.expired() && this.state.status === "waiting")
      this.update({ sent: true, message: "Request sent. Waiting for host approval…" });
  }
  private body(sdp: string, role: Role, answer: boolean) {
    return JSON.stringify([
      "remoq-1",
      this.state.id,
      role,
      answer ? this.offer : "",
      sdp,
    ]);
  }
  private async sendSignal(sdp: string) {
    const { role, secret } = this.state;
    const tag = await proof(secret, this.body(sdp, role, this.host));
    const name = this.displayName
      .trim()
      .replace(/[\p{Cc}\p{Cf}]/gu, "")
      .slice(0, 32);
    // Optional metadata is independently authenticated for older peers.
    const nameTag = name
      ? await proof(secret, JSON.stringify(["remoq-name", tag, name]))
      : undefined;
    if (!this.expired())
    {
      const description=JSON.stringify({role,sdp,tag,name,nameTag});
      if(this.directory)this.directory.send(JSON.stringify({description}));
      else this.signal!.send(description);
    }
  }
  private async receiveSignal(data: unknown) {
    if (typeof data !== "string" || data.length > 48000) return this.fail();
    const { role, sdp, tag, name = "", nameTag } = JSON.parse(data);
    if (
      !["Human", "AI Agent"].includes(role) ||
      typeof sdp !== "string" ||
      typeof tag !== "string" ||
      tag.length !== 44
    )
      return this.fail();
    if (
      !(await proof(
        this.state.secret,
        this.body(sdp, role, !this.host),
        tag,
      )) ||
      this.expired()
    )
      return this.fail();
    if (
      typeof name !== "string" ||
      name.length > 32 ||
      /[\p{Cc}\p{Cf}]/u.test(name)
    )
      return this.fail();
    if (
      name &&
      (typeof nameTag !== "string" ||
        nameTag.length !== 44 ||
        !(await proof(
          this.state.secret,
          JSON.stringify(["remoq-name", tag, name]),
          nameTag,
        )))
    )
      return this.fail();
    if (this.expired()) return;
    // A remote TURN allocation would still forward our media through a third party.
    if ((this.directOnly || publicPairing) && /^a=candidate:.*\styp\s+relay\b/im.test(sdp))
      return this.end(this.routeError);
    this.update({ peerName: name });
    if (this.host) {
      if (noCapture()) {
        this.offer = sdp;
        this.update({role});
        this.refuseCapture();
        await this.sendSignal("remoq-no-capture-v1");
        return;
      }
      this.trace.note("credentials verified, awaiting approval");
      this.timeout(90000, "Approval timed out. Ask the guest to reconnect.");
      this.offer = sdp;
      this.update({
        role,
        status: "request",
        message:
          "Secure request. Confirm the caller separately before sharing. The role is self-reported.",
      });
    } else {
      if (role !== this.state.role || !this.pc) return this.fail();
      if (sdp === "remoq-no-capture-v1") return this.end(unsupportedHost);
      this.update({ status: "connecting", message: "Approved. Connecting the video stream…" });
      this.timeout(30000, this.routeError);
      await this.armFallback(sdp);
      if(this.pc&&!this.expired())await this.pc.setRemoteDescription({ type: "answer", sdp });
    }
  }
  private output?: MediaStreamTrack;
  private videoSample?:{id:string;at:number;bytes:number;frames:number};
  // Expose only aggregate measurements. Never forward addresses or candidate IDs.
  async measurements() {
    const extra:string[]=this.iceSummary?[this.iceSummary]:[];
    if(this.lastInputMs!==undefined)extra.push(this.lastInputMs+" ms last keyboard receipt RTT");
    if(this.lastInjectionMs!==undefined)extra.push(this.lastInjectionMs+" ms last host input call");
    if (this.relay) return [...this.relay.measurements(),...extra];
    if (!this.pc || this.state.status !== "live") return [];
    const report = await this.pc.getStats();
    const values: string[] = [];
    report.forEach((item) => {
      if (item.type === "transport") {
        const pair = report.get(item.selectedCandidatePairId);
        if(pair){
          const local=report.get(pair.localCandidateId)?.candidateType;
          const remote=report.get(pair.remoteCandidateId)?.candidateType;
          values.push("Selected pair "+local+" → "+remote, (pair.bytesSent||0)+" B sent", (pair.bytesReceived||0)+" B received");
        }
        if (Number.isFinite(pair?.currentRoundTripTime))
          values.push(Math.round(1000 * pair.currentRoundTripTime) + " ms round trip");
      }
      if (item.type === (this.host ? "outbound-rtp" : "inbound-rtp") && item.kind === "video") {
        if (item.qualityLimitationReason)
          values.push("Encoder limit: " + item.qualityLimitationReason);
        if (item.jitterBufferEmittedCount > 0 && Number.isFinite(item.jitterBufferDelay))
          values.push((1000 * item.jitterBufferDelay / item.jitterBufferEmittedCount).toFixed(1) + " ms average jitter buffer");
        if(Number.isFinite(item.freezeCount))values.push(item.freezeCount+" browser video freezes");
        if(Number.isFinite(item.totalFreezesDuration))values.push(Math.round(item.totalFreezesDuration*1000)+" ms browser freeze duration");
        if(Number.isFinite(item.jitter))values.push((item.jitter*1000).toFixed(1)+" ms jitter");
        if(Number.isFinite(item.packetsLost))values.push(item.packetsLost+" packets lost");
        if(Number.isFinite(item.framesDropped))values.push(item.framesDropped+" dropped frames");
        const count=this.host?item.framesEncoded:item.framesDecoded;
        const codec=report.get(item.codecId)?.mimeType;
        if(typeof codec==="string")values.push(codec);
        const bytes=this.host?item.bytesSent:item.bytesReceived;
        const at=item.timestamp;
        if([at,bytes,count].every(Number.isFinite)){
          const prior=this.videoSample;
          if(prior && prior.id===item.id && at>prior.at && bytes>=prior.bytes && count>=prior.frames){
            const ms=at-prior.at;
            values.push(Math.round((bytes-prior.bytes)*8/ms)+" kbps video payload",
              ((count-prior.frames)*1000/ms).toFixed(1)+(this.host?" fps encoded":" fps decoded"));
          }
          this.videoSample={id:item.id,at,bytes,frames:count};
        }
        if(this.host){
          const rate=report.get(item.mediaSourceId)?.framesPerSecond;
          if(Number.isFinite(rate))values.push(rate.toFixed(1)+" fps captured");
        }else{
          if(Number.isFinite(item.freezeCount))values.push(item.freezeCount+" WebRTC freezes");
          if(Number.isFinite(item.totalFreezesDuration))
            values.push(Math.round(item.totalFreezesDuration*1000)+" ms frozen in total");
        }
        const seconds=this.host?item.totalEncodeTime:item.totalDecodeTime;
        if(count>0&&Number.isFinite(seconds))values.push((1000*seconds/count).toFixed(1)+(this.host?" ms average encode":" ms average decode"));
        if (item.frameWidth && item.frameHeight)
          values.push(item.frameWidth + " × " + item.frameHeight);
        if (Number.isFinite(item.framesPerSecond))
          values.push(Math.round(item.framesPerSecond) + " fps");
      }
    });
    return [...new Set(values),...extra];
  }

  movePending() {
    return (this.channel?.bufferedAmount ?? 0) > 0;
  }
  private applied=0;
  private lastInputMs?:number;
  private lastInjectionMs?:number;
  private receipts=new Map<number,number>();
  private injecting=Promise.resolve();
  private delivery=new Delivery(
    (seq,event)=>{
      this.receipts.set(seq,performance.now());
      this.send({kind:"input",epoch:this.epoch,event,seq});
    },
    (receipt,sending)=>this.update({receipt,sending}),
    reason=>this.end(reason));
  sendText(value:string){return this.state.confirmed && this.state.status==="live" &&
    this.state.liveInput && !this.host && !this.closed && this.delivery.text(value)}
  private receive(seq:number,event:any,epoch:number){
    const channel=this.channel;
    this.injecting=this.injecting.then(async()=>{
      if(this.closed || this.paused || this.state.localMouse || this.state.recovering || this.epoch!==epoch ||
         this.state.status!=="live" || this.channel!==channel || !this.direct)return;
      if(!Number.isSafeInteger(seq)||seq<1||seq>this.applied+1||
         !["key","text","reset"].includes(event.op))return this.end("Invalid keyboard sequence.");
      const begin=performance.now();
      if(seq>this.applied){
        const result=await window.remoq?.inject?.(event);
        if(result==="local")return;
        if(result==="interrupted"){
          if(!this.paused && !this.closed && this.state.status==="live")this.pause();
          this.update({message:"Text interrupted. Check the focused app and its contents before resuming."});
          return;
        }
        if(!result)return this.end("Host rejected keyboard input.");
        this.applied=seq;
        this.relay?.inputActivity();
      }
      if(this.channel===channel && !this.closed && !this.state.recovering)
        this.send({kind:"ack",seq:this.applied,injectMs:Math.round(performance.now()-begin)});
    }).catch(()=>this.end("Host keyboard unavailable."));
  }
  get hasReceipts(){return this.state.confirmed===true}
  typeCharacter(glyph:string) {
    if (this.relay?.compactUpdates) {
      this.transmit({op:"glyph",glyph});
      return true;
    }
    typeGlyph(glyph,event=>this.transmit(event));
    return false;
  }
  transmit(event:object) {
    const op=(event as {op?:string}).op;
    if (
      this.host ||
      this.expired() ||
      this.state.status !== "live" ||
      !this.state.liveInput ||
      this.channel?.readyState !== "open"
    )
      return;
    // Untracked pointer events could otherwise move the caret between chunks.
    if(this.delivery.busy && (op==="move" || op==="wheel" ||
        (op==="button" && (event as {down?:boolean}).down)))return;
    if (this.channel.bufferedAmount > 32768) {
      this.end("Connection too slow for live input.");
      return;
    }
    if(this.state.confirmed && (op==="key"||op==="reset"))return this.delivery.key(event);
    this.send({ kind: "input", epoch: this.epoch, event });
  }
  instruct(message: string) {
    if (
      (this.host || this.state.role==="Human") && !this.state.recovering &&
      !this.expired() &&
      this.channel?.readyState === "open" &&
      message.trim()
    )
      this.send({ kind: "instruction", text: message.trim().slice(0, 400) });
  }
  localMouse(held:boolean){
    if(!this.host || this.closed || this.state.role!=="AI Agent" || !!this.state.localMouse===held)return;
    this.update({localMouse:held});
    if(!this.direct || this.state.recovering || this.state.status!=="live")return;
    // Retire in-flight events. Sync only after the last injection has settled.
    this.epoch++;
    void this.injecting.then(()=>{
      if(!this.closed && !this.state.recovering && this.state.status==="live")this.sync();
    });
  }
  private pauseRetry?:number;
  private sync(attempt=0) {
    clearTimeout(this.pauseRetry);
    if(this.host && this.paused && !this.closed && !this.state.recovering && attempt<4){
      this.pauseRetry=window.setTimeout(()=>this.sync(attempt+1),1000*(attempt+1));
    }
    const capture=this.state.stream?.getVideoTracks()[0]?.getSettings();
    this.send({
      kind: "state",
      confirmPause:this.paused,
      hostBuild:import.meta.env.REMOQ_VERSION+" · "+(import.meta.env.REMOQ_REVISION||"local"),
      sourceWidth:capture?.width,sourceHeight:capture?.height,
      localMouse:this.state.localMouse,
      applied:this.direct && window.remoq?.inject ? this.applied : undefined,
      control: !!this.token,
      paused: this.paused,
      recovering: this.state.recovering === true,
      direct: this.direct,
      epoch: this.epoch,
    });
  }
  private forwarded = 0;
  private monitorTimer?: number;
  private replacementTrack?: MediaStreamTrack;
  private repairSurface?:CanvasRenderingContext2D;
  private monitorVideo(pc: RTCPeerConnection) {
    const track = this.output;
    const sender = pc.getSenders().find(s => s.track === track);
    if (!track || !sender) return;
    let baseline: number | undefined;
    let encodedBefore: number | undefined;
    let last = this.forwarded;
    let stalled = 0;
    const sample = async () => {
      if (this.closed || pc !== this.pc) return;
      if (this.paused || this.state.recovering || pc.connectionState !== "connected") {
        stalled = 0;
        baseline = undefined;
        return;
      }
      const stats = await sender.getStats();
      let frames: number | undefined;
      let encoded: number | undefined;
      stats.forEach(s => {
        if (s.type === "media-source" && s.kind === "video") frames = s.frames;
        if (s.type === "outbound-rtp" && s.kind === "video" && Number.isFinite(s.framesEncoded))
          encoded=(encoded??0)+s.framesEncoded;
      });
      // A static desktop or a paused capture is not a stalled encoder.
      const moving = this.forwarded - last >= 5;
      last = this.forwarded;
      // A browser can leave media-source counters unchanged across reports.
      // Never detach the approved track while its encoder is making progress.
      const progressing=encoded!==undefined && encodedBefore!==undefined && encoded>encodedBefore;
      encodedBefore=encoded;
      stalled = moving && !progressing && frames !== undefined && frames === baseline ? stalled + 1 : 0;
      baseline = frames;
      if (stalled < 2 || this.closed || this.paused || this.state.recovering ||
          pc !== this.pc || pc.connectionState !== "connected") return;
      stalled = 0;
      baseline = undefined;
      this.suspend("WebRTC sender stopped consuming approved frames");
      this.sync();
      this.recoveryTimer ??= window.setTimeout(() => {
        if(this.closed || this.pc!==pc || !this.state.recovering)return;
        if(!this.lostDirect())this.end("Video recovery timed out.");
      },15000);
      // Cloning a stalled generator keeps the same underlying source.
      // Use an independent canvas track fed only by the approved filter.
      // The normal direct path never copies frames into this canvas.
      await sender.replaceTrack(null);
      if(this.closed || this.pc!==pc || track.readyState!=="live")return;
      const canvas=document.createElement("canvas");
      const settings=track.getSettings();
      canvas.width=settings.width||1;
      canvas.height=settings.height||1;
      const ctx=canvas.getContext("2d",{alpha:false});
      if(!ctx)throw Error("No recovery surface");
      const [replacement]=canvas.captureStream().getVideoTracks();
      replacement.enabled=!this.paused;
      replacement.contentHint=track.contentHint;
      this.replacementTrack?.stop();
      this.replacementTrack=replacement;
      this.repairSurface=ctx;
      try{
        await sender.replaceTrack(replacement);
      }catch(error){
        replacement.stop();
        if(this.repairSurface===ctx)this.repairSurface=undefined;
        throw error;
      }
      if (this.closed || this.pc !== pc || track.readyState !== "live"){
        replacement.stop();
        if(this.repairSurface===ctx)this.repairSurface=undefined;
        return;
      }
      if (this.paused && this.state.recovering) this.sync();
    };
    const tick = () => {
      if (this.closed || this.pc !== pc) return;
      void sample().catch(() => {
        if (this.pc===pc && this.state.recovering && !this.closed && !this.lostDirect())
          this.end("Video recovery failed.");
      }).finally(() => {
        if (!this.closed && this.pc === pc) this.monitorTimer = window.setTimeout(tick, 1000);
      });
    };
    tick();
  }
  private forward(track: MediaStreamTrack, surface: string) {
    // Fail closed on browsers that cannot inspect each frame before transmission.
    const api = window as unknown as {
      MediaStreamTrackProcessor: new (options: { track: MediaStreamTrack; maxBufferSize: number }) => {
        readable: ReadableStream<VideoFrame>;
      };
      MediaStreamTrackGenerator: new (options: {
        kind: "video";
      }) => MediaStreamTrack & { writable: WritableStream<VideoFrame> };
    };
    const source = new api.MediaStreamTrackProcessor({ track, maxBufferSize: 1 });
    const output = (this.output = new api.MediaStreamTrackGenerator({
      kind: "video",
    }));
    const filter = new TransformStream<VideoFrame, VideoFrame>({
      transform: (frame, controller) => {
        if (
          this.expired() ||
          track.getSettings().displaySurface !== surface
        ) {
          frame.close();
          this.end("Sharing ended. Reconnect when ready.");
          return;
        }
        if (this.paused) {
          frame.close();
          return;
        }
        const ctx=this.repairSurface;
        if(ctx){
          try{
            if(ctx.canvas.width!==frame.displayWidth)ctx.canvas.width=frame.displayWidth;
            if(ctx.canvas.height!==frame.displayHeight)ctx.canvas.height=frame.displayHeight;
            ctx.drawImage(frame,0,0);
          }catch(error){frame.close();throw error}
        }
        this.forwarded++;
        controller.enqueue(frame);
      },
    });
    void source.readable
      .pipeThrough(filter)
      .pipeTo(output.writable)
      .then(
        () => this.end(),
        () => this.end("Video forwarding stopped."),
      );
    return output;
  }
  async accept(allowDesktop = false, control = false, windowOnly = false) {
    if (this.expired() || !this.host || this.state.status !== "request") return;
    this.update({
      status: "connecting",
      secret: this.state.secret,
      message:
        "Choose the surface you approved. Keep private content out of view.",
    });
    if (windowOnly && (allowDesktop || control || window.remoq))
      return this.end("Window-only sharing requires a view-only browser host.");
    let stage="display capture";
    let refresh = 0;
    try {
      if (window.remoq) {
        allowDesktop = true;
        // Wait for the main process before Chromium requests a display.
        const prepared=await window.remoq.prepare({
          role: this.state.role,
          name: this.state.peerName,
          control,
        });
        if(this.expired())return;
        if (typeof prepared === "number" && Number.isFinite(prepared) && prepared > 0) refresh = prepared;
        if(prepared===false)return this.end("Desktop permission request was refused.");
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          // A preference, never a fixed minimum or maximum.
          ...(refresh ? {frameRate: {ideal: refresh}} : {}),
          displaySurface: windowOnly ? "window" : allowDesktop ? "monitor" : "browser",
          ...(this.credential ? {width:{ideal:screen.width}} : {}),
        },
        audio: false,
      });
      if (this.expired()) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const [track] = stream.getVideoTracks();
      // Browser surface preferences are hints. Validate before exposing the stream.
      if (windowOnly && (stream.getTracks().length !== 1 || track?.getSettings().displaySurface !== "window")) {
        stream.getTracks().forEach(t => t.stop());
        return this.end("Window only. Reconnect and choose the phone mirror window.");
      }
      this.update({ stream });
      track.onended = () => this.end("Screen sharing stopped.");
      const surface = track.getSettings().displaySurface;
      if (
        !surface ||
        !(
          windowOnly ? ["window"] : allowDesktop ? ["browser", "window", "monitor"] : ["browser"]
        ).includes(surface)
      ) {
        this.end(
          allowDesktop
            ? "Could not verify the shared surface. Try Chrome or Edge."
            : "Only browser tabs can be shared without extra approval. Reconnect when ready.",
        );
        return;
      }
      if (window.remoq) {
        this.direct = await window.remoq.sharing();
        if (this.expired()) return;
        if (this.direct && (!control || surface !== "monitor"))
          return this.end("Unexpected sharing scope.");
      }
      if (!refresh) {
        // Browser hosts can only query the selected source after consent.
        const maximum = track.getCapabilities?.().frameRate?.max;
        if (maximum && Number.isFinite(maximum) && maximum > (track.getSettings().frameRate ?? 0)) {
          await track.applyConstraints({...track.getConstraints(), frameRate:{ideal:maximum}})
            .catch(() => this.trace.note("Using browser-selected capture rate"));
          if (this.expired()) return;
        }
      }
      stage="video forwarding";
      const outbound = this.forward(track, surface);
      if (this.relay) {
        const link = this.relay;
        if (this.attendedSocket) {
          this.attendedSocket.send(JSON.stringify({action:"approve"}));
          if (link.roomRecovery) this.resumeKey=random(32);
        }
        else if (link.telemetry) this.resumeKey = random(32);
        this.resumeRoom = link.roomRecovery ? random(32) : this.room || random(32);
        link.send(JSON.stringify({accepted:true,detail:link.detail,vp9:link.vp9,motion:link.motion,compactUpdates:link.compactUpdates,patches:link.patches,webp:link.webp,lowData:link.economical,adaptive:link.adaptive,resumeKey:this.resumeKey,room:this.resumeRoom}));
        link.open();
        this.bindChannel(link);
        this.startVideo(link);
        return;
      }
      stage="WebRTC negotiation";
      const agent = this.state.role === "AI Agent";
      outbound.contentHint = "detail";
      if (agent) {
        try { outbound.contentHint = "text"; } catch { /* Keep detail on older engines. */ }
      }
      const pc = this.transport();
      pc.ondatachannel = (e) => this.bindChannel(e.channel);
      await pc.setRemoteDescription({ type: "offer", sdp: this.offer });
      const audio=pc.getTransceivers().find(t=>t.receiver.track.kind==="audio");
      if(audio && !agent)audio.direction="sendrecv";
      const sender = pc.addTrack(outbound, new MediaStream([outbound]));
      this.preferAgentVideo(pc.getTransceivers().find(t=>t.sender===sender));
      await pc.setLocalDescription(await pc.createAnswer());
      // Keep input responsive under load. Let WebRTC control bitrate, resolution
      // and frame pacing. Unsupported sender hints must not abort a session.
      const tune = async () => {
        try {
          const params = sender.getParameters();
          params.degradationPreference = agent ? "maintain-resolution" : "balanced";
          await sender.setParameters(params);
        } catch { this.trace.note("Using default encoder adaptation"); }
      };
      await Promise.all([gather(pc), tune()]);
      if (this.expired()) return;
      this.timeout(30000, this.routeError);
      const answer=pc.localDescription!.sdp;
      await this.sendSignal(answer);
      await this.armFallback(answer);
    } catch (error) {
      const reason=error instanceof DOMException && ["NotAllowedError","NotFoundError","NotReadableError","InvalidStateError","AbortError"].includes(error.name)?error.name:"unavailable";
      this.end("Could not start "+stage+" ("+reason+"). Check screen permissions and the active display.");

    }
  }
  private bindChannel(channel: Link) {
    if (this.expired() || this.channel || channel.label !== "remoq") {
      channel.close();
      return;
    }
    this.channel = channel;
    const ready = () => {
      if (this.expired() || this.state.status === "live") return;
      if (this.state.recovering) return;
      clearTimeout(this.timer);
      clearTimeout(this.fallbackTimer);
      if(!this.relay)this.resumeKey=this.resumeRoom="";
      this.deadline = Infinity;
      window.addEventListener("offline", this.offline);
      window.addEventListener("online", this.online);
      if(this.state.peerId && this.identity){
        try{remember(this.state.peerId,this.identity,false,this.state.role,this.state.peerName)}
        catch{return this.end("Device trust could not be saved. Check site storage.")}
      }
      this.update({started:Date.now(),canCall:!!this.voiceLine()});
      if(this.host)window.remoq?.callState?.("off",!!this.voiceLine());
      this.update({
        secret: "",
        status: "live",
        liveInput: this.direct,
        message: this.direct
          ? "Live · mouse and keyboard enabled"
          : "Live · view only",
      });
      if (this.host && this.pc && !this.relay) this.monitorVideo(this.pc);
      if (this.host && (this.direct||this.relay)) this.sync();
      this.scheduleRoom();
      // Either endpoint can observe open first. Request the authoritative
      // state once the guest has installed its receiver as well.
      if (!this.host && !this.relay) this.send({kind:"permissions",backup:this.canBackUp()});
      // Once the authenticated transport is up, discovery is no longer needed.
      if (!this.attendedSocket) this.directory?.close();
      this.peer?.disconnect();
    };
    channel.onopen = ready;
    channel.onclose = () => {
      if(this.channel===channel && !this.lostDirect()) this.end("Disconnected.");
    };
    channel.onerror = () => {
      if(this.channel===channel && !this.lostDirect()) this.fail();
    };
    channel.onmessage = (e) => {
      if (this.expired() || typeof e.data !== "string" || e.data.length > 2048)
        return;
      try {
        if (channel !== this.channel) return;
        const m = JSON.parse(e.data);
        if(!this.host && m.kind==="pipeline"){
          this.relay?.pipeline(m.counts);
          return;
        }
        if(this.host && m.kind==="pause-ack" && this.paused && m.epoch===this.epoch){
          clearTimeout(this.pauseRetry);
          return;
        }
        if(m.kind==="instruction" && (!this.host || this.state.role==="Human") &&
           typeof m.text==="string" && m.text.length<=400 && ["live","paused"].includes(this.state.status)){
          if(this.host)window.remoq?.guestMessage?.(m.text);
          this.update({instruction:m.text});
          return;
        }
        if(m.kind==="agent-call"){
          if(this.state.role==="AI Agent" && !this.state.recovering &&
             ["live","paused"].includes(this.state.status))this.agentCall.receive(m.id,m.action);
          return;
        }
        if(m.kind==="voice"){
          const line=this.voiceLine();
          if(line && this.state.status==="live")this.voice.receive(m.action,line);
          return;
        }
        if(!this.host && m.kind==="prepare" && typeof m.slot==="string"){
          this.prepareRoom(m.slot);
          return;
        }
        if(!this.host && m.kind==="ack" && this.state.confirmed){
          const sent=this.receipts.get(m.seq);
          if(sent!==undefined){
            this.lastInputMs=Math.round(performance.now()-sent);
            if(Number.isFinite(m.injectMs) && m.injectMs>=0)this.lastInjectionMs=m.injectMs;
            this.receipts.delete(m.seq);
          }
          this.delivery.ack(m.seq);
          return;
        }
        if (m.kind==="leave" && !this.relay) {
          this.directBackup=false;
          return this.end("Peer disconnected.");
        }
        if (this.canBackUp() && !this.state.recovering) {
          if (this.host && m.kind==="permissions" && m.backup===true && !this.resumeKey) {
            this.resumeKey=random(32);
            this.resumeRoom=random(32);
            this.send({kind:"backup",key:this.resumeKey,slot:this.resumeRoom});
          } else if(!this.host && m.kind==="backup" && !this.resumeKey &&
                    typeof m.key==="string" && typeof m.slot==="string" &&
                    /^[a-f0-9]{64}$/.test(m.key) && /^[a-f0-9]{64}$/.test(m.slot)) {
            this.resumeKey=m.key;
            this.resumeRoom=m.slot;
            this.directBackup=true;
            this.send({kind:"backupReady"});
            return;
          } else if(this.host && m.kind==="backupReady" && this.resumeKey) {
            this.directBackup=true;
            return;
          }
        }
        if (this.host && m.kind === "permissions") {
          if (this.direct && !this.state.recovering) this.sync();
          return;
        }
        if (this.host && !this.relay && m.kind === "resync") {
          if (!this.state.recovering) this.suspend("guest WebRTC interrupted");
          this.recoveryTimer ??= window.setTimeout(() =>
            { if(!this.lostDirect()) this.end("WebRTC recovery timed out."); }, 90000);
          if (this.pc?.connectionState === "connected") this.sync();
          return;
        }
        if (this.state.recovering && this.host) {
          if (m.kind === "fresh" && (this.relay || (m.epoch === this.epoch &&
              this.pc?.connectionState === "connected"))) this.restored();
          return;
        }
        if (!this.host) {
          if (
            m.kind === "state" &&
            typeof m.paused === "boolean" &&
            typeof m.control === "boolean"
          ) {
            if (!this.relay && m.recovering) {
              if (!this.state.recovering) this.suspend("host WebRTC interrupted");
              this.epoch = m.epoch;
              if (m.paused) this.send({kind:"fresh",epoch:m.epoch});
              else this.waitForFrame(m.epoch);
              return;
            }
            this.retiring?.close(); this.retiring=undefined;
            const resuming=this.awaitingSync || this.state.recovering || this.state.status==="paused" || !this.state.confirmed;
            this.awaitingSync=false;
            this.paused=m.paused;
            if (this.state.recovering) this.restored();
            this.epoch = m.epoch;
            const confirmed=m.direct===true && Number.isSafeInteger(m.applied);
            if(this.state.confirmed && !confirmed)return this.end("Keyboard confirmation unavailable.");
            if(m.paused)this.voice.stop(false);
            const localMouse=m.localMouse===true && this.state.role==="AI Agent";
            if(confirmed && (resuming || m.paused || localMouse || this.state.localMouse)){
              this.receipts.clear();
              this.delivery.resume(m.applied,m.paused || localMouse);
            }
            this.update({
              hostBuild:typeof m.hostBuild==="string" && /^\d+\.\d+\.\d+ · (?:[0-9a-f]{7,40}|local)$/i.test(m.hostBuild) ? m.hostBuild : undefined,
              sourceSize:[m.sourceWidth,m.sourceHeight].every(n=>Number.isInteger(n)&&n>0&&n<=32768)
                ? m.sourceWidth+"×"+m.sourceHeight : undefined,
              confirmed,localMouse,liveInput: !m.paused && m.direct === true && !localMouse,
              control: m.control,
              status: m.paused ? "paused" : "live",
              message: m.paused
                ? "Host paused sharing."
                : localMouse ? "Host is using the mouse. Input will resume automatically." : m.direct
                  ? "Live · mouse and keyboard enabled"
                  : m.control
                    ? "Live · input requires approval"
                    : "Live · view only",
            });
            if(m.paused && m.confirmPause===true)this.send({kind:"pause-ack",epoch:m.epoch});
          }
          if (
            this.state.status === "live" &&
            m.kind === "result" &&
            typeof m.ok === "boolean"
          )
            this.update({
              message: m.ok ? "Input sent." : "Input denied or unavailable.",
            });
          return;
        }
        if (this.direct && m.kind === "input") {
          if (
            !this.paused && !this.state.localMouse &&
            this.state.status === "live" &&
            this.epoch === m.epoch &&
            m.event &&
            typeof m.event === "object"
          ) {
            if(m.seq!==undefined){
              this.receive(m.seq,m.event,m.epoch);
              return;
            }
            if (m.event.op==="glyph" && this.relay?.compactUpdates && typeof m.event.glyph==="string") {
              typeGlyph(m.event.glyph,event=>window.remoq?.input(event));
              this.relay.inputActivity();
              return;
            }
            window.remoq?.input(m.event);
            if (["key", "button", "wheel", "move"].includes(m.event.op))
              this.relay?.inputActivity(m.event.op !== "move");
          }
          return;
        }
        if (
          this.paused ||
          this.state.status !== "live" ||
          !this.token ||
          this.pending ||
          this.state.request
        )
          return;
        if (!this.canEnable()) return;
        clearTimeout(this.requestTimer);
        this.requestTimer = window.setTimeout(() => {
          if (this.state.request) void this.decide(false);
        }, 20000);
        if (
          m.kind === "point" &&
          [m.u, m.v].every((n) => Number.isFinite(n) && n >= 0 && n < 1)
        )
          this.update({
            request: {
              kind: "click",
              x: Math.floor(m.u * screen.width),
              y: Math.floor(m.v * screen.height),
            },
          });
        if (
          m.kind === "type" &&
          typeof m.text === "string" &&
          /^[ -~]{1,256}$/.test(m.text)
        )
          this.update({ request: { kind: "type", text: m.text } });
      } catch {
        this.end("Invalid message.");
      }
    };
    if (channel.readyState === "open") ready();
  }
  private send(data: object) {
    if (this.channel?.readyState === "open")
      this.channel.send(JSON.stringify(data));
  }
  ask(
    action:
      | { kind: "point"; u: number; v: number }
      | { kind: "type"; text: string },
  ) {
    if (!this.host && this.state.status === "live" && this.state.control) {
      this.send(action);
      this.update({ message: "Request sent for host approval." });
    }
  }
  canEnable() {
    const settings = this.state.stream?.getVideoTracks()[0]?.getSettings();
    return (
      !!this.credential &&
      (screen as Screen & { isExtended?: boolean }).isExtended === false &&
      settings?.displaySurface === "monitor" &&
      settings.width === screen.width &&
      settings.height === screen.height &&
      devicePixelRatio === 1
    );
  }
  async enable() {
    if (!this.canEnable()) return;
    const token = this.credential;
    if (
      !this.host ||
      this.state.status !== "live" ||
      this.pending ||
      this.expired()
    )
      return;
    this.pending = true;
    try {
      if (!(await this.native(token, { kind: "connect" }))) throw Error();
      if (this.expired() || this.paused) return;
      this.token = token;
      this.update({
        control: true,
        message: "Live · each input requires your approval",
      });
      this.send({ kind: "state", paused: false, control: true });
    } catch {
      if (!this.paused)
        this.update({
          message:
            "Input disabled. Check the local launcher and approval prompt.",
        });
    } finally {
      this.pending = false;
    }
  }
  private async native(token: string, action: object) {
    if (location.hostname !== "127.0.0.1" || !token) return false;
    this.action = new AbortController();
    this.inNative = true;
    try {
      return (
        await fetch("/action", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Remoq": token },
          body: JSON.stringify(action),
          signal: AbortSignal.any([
            this.action.signal,
            AbortSignal.timeout(45000),
          ]),
        })
      ).ok;
    } finally {
      this.inNative = false;
    }
  }
  async decide(allow: boolean) {
    const req = this.state.request;
    if (this.expired() || !this.host || !req || this.pending || this.paused)
      return;
    this.pending = true;
    this.update({ request: undefined });
    try {
      if (allow) {
        this.update({
          message:
            "Switch to the target window now. Confirmation in 3 seconds.",
        });
        const wait = new AbortController();
        this.action = wait;
        await new Promise<void>((resolve, reject) => {
          const t = setTimeout(resolve, 3000);
          wait.signal.onabort = () => {
            clearTimeout(t);
            reject();
          };
        });
      }
      const ok =
        allow &&
        !this.paused &&
        !this.expired() &&
        this.canEnable() &&
        (await this.native(this.token, req));
      this.update({
        message: ok ? "Input sent." : "Input denied or unavailable.",
      });
      this.send({ kind: "result", ok });
    } catch {
      if (!this.paused) this.send({ kind: "result", ok: false });
    } finally {
      this.pending = false;
    }
  }
  private applyMediaPause(){
    if (this.output) this.output.enabled = !this.paused;
    if (this.replacementTrack) this.replacementTrack.enabled = !this.paused;
    if(this.paused && this.repairSurface){
      const ctx=this.repairSurface;
      ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
    }
    this.state.stream
      ?.getVideoTracks()
      .forEach((t) => (t.enabled = !this.paused));
  }
  pause(desired=!this.paused) {
    if (
      !this.host ||
      !["live", "paused"].includes(this.state.status) ||
      this.expired()
    )
      return;
    if (this.state.recovering) {
      if(!desired)return;
      this.paused = true;
      this.applyMediaPause();
      window.remoq?.pause(true);
      if(this.pc?.connectionState==="connected" && !this.relay)this.sync();
      this.update({message:"Paused · will stay paused after reconnection."});
      return;
    }
    if(desired===this.paused){
      this.sync();
      return;
    }
    this.cancelStandby?.();
    this.voice.stop();
    this.paused = desired;
    if(!this.paused)this.scheduleRoom();
    this.epoch++;
    window.remoq?.pause(this.paused);
    if (this.paused) {
      if (this.inNative) {
        this.token = this.credential = "";
        this.update({ control: false });
      }
      this.action?.abort();
      clearTimeout(this.requestTimer);
    }
    this.applyMediaPause();
    this.update({
      status: this.paused ? "paused" : "live",
      request: undefined,
      message: this.paused
        ? "Paused · video blacked out"
        : this.direct
          ? "Live · mouse and keyboard enabled"
          : this.token
            ? "Live · input requires approval"
            : "Live · view only",
    });
    this.sync();
  }
  end(message = "Disconnected.") {
    clearTimeout(this.pauseRetry);
    this.agentCall.reset();
    this.voice.stop(false);
    const failure=this.delivery.failure();
    this.cancelStandby?.();
    clearTimeout(this.refreshRoom);
    this.retiring?.close();
    this.delivery.close();
    if(failure)message+=" "+failure;
    if (this.refusingCapture) message = unavailable;
    if (this.closed) return;
    this.trace.note("ended: " + (message === "Disconnected." ?
      this.host ? this.state.status === "request" ? "authorization_denied" : "host_ended" : "guest_ended"
      : message));
    clearTimeout(this.attemptTimer);
    this.closed = true;
    if (this.directBackup && !this.relay) {
      try {this.send({kind:"leave"});} catch { /* Local revocation always wins. */ }
    }
    this.directBackup=false;
    clearTimeout(this.monitorTimer);
    clearTimeout(this.fallbackTimer);
    this.joining?.close();
    this.joining=undefined;
    if (!this.attendedSocket || !this.relay) this.directory?.close();
    window.remoq?.end();
    document.removeEventListener("freeze", this.freeze);
    document.removeEventListener("visibilitychange", this.checkTime);
    window.removeEventListener("focus", this.checkTime);
    clearTimeout(this.timer);
    clearTimeout(this.relayTimer);
    clearTimeout(this.recoveryTimer);
    clearTimeout(this.retryTimer);
    window.removeEventListener("offline",this.offline);
    window.removeEventListener("online",this.online);
    this.resumeKey = this.resumeRoom = "";
    this.relay?.close(this.host ? this.state.status === "request" ? 4102 : 4100 : 4101);
    this.replacementTrack?.stop();
    this.repairSurface=undefined;
    this.output?.stop();
    this.state.stream?.getTracks().forEach((t) => t.stop());
    this.channel?.close();
    this.pc?.close();
    this.peer?.destroy();
    this.config = {};
    this.action?.abort();
    clearTimeout(this.requestTimer);
    if (this.credential)
      void fetch("/action", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Remoq": this.credential,
        },
        body: '{"kind":"stop"}',
        keepalive: true,
      }).catch(() => {});
    this.token = "";
    this.ticket=this.room=this.identity=this.state.secret="";
    this.credential = "";
    this.offer = "";
    this.emit({
      id: "",
      secret: "",
      role: this.state.role,
      status: "closed",
      message,
      control: false,
    });
  }
}
