// Single-process registry and transport. Put a TLS terminator on this host.
// Never forward this service through the website or a serverless function.
import {polling} from "./polling.js";
import http from "node:http";
import { directSite } from "./site.js";
import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  randomInt,
  createPublicKey,
  verify,
  createHmac,
  createHash,
  timingSafeEqual,
} from "node:crypto";
import { WebSocketServer } from "ws";
import { attachRelay } from "./relay.js";

if (process.env.VERCEL) throw Error("Independent host required");
const local = process.env.REMOQ_TEST === "1";
const relayEnabled = process.env.REMOQ_ALLOW_RELAY === "1";
const publicIds = process.env.REMOQ_PUBLIC_IDS === "1";
if (publicIds && !relayEnabled) throw Error("Public compatibility mode requires relay support");
const site = process.env.REMOQ_DIRECT_SITE === "1" ? directSite(local) : null;
if (site && relayEnabled) throw Error("The direct site cannot relay media");
const key =
  process.env.REMOQ_SERVICE_KEY ||
  (local || publicIds || !relayEnabled ? randomBytes(32).toString("hex") : "");
if (!/^[a-f0-9]{64}$/.test(key))
  throw Error("Set a private 32-byte hex REMOQ_SERVICE_KEY");
process.umask(0o077);
const db = new DatabaseSync(
  process.env.REMOQ_DB || (local || publicIds ? ":memory:" : "remoq.sqlite"),
);
db.exec(
  "CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, pub TEXT UNIQUE NOT NULL)",
);
const lookup = db.prepare("SELECT id FROM devices WHERE pub=?");
const select = db.prepare("SELECT pub FROM devices WHERE id=?");
const register = db.prepare("INSERT INTO devices VALUES (?,?)");
const change = db.prepare("UPDATE devices SET id=? WHERE pub=?");
// Identical to numberFor in public.ts. A routing number never authenticates a caller.
const publicId = pub => String(100000000 + createHash("sha256").update(pub).digest().readUInt32BE(0) % 900000000);
const entry = (host, pub) =>
  createHash("sha256")
    .update(host.claim.challenge + pub)
    .digest("hex");
const hosts = new Map(),
  limits = new Map();
const random = () => randomBytes(32).toString("hex");
const sign = (value) => createHmac("sha256", key).update(value).digest("hex");
function allow(k, n, period = 60000) {
  let b = limits.get(k);
  if (!b || b.until <= Date.now()) {
    if (limits.size > 20000) return false;
    limits.set(k, (b = { count: 0, until: Date.now() + period }));
  }
  return ++b.count <= n;
}
setInterval(() => {
  for (const [k, v] of limits) if (v.until <= Date.now()) limits.delete(k);
}, 60000).unref();
const server = http.createServer((req, res) => {
  if(publicIds){
    const handler=polls.get(req.url.split("?")[0]);
    if(handler)return handler(req,res,process.env.REMOQ_TRUST_PROXY==="1"?req.headers["x-real-ip"]:req.socket.remoteAddress);
  }
  if (site && req.url === "/") return site.serve(req, res);
  res.writeHead(req.url === "/health" ? 204 : 404);
  res.end();
});
const control = new WebSocketServer({
  noServer: true,
  maxPayload: 52000,
  perMessageDeflate: false,
});
// Keep only an opaque room hash and its rolling reconnect deadline. A
// process restart must not let an expired ticket establish a new room.
db.exec(
  "CREATE TABLE IF NOT EXISTS leases (token TEXT PRIMARY KEY, expires INTEGER NOT NULL)",
);
const issue = db.prepare("INSERT INTO leases VALUES (?,?)");
const valid = db.prepare("SELECT 1 FROM leases WHERE token=? AND expires>?");
const renew = db.prepare(
  "UPDATE leases SET expires=? WHERE token=? AND expires>?",
);
const revoke = db.prepare("DELETE FROM leases WHERE token=?");
const prune = db.prepare("DELETE FROM leases WHERE expires<=?");
setInterval(() => prune.run(Date.now()), 60000).unref();
const media = attachRelay(
  (value, tag) =>
    /^[a-f0-9]{64}$/.test(tag) &&
    timingSafeEqual(Buffer.from(sign(value)), Buffer.from(tag)) &&
    !!valid.get(sign(value.slice(1)), Date.now()),
  (room, ended) => {
    const token = sign(room),
      now = Date.now();
    if (ended) revoke.run(token);
    else renew.run(now + 150000, token, now);
  },
);
const origins = new Set([
  "file://",
  ...(site ? [site.origin] : (process.env.REMOQ_ORIGINS || "https://remoq.vercel.app").split(",")),
]);
if (local && !site)
  for (const port of [5194, 5178]) origins.add("http://127.0.0.1:" + port);
