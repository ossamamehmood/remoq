// Only encrypted packets travel through the compatibility relay. The room is
// random per attempt. Each endpoint contributes fresh entropy to the traffic
// keys and uses a separate key per direction, with ordered records.
const bytes = new TextEncoder();
const text = new TextDecoder("utf-8", { fatal: true });
const url = import.meta.env.VITE_RELAY_URL ||
  (location.protocol === "https:" && location.hostname.endsWith(".vercel.app")
    ? "wss://" + location.host + "/api/relay" : "wss://remoq.vercel.app/api/relay");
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
  private socket?: WebSocket;
  private local = challenge();
  private readKey?: CryptoKey;
  private writeKey?: CryptoKey;
  private received = 0;
  private sent = 0;
  private pending = 0;
  private queue = Promise.resolve();
  telemetry = false;
  firstFrame?: () => void;
  private canvas = document.createElement("canvas");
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
  private traffic = 0;
  private sample = performance.now();
  private rtt?: number;
  measurements() {
    const now = performance.now(), seconds = (now-this.sample)/1000;
    const values = ["Encrypted WebSocket relay",
      (this.frames/Math.max(seconds,0.001)).toFixed(1) + (this.host ? " fps encoded" : " fps decoded"),
      Math.round(this.traffic * 8/Math.max(seconds,0.001)/1000) + " kbps video",
      this.rtt === undefined ? "RTT unavailable" : this.rtt + " ms round trip"];
    if (this.host) values.push(this.skipped + " frames skipped");
    this.frames = this.traffic = this.skipped = 0;
    this.sample = now;
    return values;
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
  ) {}

  connect() {
    if (this.readyState === "closed") return;
    const socket = this.socket = new WebSocket(url);
    socket.binaryType = "arraybuffer";
    socket.onopen = () => socket.send((this.host ? "h" : "g") + this.room);
    socket.onclose = e => {
      if (this.readyState === "closed") return;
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
      if (!paired && data === "ready" && !this.host) { this.announce(); return; }
      if (!paired && data === "paired") {
        paired = true;
        socket.send(this.local);
        return;
      }
      if (!paired || !(data instanceof ArrayBuffer) || ++this.backlog > 128)
        return this.fail("Invalid relay packet.");
      incoming = incoming.then(async () => {
        if (this.readyState !== "closed") await this.receive(data);
        this.backlog--;
      }).catch(() => this.fail("Relay authentication or decoding failed."));
    };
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
    const plain = new Uint8Array(await crypto.subtle.decrypt(
      {name:"AES-GCM",iv:iv(this.received++)}, this.readKey, packet));
    if (this.readyState === "closed") return;
    this.last = performance.now();
    if (plain[0] === 2 && plain.length === 9) return this.enqueue(plain.subarray(1),3);
    if (plain[0] === 3 && plain.length === 9) {
      this.rtt = Math.round(performance.now()-new DataView(plain.buffer).getFloat64(1));
      return;
    }
    if (plain[0] === 0 && plain.length <= 8193) {
      const value = text.decode(plain.subarray(1));
      if (this.readyState !== "open") this.message(value);
      else if (value) this.onmessage?.call(this as unknown as RTCDataChannel, new MessageEvent("message",{data:value}));
      return;
    }
    if (plain[0] !== 1 || this.host || !this.stream) throw Error();
    const bitmap = await createImageBitmap(new Blob([plain.subarray(1)], {type:"image/jpeg"}));
    try {
      if (this.socket?.readyState !== WebSocket.OPEN) return;
      if (this.canvas.width !== bitmap.width || this.canvas.height !== bitmap.height) {
        this.canvas.width = bitmap.width;
        this.canvas.height = bitmap.height;
      }
      this.canvas.getContext("2d")!.drawImage(bitmap,0,0);
      this.frames++;
      this.traffic += plain.length;
      this.firstFrame?.();
      this.firstFrame = undefined;
    } finally { bitmap.close(); }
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
      if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(result);
    }).catch(() => this.fail("Encrypted send failed."));
  }
  send(value: string) { this.enqueue(bytes.encode(value), 0); }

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
      this.canvas.width = this.canvas.height = 1;
      this.stream = this.canvas.captureStream();
    }
    return this.stream;
  }

  async video(track: MediaStreamTrack, permitted: () => boolean) {
    const Processor = (window as unknown as {
      MediaStreamTrackProcessor: new(init:{track:MediaStreamTrack,maxBufferSize:number})=>{readable:ReadableStream<VideoFrame>}
    }).MediaStreamTrackProcessor;
    const reader = this.reader = new Processor({track,maxBufferSize:1}).readable.getReader();
    const canvas = new OffscreenCanvas(1,1);
    const context = canvas.getContext("2d")!;
    while (this.readyState === "open") {
      // Wait before reading. The processor retains the latest frame, even if
      // the display stops changing during the pacing interval.
      const wait = this.spacing - (performance.now() - this.lastVideo);
      if (wait > 0) await new Promise(resolve => setTimeout(resolve,wait));
      const {done, value: frame} = await reader.read();
      if (done) return this.fail("Relay video ended.");
      try {
        if (!permitted()) continue;
        const now = performance.now();
        if (this.bufferedAmount > 96 * 1024) {
          this.skipped++;
          continue;
        }
        const still = now - this.lastVideo > 350;
        this.lastVideo = now;
        const scale = Math.min(1, 1280 / frame.displayWidth, 900 / frame.displayHeight);
        const width = Math.round(frame.displayWidth * scale), height = Math.round(frame.displayHeight * scale);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        context.drawImage(frame,0,0,width,height);
        const encode = (quality: number) => canvas.convertToBlob({type:"image/jpeg",quality});
        let blob = await encode(still ? 0.89 : 0.74);
        if (blob.size > 180000) blob = await encode(0.32);
        if (blob.size > 180000) blob = await encode(0.12);
        if (blob.size > 180000) throw Error("Frame too large");
        // Pace by recent payload size and queue depth. Leave room for control.
        this.spacing = Math.max(18, Math.min(300, (blob.size + this.bufferedAmount) / 600));
        const data = new Uint8Array(await blob.arrayBuffer());
        if (permitted()) { this.frames++; this.traffic += data.length; this.enqueue(data,1); }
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
    this.secret = "";
    clearInterval(this.heartbeat);
    void this.reader?.cancel().catch(() => {});
    this.stream?.getTracks().forEach(t => t.stop());
    this.socket?.close(code);
  }
}
