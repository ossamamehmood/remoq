// Same signed directory and ticketed two-party relay, using HTTPS requests.
// No URL forwarding, arbitrary destinations, or storage of screen data.
import { Server } from "engine.io";
import { EventEmitter } from "node:events";

export function polling(target, origins, allow, maxClients, maxRecord) {
  const server = new Server({
    transports: ["polling"],
    allowUpgrades: false,
    httpCompression: false,
    maxHttpBufferSize: 512 * 1024,
    pingInterval: 15000,
    pingTimeout: 15000,
    cors: {
      origin: [...origins],
      methods: ["GET", "POST"],
      allowedHeaders: ["X-Remoq-Session", "Content-Type"],
      maxAge: 600,
    },
  });
  server.on("connection", (socket) => {
    const link = new EventEmitter();
    link.readyState = 1;
    link.bufferedAmount = 0;
    let code = 1006;
    link.close = (reason = 1000) => {
      if (link.readyState !== 1) return;
      code = reason;
      link.readyState = 2;
      socket.send("end:" + reason);
      socket.close();
    };
    link.terminate = () => socket.close(true);
    link.send = (value) => {
      if (link.readyState !== 1) return;
      link.bufferedAmount += Buffer.byteLength(value);
      if (link.bufferedAmount > 1024 * 1024) return link.close(4002);
      socket.send(value);
    };
    socket.on("drain", () => {
      link.bufferedAmount = 0;
    });
    socket.on("error", () => link.terminate());
    socket.once("close", () => {
      target.clients.delete(link);
      link.readyState = 3;
      link.emit("close", code);
    });
    socket.on("message", (data) => {
      if (link.readyState !== 1) return;
      if (
        typeof data === "string" &&
        /^end:(1000|400[0-4]|410[0-2])$/.test(data)
      )
        return link.close(Number(data.slice(4)));
      if (Buffer.byteLength(data) > maxRecord) return link.close(1009);
      link.emit("message", Buffer.from(data), typeof data !== "string");
    });
    target.clients.add(link);
    target.emit("connection", link, socket.request.remoqIP);
  });
  return (req, res, ip) => {
    res.setHeader("Cache-Control", "no-store");
    // Electron can omit Origin on file panel GETs. Never grant this header
    // through CORS or accept a null web origin. Every request still needs its key.
    const origin =
      req.headers.origin ??
      (req.headers["x-remoq-desktop"] === "1" ? "file://" : undefined);
    req.remoqOrigin = origin;
    const reject = () => {
      res.writeHead(403);
      res.end();
    };
    if (!ip || !origins.has(origin)) return reject();
    req.remoqIP = ip;
    if (req.method !== "OPTIONS") {
      const key = req.headers["x-remoq-session"];
      if (!/^[a-f0-9-]{36}$/.test(key || "")) return reject();
      const query = new URL(req.url, "https://localhost").searchParams;
      if (
        query.getAll("EIO").length !== 1 ||
        query.getAll("transport").length !== 1 ||
        query.get("EIO") !== "4" ||
        query.get("transport") !== "polling" ||
        query.has("j") ||
        query.getAll("sid").length > 1
      )
        return reject();
      const sid = query.get("sid");
      if (sid) {
        const initial =
          Object.hasOwn(server.clients, sid) && server.clients[sid].request;
        if (
          !initial ||
          initial.remoqOrigin !== origin ||
          initial.headers["x-remoq-session"] !== key
        )
          return reject();
      } else if (
        req.method !== "GET" ||
        target.clients.size >= maxClients ||
        !allow("ip/" + ip, 120)
      )
        return reject();
    }
    server.handleRequest(req, res);
  };
}
