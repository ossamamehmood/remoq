// Local protocol contract. Generated fixtures only. No public addresses.
import WebSocket from "ws";
import { once } from "node:events";
import {
  generateKeyPairSync,
  createHash,
  sign,
  randomBytes,
} from "node:crypto";
import assert from "node:assert/strict";
import { transportOrigin } from "../transport/origin.mjs";
for (const invalid of [
  "",
  "ws://127.0.0.1:9090",
  "wss://remoq.vercel.app",
  "wss://example.com/relay",
  "wss://foo:bar@example.com",
  "wss://example.com?token=foo",
]) {
  assert.throws(() => transportOrigin(invalid, true));
}
assert.equal(
  transportOrigin("wss://relay.example.com", true),
  "wss://relay.example.com",
);
const url = "ws://127.0.0.1:" + Number(process.env.PORT || 9080);
const connect = (path) =>
  new WebSocket(url + "/" + path, { origin: "http://127.0.0.1:5178" });
const read = async (ws) => JSON.parse((await once(ws, "message"))[0]);
function device() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const { x, y } = publicKey.export({ format: "jwk" });
  const pub = Buffer.concat([
    Buffer.of(4),
    Buffer.from(x, "base64url"),
    Buffer.from(y, "base64url"),
  ]).toString("base64");
  return { pub, privateKey };
}
async function claim(d, op, target = "", reject = false, replay = null) {
  const ws = connect("signal");
  const { challenge } = await read(ws),
    pub = d.pub,
    exchange = device().pub;
  const signature = sign(
    "sha256",
    Buffer.from(JSON.stringify([challenge, op, target, pub, exchange])),
    { key: d.privateKey, dsaEncoding: "ieee-p1363" },
  ).toString("base64");
  const msg =
    replay || JSON.stringify({ op, target, pub, exchange, signature });
  ws.send(msg);
  if (reject) {
    assert.equal((await once(ws, "close"))[0], 4404);
    return;
  }
  if (op === "listen") {
    assert.equal((await read(ws)).policy, true);
    const digest = (d) =>
      createHash("sha256")
        .update(challenge + d.pub)
        .digest("hex");
    ws.send(JSON.stringify({ visible: [digest(b)], blocked: [digest(c)] }));
  }
  return { ws, msg, ...(await read(ws)) };
}
async function denied(data) {
  const ws = connect("relay");
  await once(ws, "open");
  ws.send(data);
  assert.equal((await once(ws, "close"))[0], 1008);
}
const c = device();
await claim(c, "register");
const a = device(),
  b = device();
const fresh = await claim(a, "register");
assert.notEqual((await claim(a, "rename")).id, fresh.id);
const first = await claim(a, "register"),
  second = await claim(b, "register");
assert.notEqual(first.id, second.id);
assert.equal((await claim(a, "register")).id, first.id);
await claim(a, "register", "", true, first.msg);
await claim(b, "rename", first.id, true);
const next = String(100000000 + (Number(first.id) % 900000000));
const { id } = await claim(a, "rename", next);
assert.equal(id, next);
await claim(b, "join", first.id, true);
const host = await claim(a, "listen");
assert.equal(host.listening, id);
assert.deepEqual((await claim(b, "presence")).available, [[id, a.pub]]);
assert.deepEqual((await claim(c, "presence")).available, []);
await claim(c, "join", id, true);
await claim(a, "listen", "", true);
await claim(a, "join", id, true);
const incoming = read(host.ws);
const guest = await claim(b, "join", id);
const call = await incoming;
assert.deepEqual((await claim(b, "presence")).available, []);
assert.equal(call.peer, second.id);
assert.equal(call.room, guest.room);
await claim(b, "join", id, true);
await denied("g" + guest.room + call.ticket);
await denied("h" + guest.room + randomBytes(32).toString("hex"));
const g = connect("relay");
await once(g, "open");
const token = "g" + guest.room + guest.ticket;
g.send(token);
assert.equal(String((await once(g, "message"))[0]), "ready");
g.close(4101);
await once(g, "close");
await denied(token);
const left = read(host.ws);
guest.ws.close();
assert.equal((await left).left, true);
host.ws.close();
console.log(
  "Passed registration, replay rejection, rename, collision, self-join, concurrent requests, ticket role and revocation",
);
