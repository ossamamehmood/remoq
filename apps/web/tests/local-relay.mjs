// Old protocol is restricted to loopback regression fixtures.
import http from "node:http";
import { attachRelay } from "../transport/relay.js";
const server = http.createServer();
const media = attachRelay((_, tag) => !tag);
server.on("upgrade", (req, socket, head) => {
  if (
    !["file://", "http://127.0.0.1:5178", "http://127.0.0.1:5194"].includes(
      req.headers.origin,
    )
  )
    return socket.destroy();
  media.handleUpgrade(req, socket, head, (ws) => media.emit("connection", ws));
});
export default server;
