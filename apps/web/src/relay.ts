import {MotionEncoder, MotionDecoder} from "./motion";
import { damage, fills, drawFills } from "./damage";
import { ImagePacing } from "./image-pacing";
import {openTransport,CompatibilityConnection,type Connection} from "./transport";
// Only encrypted packets travel through the compatibility relay. The room is
// random per attempt. Each endpoint contributes fresh entropy to the traffic
// keys and uses a separate key per direction, with ordered records.
const bytes = new TextEncoder();
const text = new TextDecoder("utf-8", { fatal: true });
import {service,compatibility} from "./registry";
const fixture=import.meta.env.VITE_RELAY_URL || "";
const relayUrl = () => compatibility ? compatibility+"/relay" : service ? service+"/relay" :
  /^ws:\/\/127\.0\.0\.1:\d+\/api\/relay$/.test(fixture) ? fixture : "";
const challenge = () => crypto.getRandomValues(new Uint8Array(32));
function iv(counter: number) {
  const result = new Uint8Array(12);
  new DataView(result.buffer).setUint32(8, counter);
  return result;
}
export type Link = Pick<RTCDataChannel, "label" | "readyState" | "bufferedAmount" | "close" |
  "onopen" | "onmessage" | "onerror" | "onclose"> & {send: (value: string) => void};

export class Relay {
  readonly label = "remoq";
  readyState: RTCDataChannelState = "connecting";
  onopen: Link["onopen"] = null;
  onmessage: Link["onmessage"] = null;
  onclose: Link["onclose"] = null;
  onerror: Link["onerror"] = null;
  private socket?: Connection;
  private local = challenge();
  private readKey?: CryptoKey;
  private writeKey?: CryptoKey;
  private received = 0;
  private sent = 0;
  private pending = 0;
  private queue = Promise.resolve();
  telemetry = false;
  adaptive = false;
  economical = false;
  webp = false;
  patches = false;
  compactUpdates = false;
  detail = false;
  roomRecovery = false;
  motion = false;
  vp9 = false;
  private motionEncoder = new MotionEncoder();
  private motionDecoder = new MotionDecoder();
  private motionFrames=0;
  private resetImage=false;
  private waitingForImage=false;
  private refreshDeadline?:number;
  private imageFallback=false;
  onImageFallback?:()=>void;
  private drained?:()=>void;
  private displayHz = 120;
  private flightWindow() {
    if (!this.patches) return 96;
    if (!this.compactUpdates) return 12;
    const transit = Number.isFinite(this.baseDelay) ? this.baseDelay : 500;
    // Allow one bandwidth-delay product plus jitter. Bound memory and
    // reduce the window if the viewer falls behind.
    return Math.min(96, Math.max(4,Math.ceil(
      this.displayHz * (transit+60) / 1000 * (1-0.75*this.pressure))));
  }
  private hasBase = false;
  private readonly changes: Uint8Array<ArrayBuffer>[] = [];
  private pacing = new ImagePacing();
  private wake?: () => void;
  inputActivity(priority = true) {
    if (!this.economical || !this.host) return;
    this.pacing.input(performance.now(), priority);
    this.wake?.();
  }
  private async waitForImage(size?:number) {
    while (this.readyState === "open") {
      const wait = this.pacing.delay(performance.now(), this.patches, size);
      if (wait <= 0) return;
      await new Promise<void>(resolve => {
        const done = () => {
          clearTimeout(timer);
          this.wake = undefined;
          resolve();
        };
        const timer = window.setTimeout(done, wait);
        // Input interrupts idle sampling only. Recheck debt before reading.
        this.wake = done;
      });
    }
  }
  get polling() {
    return this.socket instanceof CompatibilityConnection && this.socket.polling;
  }
  // Track only timestamps. Never queue old images while waiting for a slow viewer.
  private outstanding: number[] = [];
  private baseDelay = Infinity;
  private pressure = 0;
  private pendingImage?: Uint8Array<ArrayBuffer>;
  private decoding = false;
  private ackCount = 0;
  private decodeDelay?: number;
  private feedback(count:number, skipped:number) {
    if (!count || count > this.outstanding.length) throw Error("Invalid feedback");
    const delay = performance.now() - this.outstanding.splice(0,count)[count-1];
    this.decodeDelay = Math.round(delay);
    this.drained?.();
    this.baseDelay = Math.min(delay, this.baseDelay*1.002);
    const late = delay - this.baseDelay > Math.max(45,this.baseDelay*0.25);
    if (late || skipped) this.pressure = Math.min(1,this.pressure+0.12);
    else this.pressure = Math.max(0,this.pressure-0.04);
  }
  firstFrame?: () => void;
  private canvas = document.createElement("canvas");
  private writer?:WritableStreamDefaultWriter<VideoFrame>;
  private dimensions="";
  private reader?: ReadableStreamDefaultReader<VideoFrame>;
  private heartbeat?: number;
  private last = performance.now();
  private retries = 0;
  private stream?: MediaStream;
  private deadline = Date.now() + 20000;
  private backlog = 0;
  private lastVideo = -Infinity;
  private spacing = 0;
  private frames = 0;
  private skipped = 0;
  private lastSubmit=0;
  private readCount=0;
  private clean=0;
  private sourceWidth=0;
  private sourceHeight=0;
  private captureWait=0;
  private maxSubmitGap=0;
  private submitted=0;
  private patchesSent=0;
  private keysSent=0;
  private oldestQueueMs=0;
  private queuedAt=new WeakMap<Uint8Array,number>();
  private remotePipeline?:{at:number;counts:number[]};
  private imageWait=0;
  private drainWait=0;