const polls=new Map(publicIds?[
  ["/poll/signal/",polling(control,origins,allow,256,52000)],
  ...(relayEnabled ? [["/poll/relay/",polling(media,origins,allow,32,192*1024)]] : [])
]:[]);
server.on("upgrade", (req, socket, head) => {
  if(local && process.env.REMOQ_TEST_HTTP_ONLY==="1")return socket.setTimeout(12000,()=>socket.destroy());
  const target =
    req.url === "/signal" ? control : relayEnabled && req.url === "/relay" ? media : null;
  const ip =
    process.env.REMOQ_TRUST_PROXY === "1"
      ? req.headers["x-real-ip"]
      : socket.remoteAddress;
  if (
    !ip ||
    !target ||
    (!origins.has(req.headers.origin) &&
      !(
        !site && process.env.REMOQ_REVIEWED_HOST === "1" &&
        /^http:\/\/127\.0\.0\.1:[0-9]{4,5}$/.test(req.headers.origin)
      )) ||
    target.clients.size >= 256 ||
    !allow("ip/" + ip, 120)
  )
    return socket.destroy();
  target.handleUpgrade(req, socket, head, (ws) =>
    target.emit("connection", ws, ip),
  );
});
const send = (ws, m) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(m));
};
const close = (ws, code = 4404) => ws.close(code);
control.on("connection", (ws, ip) => {
  const challenge = random();
  let offerTimer;
  const timer = setTimeout(() => close(ws), 15000);
  // Signaling ends once media opens. Reclaim abandoned handshakes and
  // invitations even when an unresponsive client leaves its socket open.
  const lifetime = setTimeout(() => close(ws), 8 * 60 * 1000);
  send(ws, { challenge });
  ws.on("error", () => ws.terminate());
  ws.once("close", () => {
    clearTimeout(lifetime);
    clearTimeout(timer);
    clearTimeout(offerTimer);
    if (hosts.get(ws.id) === ws) hosts.delete(ws.id);
    if (ws.partner && ws.partner.partner === ws) {
      ws.partner.partner = null;
      send(ws.partner, { left: true });
    }
  });
  ws.on("message", (raw, binary) => {
    try {
      if (binary || ws.readyState !== 1) return close(ws);
      const m = JSON.parse(raw);
      if (ws.id) {
        if (ws.listener && !ws.policy) {
          const good = (list) =>
            Array.isArray(list) &&
            list.length <= 256 &&
            list.every(
              (x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x),
            );
          if (
            !good(m.blocked) ||
            !good(m.visible) ||
            hosts.has(ws.id) ||
            (!publicIds && lookup.get(ws.pub)?.id !== ws.id)
          )
            return close(ws);
          clearTimeout(offerTimer);
          ws.policy = {
            blocked: new Set(m.blocked),
            visible: new Set(m.visible),
          };
          hosts.set(ws.id, ws);
          return send(ws, { listening: ws.id });
        }
        // One signed offer and answer only. Never a general message pipe.
        if (
          !ws.partner ||
          (!relayEnabled && m.description === "relay") ||
          ws.sent ||
          typeof m.description !== "string" ||
          m.description.length > 48000
        )
          return close(ws);
        clearTimeout(offerTimer);
        if (ws.listener && !ws.partner.sent) return close(ws);
        ws.sent = true;
        return send(ws.partner, { description: m.description });
      }
      if (
        raw.length > 2048 ||
        !["register", "listen", "join", "rename", "presence"].includes(m.op) ||
        typeof m.pub !== "string" ||
        typeof m.exchange !== "string" ||
        typeof m.signature !== "string" ||
        !/^[A-Za-z0-9+/]{87}=$/.test(m.pub) ||
        !/^[A-Za-z0-9+/]{87}=$/.test(m.exchange) ||
        typeof m.target !== "string" ||
        !/^([0-9]{9})?$/.test(m.target)
      )
        return close(ws);
      const pub = createPublicKey({
        key: {
          kty: "EC",
          crv: "P-256",
          x: Buffer.from(m.pub, "base64").subarray(1, 33).toString("base64url"),
          y: Buffer.from(m.pub, "base64").subarray(33).toString("base64url"),
        },
        format: "jwk",
      });
      if (
        Buffer.from(m.pub, "base64").toString("base64") !== m.pub ||
        Buffer.from(m.pub, "base64")[0] !== 4 ||
        !verify(
          "sha256",
          Buffer.from(
            JSON.stringify([challenge, m.op, m.target, m.pub, m.exchange]),
          ),
          { key: pub, dsaEncoding: "ieee-p1363" },
          Buffer.from(m.signature, "base64"),
        )
      )
        return close(ws);
      const exchange = Buffer.from(m.exchange, "base64");
      if (exchange[0] !== 4 || exchange.toString("base64") !== m.exchange)
        return close(ws);
      createPublicKey({
        key: {
          kty: "EC",
          crv: "P-256",
          x: exchange.subarray(1, 33).toString("base64url"),
          y: exchange.subarray(33).toString("base64url"),
        },
        format: "jwk",
      });
      if (publicIds && !["listen","join"].includes(m.op)) return close(ws);
      let id = publicIds ? publicId(m.pub) : lookup.get(m.pub)?.id;
      if (!id && m.op === "register" && allow("new/" + ip, 30, 3600000)) {
        do {
          id = String(randomInt(100000000, 1000000000));
        } while (select.get(id));
        register.run(id, m.pub);
      }
      if (!id) return close(ws);
      clearTimeout(timer);
      ws.id = id;
      ws.exchange = m.exchange;
      ws.pub = m.pub;
      ws.claim = { challenge, signature: m.signature };
      if (m.op === "presence") {
        if (!allow("presence/" + id, 10)) return close(ws);
        const available = [];
        for (const h of hosts.values()) {
          if (h.partner || h.readyState !== 1) continue;
          const key = entry(h, ws.pub);
          if (h.policy.visible.has(key) && !h.policy.blocked.has(key))
            available.push([h.id, h.pub]);
        }
        send(ws, { available });
        return close(ws, 1000);
      }
      if (m.op === "rename") {
        if (
          !allow("rename/" + ip, 5) ||
          hosts.has(id) ||
          (m.target && select.get(m.target))
        )
          return close(ws);
        if (m.target) id = m.target;
        else
          do {
            id = String(randomInt(100000000, 1000000000));
          } while (select.get(id));
        change.run(id, m.pub);
      }
      if (m.op === "register" || m.op === "rename") {
        send(ws, { id });
        return close(ws, 1000);
      }
      if (m.op === "listen") {
        if (hosts.has(id)) return close(ws);
        ws.listener = true;
        offerTimer = setTimeout(() => close(ws), 10000);
        return send(ws, { policy: true });
      }
      if (!allow("join/" + ip, 25) || !allow("guest/" + id, 8))
        return close(ws);
      const host = hosts.get(m.target);
      if (
        !host ||
        host.readyState !== 1 ||
        host.partner ||
        host.id === id ||
        host.policy.blocked.has(entry(host, ws.pub)) ||
        !allow("ask/" + host.id, 8)
      )
        return close(ws);
      if (!allow("source/" + ip + "/" + host.id, 5)) return close(ws);
      host.partner = ws;
      ws.partner = host;
      host.sent = false;
      const room = (ws.room = random());
      if (relayEnabled) issue.run(sign(room), Date.now() + 150000);
      offerTimer = setTimeout(() => close(ws), 15000);
      for (const side of [ws, host]) {
        const role = side === host ? "h" : "g";
        send(side, {
          ...side.partner.claim,
          room,
          ticket: relayEnabled ? sign(role + room) : null,
          peer: side.partner.id,
          exchange: side.partner.exchange,
          identity: side.partner.pub,
          own: side.id,
        });
      }
    } catch {
      close(ws);
    }
  });
});
server.listen(Number(process.env.PORT || 9080),
  publicIds && !local && process.env.REMOQ_CONTAINER === "1" ? "0.0.0.0" : "127.0.0.1");
