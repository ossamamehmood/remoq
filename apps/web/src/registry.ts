import {listen,pairPublic} from "./public";
// The configured directory is trusted for ID assignment. A device key stays
// local. Each connection uses a new exchange key and a fresh server challenge.
import { transportOrigin } from "../transport/origin.mjs";
export const allowRelay = import.meta.env.VITE_REMOQ_ALLOW_RELAY === "1";
export const selfHosted = import.meta.env.VITE_REMOQ_SELF_HOST === "1";
export const directoryKey = "remoq.direct.directory";
export function trustedEndpoint(value:string) {
  const url = new URL(value.trim());
  if (url.protocol !== "https:" || url.username || url.password || url.href !== url.origin + "/")
    throw Error("Use an HTTPS origin");
  return transportOrigin(url.origin.replace(/^https:/, "wss:"), true);
}
function savedDirectory() {
  try {
    const value = localStorage.getItem(directoryKey);
    if (value && trustedEndpoint(value.replace(/^wss:/, "https:")) === value) return value;
  } catch { /* An invalid or absent choice must never start a connection. */ }
  return "";
}
const configured = selfHosted ? savedDirectory() : transportOrigin(import.meta.env.VITE_REMOQ_ORIGIN);
if (selfHosted) {
  const policy = document.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content = "connect-src " + (configured || "wss://0.peerjs.com https://0.peerjs.com");
  document.head.appendChild(policy);
}
const standalone = import.meta.env.VITE_REMOQ_DIRECT_SITE === "1";
const expected = location.origin.replace(/^http/, "ws");
export const service = standalone
  ? (!allowRelay && configured === expected ? configured : "")
  : (configured && new URL(configured).host !== location.host ? configured : "");
export const publicPairing = !standalone && !configured && !allowRelay && !import.meta.env.VITE_SIGNAL_HOST;
const scope=service||"public-direct-v1";
export function resetPublicId(){
  if(!publicPairing || !confirm("Replace your ID? Anyone with the old ID will need your new number."))return;
  const open=indexedDB.open("remoq-devices",1);
  open.onsuccess=()=>{
    const tx=open.result.transaction("keys","readwrite");
    tx.objectStore("keys").delete(scope);
    tx.oncomplete=()=>location.reload();
  };
}
export function listenPublic(status:(id:string,error:string)=>void,incoming:()=>boolean){
  return listen(cached??=device(),status,incoming);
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
  secret?: string;
  description?: string;
  left?: boolean;
  identity?: string;
};
export function coordinate(
  op: Operation,
  target: string,
  onData: (event: EventData) => Promise<void>,
  lost: () => void,
  policy?: { visible: string[]; blocked: string[] },
) {
  if(publicPairing && (op==="listen"||op==="join"))return pairPublic(cached??=device(),op==="listen",target,onData,lost);
  if (!service) throw Error("Independent transport is not configured");
  const socket = new WebSocket(service + "/signal");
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
            JSON.stringify([m.challenge, op, target, pub, exchange]),
          );
          const signature = encode(
            await crypto.subtle.sign(algorithm, pair.privateKey, claim),
          );
          socket.send(JSON.stringify({ op, target, pub, exchange, signature }));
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
