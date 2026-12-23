// A bounded two-party rendezvous. No HTTP forwarding, persistence or logging.
// Rooms are instance-local, so the joining side retries a miss during cold starts.
import http from "node:http";
import { WebSocketServer, WebSocket } from "ws";
export const config = { maxDuration: 300 };
const server = http.createServer((req, res) => {
  res.writeHead(426, { "Cache-Control": "no-store" });
  res.end("WebSocket required");
});
const rooms = new Map();
const MiB = 1024 * 1024;
const sockets = new WebSocketServer({
  server, maxPayload: 192 * 1024, perMessageDeflate: false,
  verifyClient: ({origin}) => ["file://", "https://remoq.vercel.app"].includes(origin) ||
    (process.env.VERCEL_ENV === "preview" && origin === "https://" + process.env.VERCEL_URL) ||
    (!process.env.VERCEL && ["http://127.0.0.1:5194", "http://127.0.0.1:5178"].includes(origin))
});
// Bound instantaneous egress without charging a long-lived room for past traffic.
let windowStart = Date.now(), traffic = 0;
sockets.on("connection", ws => {
  ws.on("error", () => ws.terminate());
  if (sockets.clients.size > 32) return ws.close(1013);
  let room, other, waiting = false, total = 0, packets = 0, tick = Date.now();
  const close = (code = 1000) => {
    if (ws.readyState === WebSocket.OPEN) ws.close(code);
    if (other?.readyState === WebSocket.OPEN) other.close(code);
  };
  const timer = setTimeout(() => close(4001), 25000);

  ws.once("close", code => {
    clearTimeout(timer);
    if (rooms.get(room) === ws) rooms.delete(room);
    close([4100,4101,4102,4002].includes(code) ? code : 4003);
  });
  ws.on("message", (data, binary) => {
    if (!room) {
      if (binary || data.length !== 65 || !/^[gh][a-f0-9]{64}$/.test(data.toString())) return close(1008);
      room = data.toString().slice(1);
      waiting = data[0] === 103;
      if (waiting) {
        if (rooms.has(room)) return close(4004);
        rooms.set(room, ws);
        ws.send("ready");
      } else {
        const guest = rooms.get(room);
        if (guest?.readyState !== WebSocket.OPEN) return close(4004);
        rooms.delete(room);
        other = guest;
        guest.emit("paired", ws);
        clearTimeout(timer);
        ws.send("paired");
      }
      return;
    }
    if (!other || other.readyState !== WebSocket.OPEN || !binary ||
        (waiting && data.length > 4096)) return close(1008);
    const now = Date.now();
    if (now - tick >= 1000) { tick = now; packets = total = 0; }
    if (now - windowStart >= 1000) { windowStart = now; traffic = 0; }
    total += data.length;
    traffic += data.length;
    if (++packets > (waiting ? 1200 : 600) || total > (waiting ? 0.5 : 8) * MiB ||
        traffic > 8 * MiB || other.bufferedAmount > MiB) return close(4002);
    other.send(data, {binary:true});
  });
  ws.once("paired", host => {
    clearTimeout(timer);
    other = host;
    ws.send("paired");
  });
});
export default server;
