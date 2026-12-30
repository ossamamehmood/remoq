import {openTransport,type Connection} from "./transport";
import { listen, pairPublic, numberFor } from "./public";
// The configured directory is trusted for ID assignment. A device key stays
// local. Each connection uses a new exchange key and a fresh server challenge.
import { transportOrigin, releaseCompatibility, publishedRelay } from "../transport/origin.mjs";
const privateRelay = import.meta.env.VITE_REMOQ_ALLOW_RELAY === "1";
export const selfHosted = import.meta.env.VITE_REMOQ_SELF_HOST === "1";
export const directoryKey = "remoq.direct.directory";
export function trustedEndpoint(value: string) {
  const url = new URL(value.trim());
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.href !== url.origin + "/"
  )
    throw Error("Use an HTTPS origin");
  return transportOrigin(url.origin.replace(/^https:/, "wss:"), true);
}
function savedDirectory() {
  try {
    const value = localStorage.getItem(directoryKey);
    if (value && trustedEndpoint(value.replace(/^wss:/, "https:")) === value)
      return value;
  } catch {
    /* An invalid or absent choice must never start a connection. */
  }
  return "";
}
const configured = selfHosted
  ? savedDirectory()
  : transportOrigin(import.meta.env.VITE_REMOQ_ORIGIN);
const standalone = import.meta.env.VITE_REMOQ_DIRECT_SITE === "1";
export const publicPairing =
  !standalone &&
  !configured &&
  !privateRelay &&
  !import.meta.env.VITE_SIGNAL_HOST;
// Both clients ship with the same origin. Never infer it from the site serving the viewer.
export let compatibility = publicPairing
  ? transportOrigin(
      import.meta.env.VITE_REMOQ_COMPATIBILITY ?? releaseCompatibility,
    )
  : "";
if (compatibility && new URL(compatibility).host === location.host)
  throw Error("Independent relay required");
// First-party rooms are available only on the official viewer and packaged panel.
const productionRoom = "wss://remoq.vercel.app/api/attended";
export const attended = !compatibility && publicPairing ? (
  import.meta.env.VITE_REMOQ_ROOM_TEST==="1" && (location.hostname==="127.0.0.1" || location.protocol==="file:")
    ? "ws://127.0.0.1:9080/api/attended"
    : import.meta.env.REMOQ_PREVIEW && location.hostname===import.meta.env.REMOQ_PREVIEW
      ? "wss://"+location.host+"/api/attended"
    : !import.meta.env.VITE_REMOQ_TEST_PEER && (location.origin==="https://remoq.vercel.app" ||
       (selfHosted && location.protocol==="file:" && !!window.remoq))
      ? productionRoom : ""
) : "";
export let allowRelay = privateRelay || !!compatibility || !!attended;
// Resolve once, before Connect mounts. A session cannot switch operators.
let startup: Promise<void> | undefined;
export function prepareRoutes() {
  return startup ??= (async () => {
    if (publicPairing && !attended && !compatibility && !import.meta.env.VITE_REMOQ_TEST_PEER &&
        ((selfHosted && location.protocol === "file:") || location.origin === "https://remoq.vercel.app")) {
      compatibility = await publishedRelay();
      allowRelay = !!compatibility;
    }
    if (selfHosted) {
      const policy = document.createElement("meta");
      policy.httpEquiv = "Content-Security-Policy";
      policy.content = "connect-src " + (configured ||
        (import.meta.env.VITE_REMOQ_ROOM_TEST==="1" ? "ws://127.0.0.1:9012 http://127.0.0.1:9012 " : "wss://0.peerjs.com https://0.peerjs.com ") + attended + " " + compatibility + " " + compatibility.replace(/^ws/,"http"));
      document.head.appendChild(policy);
    }
  })();
}
const expected = location.origin.replace(/^http/, "ws");
export const service = standalone
  ? !allowRelay && configured === expected
    ? configured
    : ""
  : configured && new URL(configured).host !== location.host
    ? configured
    : "";

