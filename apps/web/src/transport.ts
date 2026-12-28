// Fixed Remoq endpoints only. Transport changes are allowed before opening,
// never after an approval or when an authenticated exchange fails.
import { Socket } from "engine.io-client";

export type Connection = Pick<
  WebSocket,
  | "readyState"
  | "bufferedAmount"
  | "binaryType"
  | "onopen"
  | "onclose"
  | "onmessage"
  | "close"
  | "send"
>;
let preferHttpsUntil = 0;

export function openTransport(url: string, compatibility: boolean): Connection {
  if (!compatibility) return new WebSocket(url);
  return new CompatibilityConnection(url);
}

export class CompatibilityConnection {
  readyState = 0;
  binaryType: BinaryType = "arraybuffer";
  onopen: WebSocket["onopen"] = null;
  onmessage: WebSocket["onmessage"] = null;
  onclose: WebSocket["onclose"] = null;
  private ws?: WebSocket;
  private http?: Socket;
  private timer?: number;
  private queued = 0;

  constructor(private url: string) {
    this.timer = window.setTimeout(() => this.poll(), 5000);
    if (Date.now() < preferHttpsUntil) {
      queueMicrotask(() => this.poll());
      return;
    }
    try {
      const ws = (this.ws = new WebSocket(url));
      ws.binaryType = "arraybuffer";
      ws.onopen = () => {
        if (this.ws === ws) this.opened();
      };
      ws.onmessage = (e) => {
        if (this.ws === ws) this.message(e.data);
      };
      ws.onclose = (e) => {
        if (this.ws !== ws) return;
        if (this.readyState === 0) this.poll();
        else this.finish(e.code);
      };
    } catch {
      queueMicrotask(() => this.poll());
    }
  }
  get polling() {
    return !!this.http;
  }
  get bufferedAmount() {
    return this.ws?.bufferedAmount ?? this.queued;
  }
  private opened() {
    if (this.readyState !== 0) return;
    clearTimeout(this.timer);
    this.readyState = 1;
    this.onopen?.call(this as unknown as WebSocket, new Event("open"));
  }
  private message(data: unknown) {
    if (this.readyState === 1)
      this.onmessage?.call(
        this as unknown as WebSocket,
        new MessageEvent("message", { data }),
      );
  }
  private poll() {
    if (this.readyState !== 0 || this.http) return;
    clearTimeout(this.timer);
    const previous = this.ws;
    this.ws = undefined;
    previous?.close();
    this.timer = window.setTimeout(() => this.close(1006), 10000);
    const endpoint = new URL(this.url.replace(/^ws/, "http"));
    const socket = (this.http = new Socket(endpoint.origin, {
      path: "/poll" + endpoint.pathname,
      transports: ["polling"],
      upgrade: false,
      withCredentials: false,
      requestTimeout: 35000,
      extraHeaders: {
        "X-Remoq-Session": crypto.randomUUID(),
        ...(location.protocol === "file:" ? { "X-Remoq-Desktop": "1" } : {}),
      },
    }));
    socket.binaryType = "arraybuffer";
    socket.on("open", () => {
      preferHttpsUntil = Date.now() + 60000;
      this.opened();
    });
    socket.on("message", (data) => {
      if (typeof data === "string" && /^end:\d{4}$/.test(data)) {
        this.finish(Number(data.slice(4)));
        socket.close();
      } else this.message(data);
    });
    socket.on("drain", () => {
      this.queued = 0;
    });
    socket.on("error", () => this.close(1006));
    socket.on("close", () => this.finish(1006));
  }
  send(data: Parameters<WebSocket["send"]>[0]) {
    if (this.readyState !== 1) throw Error("Disconnected");
    if (this.ws) return this.ws.send(data);
    if (data instanceof Blob) throw Error("Unsupported record");
    this.queued += typeof data === "string" ? data.length : data.byteLength;
    if (this.queued > 1024 * 1024) return this.close(4002);
    this.http!.send(data);
  }
  private finish(code: number) {
    if (this.readyState === 3) return;
    this.readyState = 3;
    clearTimeout(this.timer);
    queueMicrotask(() =>
      this.onclose?.call(
        this as unknown as WebSocket,
        new CloseEvent("close", { code }),
      ),
    );
  }
  close(code = 1000) {
    if (this.readyState === 3) return;
    if (this.http && this.readyState === 1) this.http.send("end:" + code);
    this.finish(code);
    this.http?.close();
    this.ws?.close(code === 1006 ? 1000 : code);
  }
}