  private traffic = 0;
  private encryptedSent=0;
  private encryptedReceived=0;
  private processingMs=0;
  private sample = performance.now();
  private rtt?: number;
  measurements() {
    const now = performance.now(), seconds = (now-this.sample)/1000;
    const values = [this.polling?"Encrypted HTTPS relay":"Encrypted WebSocket relay",
      (this.frames/Math.max(seconds,0.001)).toFixed(1) + (this.host ? " fps encoded" : " fps decoded"),
      Math.round(this.traffic * 8/Math.max(seconds,0.001)/1000) + " kbps video",
      this.rtt === undefined ? "RTT unavailable" : this.rtt + " ms round trip"];
    if (this.economical) values.push("Low data · unchanged images skipped");
    values.push(this.encryptedSent+" B encrypted sent",this.encryptedReceived+" B encrypted received");
    if(this.frames)values.push((this.processingMs/this.frames).toFixed(1)+(this.host?" ms average encode":" ms average decode and submit"));
    if(this.imageFallback) values.push("Motion decoder unavailable · still-image updates");
    if(this.motionFrames) values.push(this.motionFrames+(this.vp9?" VP9":" VP8")+" motion frames");

    if(this.host){
      values.push((this.readCount/Math.max(.001,seconds)).toFixed(1)+" fps read from capture",
        Math.round(this.imageWait)+" ms image pacing wait",Math.round(this.drainWait)+" ms viewer backpressure");

    } else {
      values.push(this.skipped + " superseded frames", (this.changes.length+Number(!!this.pendingImage))+" queued updates");
      if(this.lastSubmit)values.push(Math.round(now-this.lastSubmit)+" ms since last submitted frame");
    }
    if(!this.host){
      values.push(Math.round(this.oldestQueueMs)+" ms max receiver queue wait",
        this.submitted+" frames submitted",Math.round(this.maxSubmitGap)+" ms longest submission gap incl idle");
      this.submitted=this.maxSubmitGap=0;
      this.oldestQueueMs=0;
      const sample=this.remotePipeline;
      if(sample && now-sample.at<5000){
        const [ms,read,clean,encoded,motion,keys,patches,pace,drain,processing,retries,sourceW,sourceH,wait,oversize]=sample.counts;
        values.push(read+" capture reads in "+ms+" ms",clean+" unchanged reads",
          encoded+" encoded / "+motion+" motion / "+keys+" keys / "+patches+" patches",
          pace+" ms sender pacing",drain+" ms sender backpressure",
          processing+" ms sender processing total",retries+" encoder restarts this transport",
          sourceW+" × "+sourceH+" source pixels",wait+" ms waiting on source",
          oversize+" oversized codec packets this transport");
        if(sample.counts.length===18)values.push(
          sample.counts[15]+" encoder timeouts / "+sample.counts[16]+" exceptions / "+sample.counts[17]+" rate drops this transport");
        this.remotePipeline=undefined;
      }
    }
    if(this.host && this.roomSocket && this.readyState==="open"){
      // Send numeric diagnostics only, inside the existing approved link.
      this.send(JSON.stringify({kind:"pipeline",counts:[Math.round(seconds*1000),
        this.readCount,this.clean,this.frames,this.motionFrames,this.keysSent,this.patchesSent,
        Math.round(this.imageWait),Math.round(this.drainWait),Math.round(this.processingMs),
        this.motionEncoder.restarts,this.sourceWidth,this.sourceHeight,
        Math.round(this.captureWait),this.motionEncoder.oversize,
        this.motionEncoder.timeouts,this.motionEncoder.rejected,this.motionEncoder.dropped]}));
      this.captureWait=0;
      this.clean=this.patchesSent=this.keysSent=0;
    }
    this.motionFrames=this.processingMs=0;
    this.imageWait=this.drainWait=this.readCount=0;
    if (this.host && this.decodeDelay !== undefined) values.push(this.decodeDelay + " ms viewer feedback");
    if (!this.host && this.dimensions) values.push(this.dimensions);
    this.frames = this.traffic = this.skipped = 0;
    this.sample = now;
    return values;
  }
  pipeline(counts:unknown){
    if(!this.host && Array.isArray(counts) && (counts.length===15 || counts.length===18) &&
        counts.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=86400000))
      this.remotePipeline={at:performance.now(),counts};
  }
  get bufferedAmount() { return this.pending + (this.socket?.bufferedAmount ?? 0); }
  constructor(
    private host: boolean,
    private room: string,
    private secret: string,
    private announce: () => void,
    private authenticated: () => void,
    private message: (value: string) => void,
    private lost: (reason: string, retry: boolean) => void,
    private ticket="",
    private roomSocket?:Connection,
  ) {}

  connect() {
    if (this.readyState === "closed") return;
    const socket = this.socket = this.roomSocket ?? openTransport(relayUrl(),!!compatibility);
    socket.binaryType = "arraybuffer";
    socket.onopen = () => socket.send((this.host ? "h" : "g") + this.room + this.ticket);
    const notify = this.roomSocket?.onclose;
    socket.onclose = e => {
      notify?.call(socket as WebSocket,e);
      if (this.readyState === "closed") return;
      if (this.roomSocket && [1000,1001,1005,1006,1011,1012,1013,4003].includes(e.code))
        return this.fail("Room transport interrupted ("+e.code+").",true);
      if (this.roomSocket && [4100,4101,4102].includes(e.code))
        return this.fail(e.code===4100?"Host ended sharing.":e.code===4101?"Guest disconnected.":"Authorization denied.");
      if (this.roomSocket) return this.fail(e.code===4002 ? "Room capacity reached (4002)." : e.code===4001 ? "Room timed out (4001). Reconnect for a new approval." : "Room closed ("+e.code+"). Request approval again using the same ID.");
      if (this.host && e.code === 4004 && this.retries++ < 6 && Date.now() < this.deadline) {
        setTimeout(() => this.connect(), 400 + Math.random() * 750);
        return;
      }
      if (e.code === 4100) return this.fail("Host ended sharing.");
      if (e.code === 4101) return this.fail("Guest disconnected.");
      if (e.code === 4102) return this.fail("Authorization denied.");
      this.fail(e.code === 4002 ? "Relay capacity reached." :
        e.code === 1006 ? "Network lost." : "Relay server closed (" + e.code + ").",
        ![1008,1009].includes(e.code));
    };
    let incoming = Promise.resolve();
    let paired = false;
    socket.onmessage = ({data}) => {
      if (paired && this.roomSocket && this.host && typeof data==="string" && /^pace:[0-9]{1,2}$/.test(data)) {
        this.pacing.setRate(performance.now(),Number(data.slice(5)));
        this.wake?.();
        return;
      }
      if (!paired && data === "ready" && !this.host) { this.announce(); return; }
      if (!paired && data === "paired") {
        paired = true;
        if (this.roomSocket) socket.send(Uint8Array.of(5,...this.local));
        else socket.send(this.local);
        return;
      }
      if (!paired || !(data instanceof ArrayBuffer) || ++this.backlog > 128)
        return this.fail("Invalid relay packet.");
      incoming = incoming.then(async () => {
        if (this.readyState !== "closed") await this.receive(this.roomSocket ? data.slice(1) : data);
        this.backlog--;
      }).catch(() => this.fail("Relay authentication or decoding failed."));
    };
    if (this.roomSocket) socket.send(JSON.stringify({action:"ready",flow:this.host}));
  }

  private async receive(packet: ArrayBuffer) {
    if (!this.readKey) {
      if (packet.byteLength !== 32) throw Error();
      const salt = new Uint8Array(64);
      salt.set(this.local, this.host ? 0 : 32);
      salt.set(new Uint8Array(packet), this.host ? 32 : 0);
      const key = await crypto.subtle.importKey("raw", bytes.encode(this.secret), "HKDF", false, ["deriveKey"]);
      this.secret = "";
      const derive = (host: boolean) => crypto.subtle.deriveKey({
        name: "HKDF", hash: "SHA-256", salt,
        info: bytes.encode("remoq-wss-1/" + this.room + (host ? "/host" : "/guest")),
      }, key, {name:"AES-GCM", length:256}, false, [host === this.host ? "encrypt" : "decrypt"]);
      [this.readKey, this.writeKey] = await Promise.all([derive(!this.host), derive(this.host)]);
      if (this.readyState !== "closed") this.authenticated();
      return;
    }
    this.encryptedReceived+=packet.byteLength;
    const plain = new Uint8Array(await crypto.subtle.decrypt(
      {name:"AES-GCM",iv:iv(this.received++)}, this.readKey, packet));
    if (this.readyState === "closed") return;
    this.last = performance.now();
    if (plain[0] === 4 && plain.length === 3 && this.host && this.adaptive)
      return this.feedback(plain[1],plain[2]);
    if (plain[0] === 2 && plain.length === 9) return this.enqueue(plain.subarray(1),3);
    if (plain[0] === 3 && plain.length === 9) {
      this.rtt = Math.round(performance.now()-new DataView(plain.buffer).getFloat64(1));
      return;
    }
    if (plain[0] === 0 && plain.length <= 8193) {
      const value = text.decode(plain.subarray(1));
      // Only negotiated, authenticated VP9 peers understand the repair
      // exchange. It changes the video codec, never the control grant.
      if(this.readyState==="open" && this.patches && this.vp9){
        if(this.host && this.motion && value==='{"kind":"repair-image"}'){
          this.resetImage=true;
          this.wake?.();
          return;
        }
        if(!this.host && this.waitingForImage && value==='{"kind":"image-reset"}'){
          this.waitingForImage=false;
          this.hasBase=false;
          return;
        }
      }
      if (this.readyState !== "open") this.message(value);
      else if (value) this.onmessage?.call(this as unknown as RTCDataChannel, new MessageEvent("message",{data:value}));
      return;
    }
    if (plain[0] !== 1 || this.host || !this.stream) throw Error();
    if(this.retired)return;
    this.queuedAt.set(plain,performance.now());
    if(this.waitingForImage){
      this.skipped++;
      this.enqueue(Uint8Array.of(1,1),4);
      return;
    }
    // Decrypt in order, but never hold up heartbeats and state behind JPEG decode.
    // Incremental updates depend on every prior region. Keep these ordered
    // and bounded separately from the latest-only full-screen decoder.
    if (this.patches && this.pendingImage && this.motion && plain[1]===2) {
      // A motion keyframe replaces both the display and the codec reference.
      // A full still only replaces the display, so never skip deltas for it.
      this.skipped+=this.changes.length;
      this.ackCount+=this.changes.length;
      this.changes.length=0;
    } else if (this.patches && this.pendingImage) {
      if (this.changes.length >= (this.compactUpdates ? 96 : 12)) throw Error("Too many updates");
      this.changes.push(plain);
      return;
    }
    if (this.pendingImage) this.skipped++;
    this.pendingImage = plain;
    this.ackCount++;
    if (!this.decoding) void this.drawLatest().catch(() => this.fail("Video decode failed."));
  }
  private nativeDecode=typeof ImageDecoder!=="undefined";
  private async decode(data:Uint8Array<ArrayBuffer>):Promise<VideoFrame|ImageBitmap>{
    const type = this.webp && data[0] === 0x52 && data[1] === 0x49 ? "image/webp" : "image/jpeg";
    if(this.writer && this.nativeDecode){
      let decoder:ImageDecoder|undefined;
      try{
        decoder=new ImageDecoder({type,data,preferAnimation:false});
        return (await decoder.decode({frameIndex:0})).image;
      }catch{
        this.nativeDecode=false;
      }finally{decoder?.close()}
    }
    return createImageBitmap(new Blob([data],{type}));
  }
  private async drawLatest() {
    this.decoding = true;
    while (this.pendingImage && this.readyState === "open") {
      const plain = this.pendingImage;
      this.pendingImage = this.changes.shift();
      const count = this.ackCount;
      this.ackCount = this.pendingImage ? 1 : 0;
      const started=performance.now();
      this.oldestQueueMs=Math.max(this.oldestQueueMs,started-(this.queuedAt.get(plain)??started));
      const resize=this.detail && this.compactUpdates && plain[1]===4;
      const region = this.patches && (plain[1] === 0 || resize);
      if (region && (!this.hasBase || plain.length < 8)) throw Error("Missing base");
      const paint = this.compactUpdates && plain[1] === 1;
      if (paint && !this.hasBase) throw Error("Missing reference");
      const video=this.motion && (plain[1]===2 || plain[1]===3);
      let bitmap:VideoFrame|ImageBitmap|undefined;
      if(video){
        try{bitmap=await this.motionDecoder.decode(plain.subarray(1),this.vp9)}
        catch(error){
          if(!this.vp9 || !this.patches || !this.adaptive || this.readyState!=="open")throw error;
          // All pending patches reference the failed picture. Acknowledge
          // them as skipped so a full flight window cannot deadlock repair.
          const lost=count+this.ackCount+this.changes.length;
          this.pendingImage=undefined;
          this.changes.length=this.ackCount=0;
          this.skipped+=lost;
          this.motionDecoder.close();
          this.motion=false;
          this.waitingForImage=this.imageFallback=true;
          this.onImageFallback?.();
          this.enqueue(Uint8Array.of(lost,lost),4);
          this.send('{"kind":"repair-image"}');
          this.refreshDeadline=window.setTimeout(()=>this.fail("Image refresh timed out.",true),8000);
          break;
        }
      }else if(!paint) bitmap=await this.decode(plain.subarray(region ? 6 : 1));
      if(video) this.motionFrames++;
      try {
        if (this.retired || this.socket?.readyState !== WebSocket.OPEN) return;
        if (!bitmap) drawFills(this.canvas,plain.subarray(2));
        else {
          const width="displayWidth" in bitmap?bitmap.displayWidth:bitmap.width;
          const height="displayHeight" in bitmap?bitmap.displayHeight:bitmap.height;
          if (this.patches) {
            const x = region ? (plain[2]<<8)|plain[3] : 0;
            const y = region ? (plain[4]<<8)|plain[5] : 0;
            const bound=this.detail?1920:1440;
            if(width>bound || height>bound || width*height>2073600)throw Error("Invalid image");
            if(resize){
              // The first strip carries the output dimensions instead of x/y.
              if(!x || !y || x>1920 || y>1920 || x*y>2073600 || width!==x || height>y)
                throw Error("Invalid detail grid");
              const prior=document.createElement("canvas");
              prior.width=this.canvas.width;
              prior.height=this.canvas.height;
              prior.getContext("2d")!.drawImage(this.canvas,0,0);
              this.canvas.width=x;
              this.canvas.height=y;
              this.canvas.getContext("2d")!.drawImage(prior,0,0,x,y);
            }
            if (!region) {
              if (this.canvas.width !== width) this.canvas.width = width;
              if (this.canvas.height !== height) this.canvas.height = height;
              this.hasBase = true;
            }
            if (!resize && (x+width > this.canvas.width || y+height > this.canvas.height))
              throw Error("Update outside display");
            this.canvas.getContext("2d")!.drawImage(bitmap,resize?0:x,resize?0:y);
          }
          this.dimensions=this.patches ? this.canvas.width+" × "+this.canvas.height : width+" × "+height;
        }
        // Apply every dependent delta in order, but skip presenting intermediate
        // canvases during catch-up. Keep the first frame and bound visual gaps.
        const omit=this.writer && this.patches && this.pendingImage && this.lastSubmit &&
          performance.now()-this.lastSubmit<32;
        if(omit)this.skipped++;
        else if(this.writer){
          // Submit the decoded image directly. Waiting here keeps at most
          // one pending image while input and heartbeats continue to drain.
          // Keep the canvas reference for subsequent patches. A decoded
          // motion frame is already complete, so avoid reading it back from
          // the canvas and converting it a second time for presentation.
          const source=video && bitmap ? bitmap : this.patches ? this.canvas : bitmap!;
          const frame=new VideoFrame(source,{timestamp:Math.round(performance.now()*1000)});
          try{await this.writer.write(frame)}
          finally{frame.close()}
        }else if(!this.patches && bitmap){
          const width="displayWidth" in bitmap?bitmap.displayWidth:bitmap.width;
          const height="displayHeight" in bitmap?bitmap.displayHeight:bitmap.height;
          if (this.canvas.width !== width || this.canvas.height !== height) {
            this.canvas.width = width;
            this.canvas.height = height;
          }
          this.canvas.getContext("2d")!.drawImage(bitmap,0,0);
        }
        if(this.socket?.readyState!==WebSocket.OPEN)return;
        if(!omit){
          const now=performance.now();
          if(this.lastSubmit)this.maxSubmitGap=Math.max(this.maxSubmitGap,now-this.lastSubmit);
          this.submitted++;
          this.lastSubmit=now;
        }
        clearTimeout(this.refreshDeadline);
        this.processingMs+=performance.now()-started;
        this.frames++;
        this.traffic += plain.length;
        this.firstFrame?.();
        this.firstFrame = undefined;
        if (this.adaptive) this.enqueue(Uint8Array.of(count,omit ? count : count-1),4);
      } finally { bitmap?.close(); }
    }
    this.decoding = false;
  }
  private enqueue(data: Uint8Array, type: number) {
    if (this.readyState === "closed" || !this.writeKey) return;
    if (this.pending > 512 * 1024) return this.fail("Relay congested.");
    const block = new Uint8Array(1 + data.length);
    block[0] = type;
    block.set(data, 1);
    this.pending += block.length;
    this.queue = this.queue.then(async () => {
      if (this.readyState === "closed") return;
      const result = await crypto.subtle.encrypt({name:"AES-GCM",iv:iv(this.sent++)},this.writeKey!,block);
      this.pending -= block.length;
      if (this.socket?.readyState === WebSocket.OPEN){
        if(this.roomSocket) {
          const event = new Uint8Array(result.byteLength+1);
          event[0]=type;
          event.set(new Uint8Array(result),1);
          this.socket.send(event);
        } else this.socket.send(result);
        this.encryptedSent+=result.byteLength;
      }
    }).catch(() => this.fail("Encrypted send failed."));
  }
  confirmRecovery() {
    // The encrypted host response must precede the live transition and first frame.
    this.queue = this.queue.then(()=>{
      if(this.readyState!=="closed" && this.roomSocket?.readyState===1)
        this.roomSocket.send(JSON.stringify({action:"approve"}));
    }).catch(()=>this.fail("Recovery interrupted.",true));
  }
  send(value: string) { this.enqueue(bytes.encode(value), 0); }

  // Keep the video element attached across planned replacements. A frame
  // written to an unattached generator can disappear on a static desktop.
  adoptOutput(previous:Relay) {
    if(!this.hasBase || !previous.stream || previous.readyState!=="open")return false;
    this.stream?.getTracks().forEach(t=>t.stop());
    void this.writer?.abort().catch(()=>{});
    this.stream=previous.stream;
    this.writer=previous.writer;
    previous.stream=previous.writer=undefined;
    previous.retired=true;
    if(this.writer){
      const frame=new VideoFrame(this.canvas,{timestamp:Math.round(performance.now()*1000)});
      void this.writer.write(frame).catch(()=>this.fail("Display handoff failed.",true));
      frame.close();
    } else {
      const source=this.canvas;
      this.canvas=previous.canvas;
      if(this.canvas.width!==source.width)this.canvas.width=source.width;
      if(this.canvas.height!==source.height)this.canvas.height=source.height;
      this.canvas.getContext("2d")!.drawImage(source,0,0);
    }
    return true;
  }
  private retired=false;
  open() {
    if (this.readyState !== "connecting") throw Error();
    this.readyState = "open";
    this.last = performance.now();
    this.heartbeat = window.setInterval(() => {
      if (performance.now() - this.last > (this.telemetry ? 8000 : 20000)) this.fail("Relay stopped responding.",true);
      else if (!this.telemetry) this.send("");
      else {
        const ping = new Uint8Array(8);
        new DataView(ping.buffer).setFloat64(0,performance.now());
        this.enqueue(ping,2);
      }
    }, 2000);
    if (!this.host) {
      const Generator=(window as unknown as {
        MediaStreamTrackGenerator?:new(init:{kind:"video"})=>MediaStreamTrack & {writable:WritableStream<VideoFrame>}
      }).MediaStreamTrackGenerator;
      if(Generator && typeof VideoFrame!=="undefined"){
        const output=new Generator({kind:"video"});
        this.writer=output.writable.getWriter();
        this.stream=new MediaStream([output]);
      }else{
        this.canvas.width = this.canvas.height = 1;
        this.stream = this.canvas.captureStream();
      }
    }
    return this.stream;
  }

  async video(track: MediaStreamTrack, permitted: () => boolean, epoch: () => number) {
    const Processor = (window as unknown as {
      MediaStreamTrackProcessor: new(init:{track:MediaStreamTrack,maxBufferSize:number})=>{readable:ReadableStream<VideoFrame>}
    }).MediaStreamTrackProcessor;
    const reader = this.reader = new Processor({track,maxBufferSize:1}).readable.getReader();
    this.displayHz = Math.max(120,track.getSettings().frameRate || 0);
    const canvas = new OffscreenCanvas(1,1);
    const context = canvas.getContext("2d",{willReadFrequently:this.patches})!;
    const crop = new OffscreenCanvas(1,1);
    let base: Uint32Array | undefined;
    let baseWidth = 0;
    let fit = 1;
    let unchangedSince=0, refined=false, motionDirty=false;
    let detailScale=0, nextRow=-1, costlyUntil=0;
    let previous: Uint8Array | undefined;
    // The processor retains only the newest frame. Pace the image path alone,
    // never input, stop, authentication or feedback records.
    const light = this.economical;
    // Use WebP for the bandwidth-constrained route when the guest supports it.
    // Keep JPEG for fast paths and encoders without native WebP support.
    let compact = light && this.webp;
    capture: while (this.readyState === "open") {
      // Wait before reading. The processor retains the latest frame, even if
      // the display stops changing during the pacing interval.
      const began=performance.now();
      const wait = this.spacing - (performance.now() - this.lastVideo);
      if (light) await this.waitForImage();
      else if (wait > 0) await new Promise(resolve => setTimeout(resolve,wait));
      const draining=performance.now();
      this.imageWait+=draining-began;
      // Keep the latest source frame in the processor until the link drains.
      while (this.readyState === "open" && permitted() &&
             (this.bufferedAmount > 128*1024 || this.outstanding.length >= this.flightWindow() ||
              (this.outstanding.length && performance.now()-this.outstanding[0] >
                (Number.isFinite(this.baseDelay) ? this.baseDelay+120 : 800)))) {
        if (this.outstanding.length && performance.now()-this.outstanding[0] > 10000)
          return this.fail("Viewer stopped decoding frames.", true);
        this.pressure = Math.min(1,this.pressure+0.03);
        await new Promise<void>(resolve=>{
          const done=()=>{clearTimeout(timer); this.drained=undefined; resolve();};
          const timer=setTimeout(done,12);
          this.drained=done;
        });
      }
      if (this.readyState !== "open") return;
      this.drainWait+=performance.now()-draining;
      const generation = epoch();
      const readStarted=performance.now();
      const {done, value: frame} = await reader.read();
      this.captureWait+=performance.now()-readStarted;
      if (done) return this.fail("Relay video ended.");
      try {
        if (!permitted() || generation !== epoch()) { this.motionEncoder.reset(); base = previous = undefined; continue; }
        if(this.resetImage){
          // This is a frame boundary. Older packets have already been queued.
          this.motion=false;
          this.motionEncoder.close();
          this.imageFallback=true;
          this.resetImage=false;
          base=previous=undefined;
          this.send('{"kind":"image-reset"}');
        }
        const now = performance.now();
        this.sourceWidth=frame.displayWidth;
        this.sourceHeight=frame.displayHeight;
        this.readCount++;
        const still = now - this.lastVideo > 350;
        this.lastVideo = now;
        let source = canvas;
        let pixels: Uint32Array | undefined;
        let region: ReturnType<typeof damage>;
        const encode = async (quality: number) => {
          if (compact) {
            const result = await source.convertToBlob({type:"image/webp",quality}).catch(() => null);
            if (result?.type === "image/webp") return result;
            compact = false;
          }
          return source.convertToBlob({type:"image/jpeg",quality});
        };
        // Pause invalidates the reference frame. A fresh image should not
        // inherit the downscale chosen for a busy scene before the pause.
        if(!base && this.patches)fit=1;
        let scale = still ? 1 : Math.min(fit, 1 - Math.round(this.pressure*4)*0.1);
        if (light) scale = Math.min(fit, 1440 / Math.max(frame.displayWidth, frame.displayHeight));
        const normal=scale;
        if(!base){detailScale=0;nextRow=-1;refined=false;unchangedSince=0;motionDirty=false}
        if(detailScale)scale=detailScale;
        let blob: Blob;
        let paint: Uint8Array<ArrayBuffer> | undefined;
        let dense=false;
        let restoring=false;
        for (;;) {
          // Round down on the detail grid so odd aspect ratios stay
          // inside the negotiated pixel budget after scaling.
          const round=restoring || detailScale ? Math.floor : Math.round;
          const width = Math.max(1, round(frame.displayWidth * scale));
          const height = Math.max(1, round(frame.displayHeight * scale));
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          if(detailScale && (width!==baseWidth || width*height!==base?.length)){
            detailScale=0;nextRow=-1;refined=false;scale=normal;
            continue;
          }
          context.drawImage(frame,0,0,width,height);
          source = canvas;
          region = undefined;
          if (this.patches) {
            pixels = new Uint32Array(context.getImageData(0,0,width,height).data.buffer);
            if (base && baseWidth === width && pixels.length === base.length) {
              region = damage(base,pixels,width);
              const full=Math.min(1,(this.detail?1920:1440)/Math.max(frame.displayWidth,frame.displayHeight),
                Math.sqrt(2073600/(frame.displayWidth*frame.displayHeight)));
              // A blinking caret or small animated status should not keep
              // the entire document at the previous video's reduced size.
              const tiny=region && region.w*region.h<=width*height/256;
              if(!region || tiny)unchangedSince ||= now;
              else unchangedSince=0;
              if(tiny && light && this.detail && !detailScale && scale<full && now-unchangedSince>=300){
                refined=restoring=true;
                scale=full;
                continue;
              }
              if (!region) {
                this.clean++;
                if(light && !refined && scale<full && now-unchangedSince>=300){
                  refined=true;
                  restoring=this.detail;
                  scale=full;
                  continue;
                }
                if(nextRow>=0)restoring=true;
                if(!restoring){
                  // Even a full-size motion frame may have lost text detail.
                  // Replace it once with a still, within the same byte budget.
                  if(light && scale>=full && motionDirty && !refined && now-unchangedSince>=300){
                    refined=true;
                    const limit=Math.min(42000,this.pacing.motionBitrate/4);
                    blob=await encode(0.88);
                    if(blob.size>limit && compact)blob=await encode(0.68);
                    if(blob.size<=limit){
                      this.motionEncoder.reset();
                      break;
                    }
                    restoring=this.detail;
                  }
                  if(!restoring){
                    this.pacing.record(now,0);
                    continue capture;
                  }
                }
              }else{
                // A large scene change returns to motion coding immediately.
                // Keep the larger grid for caret, pointer and typing updates.
                if(detailScale && (region.w*region.h>width*height/5 || (now<costlyUntil && region.w*region.h>width*height/32))){
                  detailScale=0;nextRow=-1;refined=false;scale=normal;
                  unchangedSince=0;
                  continue;
                }
                refined=false;
                if(tiny && nextRow>=0 && region.y>=nextRow) {
                  // All modified rows are still scheduled for a fresh strip.
                  restoring=true;
                  region=undefined;
                }else{
                  if (this.compactUpdates) {
                    paint = fills(base,pixels,width,region);
                    if (paint) break;
                  }
                  const {x,y,w,h} = region;
                  // Large moving areas benefit from inter-frame prediction. Tiny
                  // edits still use exact fills or sharp cropped images.
                  if (this.motion && (w*h > width*height*0.25 ||
                      (!detailScale && now<costlyUntil && w*h>width*height/32))) {
                    paint=await this.motionEncoder.encode(canvas, light ? this.pacing.motionBitrate : undefined,this.vp9,w*h>width*height/4);
                    if (paint) { this.motionFrames++; break; }
                    if (this.motionEncoder.skipped) continue capture;
                  }
                  if (w*h < width*height*0.75) {
                    if (crop.width!==w) crop.width=w;
                    if (crop.height!==h) crop.height=h;
                    crop.getContext("2d")!.drawImage(canvas,x,y,w,h,0,0,w,h);
                    source=crop;
                  } else region=undefined;
                }
              }
            }
          }
          if(restoring){
            // Send only one current strip per pacing opportunity. No queued
            // whole-screen burst and no stale tile replay after input.
            const row=Math.max(0,nextRow);
            let rows=Math.min(256,height-row);
            const budget=Math.min(16000,this.pacing.motionBitrate/8);

            for(;;){
              crop.width=width;crop.height=rows;
              crop.getContext("2d")!.drawImage(canvas,0,row,width,rows,0,0,width,rows);
              source=crop;
              blob=await encode(0.86);
              if(blob.size<=budget || rows===1)break;
              rows=Math.max(1,Math.floor(rows/2));
            }
            if(blob.size>41995){this.pacing.record(now,0);continue capture}
            const bytes=new Uint8Array(await blob.arrayBuffer());
            paint=new Uint8Array(bytes.length+5);
            if(nextRow<0){
              paint.set([4,width>>8,width&255,height>>8,height&255]);
              this.motionEncoder.reset();
            }else paint.set([0,0,0,row>>8,row&255]);
            paint.set(bytes,5);
            detailScale=scale;
            nextRow=row+rows<height?row+rows:-1;
            motionDirty=false;
            break;
          }
          blob = await encode(region ? 0.82 : light ? 0.68 : still ? 0.9 : 0.76 - 0.24*this.pressure);
          // A narrow moving band can consume seconds of relay credit even
          // though it covers less than a quarter of the screen. Switch on
          // measured cost, then avoid encoding the same crop twice per frame.
          if(now>=costlyUntil && light && this.motion && region && region.w*region.h>width*height/32 &&
              region.w*region.h<=width*height/4 && blob.size>this.pacing.motionBitrate/64){
            costlyUntil=now+2000;
            if(!detailScale){
              paint=await this.motionEncoder.encode(canvas,this.pacing.motionBitrate,this.vp9,false);
              if(paint){this.motionFrames++;break}
              if(this.motionEncoder.skipped)continue capture;
            }
          }
          // When motion coding is backing off, a high-quality animated
          // crop can consume several seconds of credit. Re-encode that crop
          // only, preserving the base grid and normal text/idle quality.
          if(light && this.motion && region && region.w*region.h>width*height/32 &&
              blob.size>this.pacing.motionBitrate/8){
            const cheaper=await encode(0.34);
            if(cheaper.size<blob.size)blob=cheaper;
          }
          if(light && this.patches && refined && scale>fit){
            if(blob.size>Math.min(42000,this.pacing.motionBitrate/4)){
              this.pacing.record(now,0);
              continue capture;
            }
            fit=scale;
            this.motionEncoder.reset();
          }
          if(light && this.vp9 && this.patches && blob.size+(region?5:0)>42000){
            dense=true;
            // Keep the source grid stable when a dense image narrowly
            // exceeds the wire limit. Try inter-frame coding before reducing
            // the size of all future updates.
            if(!base && this.motion){
              this.motionEncoder.reset();
              paint=await this.motionEncoder.encode(canvas,this.pacing.motionBitrate,this.vp9);
              if(paint){this.motionFrames++;break}
            }
            blob=await encode(0.38);
          }
          // A large independent still can use many seconds of credit on
          // the lowest relay tier. Fit dense motion to its current budget
          // before sending the reference, then use inter-frame prediction.
          const constrained=dense && this.motion &&
            this.pacing.motionBitrate<=56000 && !region;
          const target=constrained ? this.pacing.motionBitrate/2 : light ? 42000 : 180000;
          if (blob.size + (region ? 5 : 0) <= target) break;
          if (width <= 1 && height <= 1) throw Error("Frame too large");
          detailScale=0;nextRow=-1;
          scale *= Math.sqrt((constrained ? target*0.9 : light ? 38000 : 160000)/blob.size);
          fit = scale;
        }
        if (!paint && !this.patches && blob!.size < (light ? 30000 : 100000)) fit = Math.min(1,fit*1.05);
        // Pacing follows viewer feedback. Reserve headroom under per-host relay
        // abuse protection. The direct WebRTC route uses browser congestion control.
        this.spacing = Math.max((paint?.length ?? blob!.size)/6000, this.pressure * (performance.now()-now+24));
        if (!this.adaptive) this.spacing = Math.max(this.spacing,blob!.size/1500);
        let data = paint ?? new Uint8Array(await blob!.arrayBuffer());
        if (!paint && region) {
          const {x,y} = region;
          const update = new Uint8Array(data.length+5);
          update.set([0,x>>8,x&255,y>>8,y&255]);
          update.set(data,5);
          data = update;
        }
        const same = !this.patches && previous && previous.length === data.length &&
          previous.every((byte, index) => byte === data[index]);
        if (light) {
          const size = same ? 0 : data.length + 18;
          if (this.patches) await this.waitForImage(size);
          // Charge on transmission. A second input can wake the wait, but
          // cannot create credit or reorder dependent VP8 frames.
          if (permitted() && generation === epoch() && this.readyState === "open")
            this.pacing.record(performance.now(), size, this.patches);
        }
        if (same) continue;
        if (permitted() && generation === epoch() && this.readyState === "open") {
          if(paint && (paint[0]===2 || paint[0]===3))motionDirty=true;
          else if(motionDirty){
            // A still/patch is outside the codec reference chain.
            this.motionEncoder.reset();
            if(!paint && !region)motionDirty=false;
          }
          base = pixels;
          baseWidth = canvas.width;
          previous = data;
          if (this.adaptive) this.outstanding.push(performance.now());
          this.processingMs+=performance.now()-now;
          this.frames++;
          if(this.patches && (data[0]===0 || data[0]===1 || data[0]===4))this.patchesSent++;
          if(this.motion && data[0]===2)this.keysSent++;
          this.traffic += data.length;
          this.enqueue(data,1);
        } else { this.motionEncoder.reset(); base = previous = undefined; }
      } finally { frame.close(); }
    }
  }
  private fail(reason: string, retry = false) {
    if (this.readyState === "closed") return;
    this.close();
    this.lost(reason,retry);
  }
  close(code = 4003) {
    this.readyState = "closed";
    this.wake?.();
    this.secret = "";
    clearInterval(this.heartbeat);
    clearTimeout(this.refreshDeadline);
    this.drained?.();
    this.motionEncoder.close();
    this.motionDecoder.close();
    void this.writer?.abort().catch(()=>{});
    void this.reader?.cancel().catch(() => {});
    this.stream?.getTracks().forEach(t => t.stop());
    this.socket?.close(code);
  }
}