const scope = service || "public-direct-v1";
export function resetPublicId() {
  if (
    !publicPairing ||
    !confirm(
      "Replace your ID? Anyone with the old ID will need your new number.",
    )
  )
    return;
  const open = indexedDB.open("remoq-devices", 1);
  open.onsuccess = () => {
    const tx = open.result.transaction("keys", "readwrite");
    tx.objectStore("keys").delete(scope);
    tx.oncomplete = () => location.reload();
  };
}
export function listenPublic(
  status: (id: string, error: string) => void,
  incoming: () => boolean,
) {
  const start = () => {
    const pair = (cached ??= device());
    if(attended && !window.remoq && typeof RTCPeerConnection!=="function"){
      status("", "This browser can join a desktop room in AI Agent mode. Direct hosting needs WebRTC.");
      return () => {};
    }
    return (compatibility || (attended && window.remoq)) ? standby(pair, status, incoming) : listen(pair, status, incoming);
  };
  // Only one tab should register this browser profile's persistent identity.
  // Queue the next tab locally, without resetting keys or contacting discovery.
  if (!navigator.locks || window.remoq) return start();
  const controller = new AbortController();
  let stop: (() => void) | undefined;
  let release: (() => void) | undefined;
  const waiting = window.setTimeout(() => {
    status("", "Another tab is using this ID. Close its Connect page and this tab will take over automatically.");
  }, 400);
  void navigator.locks.request("remoq-public-id", {signal:controller.signal}, async () => {
    clearTimeout(waiting);
    if (controller.signal.aborted) return;
    status("", "Getting your ID…");
    stop = start();
    await new Promise<void>(resolve => { release = resolve; });
  }).catch(() => {
    clearTimeout(waiting);
    if (!controller.signal.aborted && !stop) stop = start();
  });
  return () => {
    clearTimeout(waiting);
    controller.abort();
    stop?.();
    release?.();
  };
}
const encode = (data: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(data)));
const decode = (str: string) =>
  Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
