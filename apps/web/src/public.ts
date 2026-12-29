import type Peer from "peerjs";
import type { DataConnection } from "peerjs";
import type { EventData } from "./registry";

const prefix = "remoq12-";
const sign = { name: "ECDSA", hash: "SHA-256" };
const exchange = { name: "ECDH", namedCurve: "P-256" };
const bytes = (s: string) => new TextEncoder().encode(s);
const encode = (v: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(v)));
const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const raw = async (key: CryptoKey) =>
  encode(await crypto.subtle.exportKey("raw", key));
const digest = (s: string) => crypto.subtle.digest("SHA-256", bytes(s));
export async function numberFor(key: string) {
  return String(
    100000000 + (new DataView(await digest(key)).getUint32(0) % 900000000),
  );
}

let router: Peer | undefined, pending: DataConnection | undefined;
let outgoingFailed: (() => void) | undefined;

// Stay reachable only while Connect is mounted. No capture or input on registration.
export function listen(
  device: Promise<CryptoKeyPair>,
  status: (id: string, error: string) => void,
  incoming: () => boolean,
) {
  let disposed = false,
    watchdog = 0,
    retry = 0,
    delay = 1500,
    last = 0;
  async function open() {
    const [{ Peer }, pair] = await Promise.all([import("peerjs"), device]);
    const id = await numberFor(await raw(pair.publicKey));
    if (disposed) return;
    const peer = (router = new Peer(prefix + id, {
      ...(import.meta.env.VITE_REMOQ_TEST_PEER === "1"
        ? { host: "127.0.0.1", port: 9012, secure: false }
        : { secure: true }),
      config: {
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun.cloudflare.com:3478" },
        ],
      },
    }));
    const unavailable = "Discovery unavailable. Check secure WebSocket access to 0.peerjs.com and your network’s trusted certificates. Retrying automatically…";
    watchdog = window.setTimeout(() => offline(
      "Discovery timed out. The secure WebSocket to 0.peerjs.com did not open. Retrying automatically…",
    ), 8000);
    function offline(reason = unavailable) {
      if (disposed || router !== peer) return;
      clearTimeout(watchdog);
      router = undefined;
      peer.destroy();
      status("", reason);
      retry = window.setTimeout(start, delay);
      delay = Math.min(30000, delay * 2);
    }
    peer.on("open", () => {
      if (router === peer) {
        clearTimeout(watchdog);
        delay = 1500;
        status(id, "");
      }
    });
    peer.on("disconnected", () => offline());
    peer.on("error", (e) => {
      if (e.type === "peer-unavailable") {
        outgoingFailed?.();
        return;
      }
      if (peer.destroyed || peer.disconnected || !peer.open)
        offline(
          e.type === "unavailable-id"
            ? "Discovery is still holding this ID. Retrying automatically with the same ID…"
            : unavailable,
        );
    });
    peer.on("call", (c) => c.close());
    peer.on("connection", (c) => {
      c.on("error", () => c.close());
      if (
        !/^remoq12-\d{9}$/.test(c.peer) ||
        c.label !== prefix ||
        c.serialization !== "binary"
      ) {
        c.close();
        return;
      }
      const timeout = setTimeout(() => c.close(), 15000);
      c.on("open", () => {
        clearTimeout(timeout);
        if (router !== peer || pending || Date.now() - last < 1500) {
          c.close();
          return;
        }
        last = Date.now();
        pending = c;
        if (!incoming()) {
          pending = undefined;
          c.close();
        }
      });
    });
  }
  function start() {
    void open().catch(() => {
      if (!disposed)
        status(
          "",
          "Could not open your device key. Check browser storage and reload.",
        );
    });
  }
  start();
  return () => {
    disposed = true;
    clearTimeout(watchdog);
    clearTimeout(retry);
    router?.destroy();
    router = undefined;
    pending = undefined;
  };
}

// Use a short-lived data channel for the signed offer and answer only.
// The nine-digit routing number is public. Pin the full key after approval.
export function pairPublic(
  device: Promise<CryptoKeyPair>,
  host: boolean,
  target: string,
  onData: (event: EventData) => Promise<void>,
  lost: () => void,
) {
  const own = router?.id.slice(prefix.length);
  const channel = host
    ? pending
    : router?.connect(prefix + target, {
        label: prefix,
        reliable: true,
        serialization: "binary",
      });
  if (host) pending = undefined;
  if (!channel || !own) throw Error("Discovery unavailable");
  const c = channel,
    peer = c.peer.slice(prefix.length);
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    if (outgoingFailed === close) outgoingFailed = undefined;
    c.close();
    lost();
  }
  if (!host) outgoingFailed = close;
  c.on("close", close);
  c.on("error", close);
  const local = Promise.all([
    device,
    crypto.subtle.generateKey(exchange, false, ["deriveBits"]),
  ]);
  let hello: string[],
    remote: string[],
    transcript: Uint8Array<ArrayBuffer>,
    stage = 0;
  async function begin() {
    const [pair, key] = await local;
    hello = [await raw(pair.publicKey), await raw(key.publicKey)];
    if (!closed) c.send(hello);
  }
  let queue = Promise.resolve();
  const start = () => {
    queue = queue.then(begin).catch(close);
  };
  if (c.open) start();
  else c.on("open", start);
  c.on("data", (data) => {
    queue = queue
      .then(async () => {
        if (closed) return;
        const [pair, key] = await local;
        if (stage === 0) {
          if (
            !Array.isArray(data) ||
            data.length !== 2 ||
            data.some((s) => typeof s !== "string" || s.length !== 88) ||
            (await numberFor(data[0])) !== peer
          )
            throw Error();
          remote = data;
          transcript = bytes(
            JSON.stringify([
              prefix,
              ...(host ? [hello, remote] : [remote, hello]),
            ]),
          );
          stage++;
          c.send(
            encode(await crypto.subtle.sign(sign, pair.privateKey, transcript)),
          );
        } else if (stage === 1) {
          if (typeof data !== "string" || data.length !== 88) throw Error();
          const identity = await crypto.subtle.importKey(
            "raw",
            decode(remote[0]),
            { name: "ECDSA", namedCurve: "P-256" },
            true,
            ["verify"],
          );
          if (
            (await raw(identity)) !== remote[0] ||
            !(await crypto.subtle.verify(
              sign,
              identity,
              decode(data),
              transcript,
            ))
          )
            throw Error();
          const publicKey = await crypto.subtle.importKey(
            "raw",
            decode(remote[1]),
            exchange,
            false,
            [],
          );
          const shared = await crypto.subtle.deriveBits(
            { name: "ECDH", public: publicKey },
            key.privateKey,
            256,
          );
          const salt = await crypto.subtle.digest("SHA-256", transcript);
          const material = await crypto.subtle.importKey(
            "raw",
            shared,
            "HKDF",
            false,
            ["deriveBits"],
          );
          const secret = encode(
            await crypto.subtle.deriveBits(
              { name: "HKDF", hash: "SHA-256", salt, info: bytes(prefix) },
              material,
              256,
            ),
          );
          const room = Array.from(new Uint8Array(salt), (v) =>
            v.toString(16).padStart(2, "0"),
          ).join("");
          stage++;
          if (!closed)
            await onData({
              room,
              peer,
              identity: remote[0],
              secret,
              ticket: "",
            });
        } else {
          if (stage++ !== 2 || typeof data !== "string" || data.length > 65536)
            throw Error();
          const { description } = JSON.parse(data);
          if (typeof description !== "string" || description === "relay")
            throw Error();
          await onData({ description });
        }
      })
      .catch(close);
  });
  return {
    send: (s: string) => {
      if (!closed) c.send(s);
    },
    close,
  };
}