const text = new TextEncoder();
const signing = { name: "ECDSA", namedCurve: "P-256" };
const agreement = { name: "ECDH", namedCurve: "P-256" };
const algorithm = { name: "ECDSA", hash: "SHA-256" };
let cached: Promise<CryptoKeyPair> | undefined;
async function device() {
  const keys = await crypto.subtle.generateKey(signing, false, [
    "sign",
    "verify",
  ]);
  return new Promise<CryptoKeyPair>((resolve, reject) => {
    const open = indexedDB.open("remoq-devices", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("keys");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction("keys", "readwrite"),
        store = tx.objectStore("keys");
      const read = store.get(scope);
      read.onsuccess = () => {
        if (!read.result) store.add(keys, scope);
      };
      tx.oncomplete = () => {
        db.close();
        resolve(read.result || keys);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
type Operation = "register" | "rename" | "listen" | "join" | "presence";
export type EventData = {
  available?: [string, string][];
  id?: string;
  listening?: string;
  peer?: string;
  room?: string;
  ticket?: string;
  attendedSocket?: Connection;
  secret?: string;
  description?: string;
  left?: boolean;
  identity?: string;
};
type Receive = (event: EventData) => Promise<void>;
let handoff: ((receive: Receive, lost: () => void) => Connection) | undefined;
let reachable = false;
export function roomReady() { return !!attended && reachable; }

// One idle signed socket receives requests even if the browser has no WebRTC.
// A request consumes its exchange key. Reopen with a fresh challenge on every close.
function standby(
  pair: Promise<CryptoKeyPair>,
  status: (id: string, error: string) => void,
  incoming: () => boolean,
) {
  let stopped = false,
    timer = 0,
    backoff = 1000,
    primary = "",
    secondary = "",
    error = "Connecting…";
  let socket: Connection | undefined;
  function publish() {
    if (!stopped)
      status(primary || secondary, primary || secondary ? "" : error);
  }
  const stopPeer =
    typeof RTCPeerConnection === "function"
      ? listen(
          pair,
          (id, msg) => {
            secondary = id;
            error = msg;
            publish();
          },
          incoming,
        )
      : () => {};
  function open() {
    let accept: Receive | undefined, ended: (() => void) | undefined;
    const link = directorySocket(
      attended || compatibility,
      "listen",
      "",
      async (event) => {
        if (stopped) return;
        if (event.listening) {
          const own = encode(
            await crypto.subtle.exportKey("raw", (await pair).publicKey),
          );
          if (event.listening !== (await numberFor(own)))
            throw Error("ID mismatch");
          if (stopped || link.readyState !== 1) return;
          primary = event.listening;
          reachable = true;
          backoff = 1000;
          publish();
          return;
        }
        if (!accept) {
          if (!primary || !event.room) throw Error("Unexpected pairing");
          handoff = (receive, lost) => {
            accept = receive;
            ended = lost;
            return link;
          };
          try {
            if (!incoming()) return link.close();
          } finally {
            handoff = undefined;
          }
        }
        if (!accept) throw Error("Request not claimed");
        await (accept as Receive)(event);
      },
      () => {
        ended?.();
        if (stopped) return;
        primary = "";
        reachable = false;
        publish();
        timer = window.setTimeout(open, ended ? 100 : backoff);
        backoff = Math.min(30000, backoff * 2);
      },
      { visible: [], blocked: [] },
    );
    socket = link;
  }
  open();
  return () => {
    stopped = true;
    reachable = false;
    clearTimeout(timer);
    socket?.close();
    stopPeer();
  };
}
export function coordinate(
  op: Operation,
  target: string,
  onData: (event: EventData) => Promise<void>,
  lost: () => void,
  policy?: { visible: string[]; blocked: string[]; needsRelay?: boolean },
) {
  if (publicPairing && (op === "listen" || op === "join")) {
    if (op === "listen" && handoff) return handoff(onData, lost);
    if (op === "join" && attended && policy?.needsRelay)
      return directorySocket(attended, op, target, onData, lost, policy);
    if (op === "join" && compatibility && (reachable || policy?.needsRelay))
      return directorySocket(compatibility, op, target, onData, lost, policy);
    return pairPublic(
      (cached ??= device()),
      op === "listen",
      target,
      onData,
      lost,
    );
  }
  if (!service) throw Error("Independent transport is not configured");
  return directorySocket(service, op, target, onData, lost, policy);
}
export function reopenRoom(host:boolean, peer:string, slot:string, receive:Receive, lost:()=>void) {
  if (!attended || !/^[a-f0-9]{64}$/.test(slot)) throw Error("Invalid recovery slot");
  return directorySocket(attended, host?"listen":"join",host?"":peer,receive,lost,
    {visible:[],blocked:[]},slot);
}
// Provider lifetime includes time spent listening and waiting for approval.
const opened = new WeakMap<Connection,number>();
export function roomAge(socket:Connection) {
  const start=opened.get(socket);
  return start===undefined?0:performance.now()-start;
}
function directorySocket(
  origin: string,
  op: Operation,
  target: string,
  onData: Receive,
  lost: () => void,
  policy?: { visible: string[]; blocked: string[] },
  rejoin?: string,
) {
  const socket = openTransport(origin===attended ? origin : origin + "/signal", !!compatibility && origin===compatibility);
  opened.set(socket,performance.now());
  const local = crypto.subtle.generateKey(agreement, false, ["deriveBits"]);
  let challenge = "";
  let queue = Promise.resolve(),
    authenticated = false;
  socket.onclose = lost;
  socket.onmessage = (e) => {
    queue = queue
      .then(async () => {
        if (socket.readyState !== 1) return;
        const m = JSON.parse(e.data),
          keys = await local;
        if (!authenticated) {
          if (!/^[a-f0-9]{64}$/.test(m.challenge)) throw Error();
          challenge = m.challenge;
          const pair = await (cached ??= device());
          const pub = encode(
            await crypto.subtle.exportKey("raw", pair.publicKey),
          );
          const exchange = encode(
            await crypto.subtle.exportKey("raw", keys.publicKey),
          );
          const claim = text.encode(
            JSON.stringify([m.challenge, op, target, pub, exchange,...(rejoin?[rejoin]:[])]),
          );
          const signature = encode(
            await crypto.subtle.sign(algorithm, pair.privateKey, claim),
          );
          socket.send(JSON.stringify({ op, target, pub, exchange, signature, rejoin }));
          authenticated = true;
        } else if (m.policy && op === "listen" && policy) {
          const digest = async (key: string) =>
            Array.from(
              new Uint8Array(
                await crypto.subtle.digest(
                  "SHA-256",
                  text.encode(challenge + key),
                ),
              ),
              (v) => v.toString(16).padStart(2, "0"),
            ).join("");
          const visible = await Promise.all(policy.visible.map(digest));
          const blocked = await Promise.all(policy.blocked.map(digest));
          socket.send(JSON.stringify({ visible, blocked }));
        } else if (m.room) {
          const host = op === "listen";
          if (
            !/^[a-f0-9]{64}$/.test(m.room) ||
            (m.ticket !== null && !/^[a-f0-9]{64}$/.test(m.ticket)) ||
            !/^\d{9}$/.test(m.peer) ||
            !/^\d{9}$/.test(m.own) ||
            (!host && target !== m.peer)
          )
            throw Error();
          if (publicPairing) {
            const own = encode(
              await crypto.subtle.exportKey(
                "raw",
                (await (cached ??= device())).publicKey,
              ),
            );
            if (
              !m.ticket ||
              !/^[a-f0-9]{64}$/.test(m.challenge) ||
              typeof m.identity !== "string" ||
              m.identity.length !== 88 ||
              encode(decode(m.identity).buffer) !== m.identity ||
              m.peer !== (await numberFor(m.identity)) ||
              m.own !== (await numberFor(own))
            )
              throw Error("ID mismatch");
          }
          const identity = await crypto.subtle.importKey(
            "raw",
            decode(m.identity),
            signing,
            false,
            ["verify"],
          );
          const claim = text.encode(
            JSON.stringify([
              m.challenge,
              host ? "join" : "listen",
              host ? m.own : "",
              m.identity,
              m.exchange,
              ...(rejoin?[rejoin]:[]),
            ]),
          );
          if (
            !(await crypto.subtle.verify(
              algorithm,
              identity,
              decode(m.signature),
              claim,
            ))
          )
            throw Error();
          const peer = await crypto.subtle.importKey(
            "raw",
            decode(m.exchange),
            agreement,
            false,
            [],
          );
          const shared = await crypto.subtle.deriveBits(
            { name: "ECDH", public: peer },
            keys.privateKey,
            256,
          );
          const key = await crypto.subtle.importKey(
            "raw",
            shared,
            "HKDF",
            false,
            ["deriveBits"],
          );
          const info = text.encode(
            "remoq-session-2/" + (host ? m.own + m.peer : m.peer + m.own),
          );
          const secret = encode(
            await crypto.subtle.deriveBits(
              {
                name: "HKDF",
                hash: "SHA-256",
                info,
                salt: text.encode(m.room),
              },
              key,
              256,
            ),
          );
          await onData({
            peer: m.peer,
            room: m.room,
            secret,
            attendedSocket: attended && origin===attended ? socket : undefined,
            ticket: m.ticket ?? "",
            identity: m.identity,
          });
        } else
          await onData({
            id: m.id,
            listening: m.listening,
            available: m.available,
            left: m.left,
            description: m.description,
          });
      })
      .catch(() => socket.close());
  };
  return socket;
}
export function register(target?: string) {
  return new Promise<string>((resolve, reject) => {
    const socket = coordinate(
      target !== undefined ? "rename" : "register",
      target || "",
      async (m) => {
        if (!m.id || !/^\d{9}$/.test(m.id)) throw Error();
        resolve(m.id);
      },
      () => {
        clearTimeout(timer);
        reject(Error("Registration unavailable"));
      },
    );
    const timer = setTimeout(() => socket.close(), 15000);
  });
}

export function availability() {
  return new Promise<Map<string, string>>((resolve, reject) => {
    const socket = coordinate(
      "presence",
      "",
      async (m) => {
        if (!Array.isArray(m.available)) throw Error();
        resolve(new Map(m.available));
      },
      () => {
        clearTimeout(timer);
        reject(Error("Presence unavailable"));
      },
    );
    const timer = setTimeout(() => socket.close(), 10000);
  });
}
