// Serve only the local production bundle. No inbound connection on a network interface.
import http from "node:http";
import { randomBytes } from "node:crypto";
import { readFile, access } from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { extname } from "node:path";
// Installed companions can only start the matching local CLI from the package.
const packaged = import.meta.url.endsWith("/reviewed-host.mjs");
const transport=packaged ? "" : (await import("./transport/origin.mjs")).transportOrigin(process.env.VITE_REMOQ_ORIGIN);
const nativeDir = packaged
  ? process.platform === "darwin"
    ? "../MacOS/"
    : "./"
  : "../../target/release/";
const binary = fileURLToPath(
  new URL(
    nativeDir + (process.platform === "win32" ? "remoq.exe" : "remoq"),
    import.meta.url,
  ),
);
await access(binary);
const base = new URL(packaged ? "./" : "./dist/", import.meta.url);
await access(new URL(packaged ? "panel.html" : "index.html", base));
const key = randomBytes(24).toString("hex");
let session,
  pending,
  authority,
  deadline = 0,
  used = false;
function stop() {
  const p = session;
  session = undefined;
  clearTimeout(pending?.timer);
  pending?.finish(false);
  pending = undefined;
  p?.kill();
}
function launch() {
  const child = spawn(binary, ["agent", "mcp"], {
    stdio: ["pipe", "pipe", "inherit"],
    windowsHide: true,
  });
  session = child;
  used = true;
  child.stdin.on("error", stop);
  child.once("error", stop);
  child.once("exit", () => {
    if (session === child) stop();
  });
  createInterface({ input: child.stdout }).on("line", (line) => {
    try {
      const reply = JSON.parse(line);
      if (!pending || pending.id !== reply.id) return stop();
      const ok = !!reply.result?.content && !reply.result.isError;
      clearTimeout(pending.timer);
      pending.finish(ok);
      pending = undefined;
    } catch {
      stop();
    }
  });
}
function invoke(name, args) {
  return new Promise((finish) => {
    const id = randomBytes(12).toString("hex");
    pending = { id, finish, timer: setTimeout(stop, 40000) };
    session.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: { name, arguments: args },
      }) + "\n",
    );
  });
}
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".mp4": "video/mp4",
  ".vtt": "text/vtt",
};
const server = http.createServer(
  { requestTimeout: 8000, headersTimeout: 5000 },
  async (req, res) => {
    function send(status, data = "") {
      if (!res.destroyed) res.writeHead(status).end(data);
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    if (req.headers.host !== authority) return send(403);
    try {
      if (req.method === "GET") {
        if (packaged) {
          if (req.url !== "/") return send(404);
          const panel = await readFile(new URL("panel.html", base), "utf8");
          res.setHeader("X-Frame-Options", "DENY");
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          return send(
            200,
            panel
              .replace('data-panel="local"', 'data-panel="reviewed"')
              .replace("connect-src https:", "connect-src 'self' https:"),
          );
        }
        const path = req.url === "/" ? "index.html" : req.url.slice(1);
        const mime = types[extname(path)];
        if (!mime || !/^((assets|film)\/)?[a-zA-Z0-9_.-]+$/.test(path))
          return send(404);
        if (path !== "console.html")
          res.setHeader(
            "Content-Security-Policy",
            `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://0.peerjs.com wss://0.peerjs.com ${transport}; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`,
          );
        res.setHeader("Content-Type", mime);
        return send(200, await readFile(new URL(path, base)));
      }
      if (
        req.method !== "POST" ||
        req.url !== "/action" ||
        req.headers.origin !== "http://" + authority ||
        req.headers["x-remoq"] !== key ||
        req.headers["content-type"] !== "application/json"
      )
        return send(403);
      const n = Number(req.headers["content-length"]);
      if (!Number.isSafeInteger(n) || n < 1 || n > 2048) return send(413);
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) body += chunk;
      const { kind, x, y, text } = JSON.parse(body);
      if (kind === "stop") {
        used = true;
        stop();
        return send(204);
      }
      if (pending) return send(409);
      res.on("close", () => {
        if (!res.writableEnded) stop();
      });
      if (kind === "connect" && !used) {
        launch();
        if (!(await invoke("remoq_connect", {}))) {
          stop();
          return send(403);
        }
        deadline = Date.now() + 600000;
        setTimeout(stop, 600000).unref();
        return send(204);
      }
      if (!session || Date.now() >= deadline) return send(403);
      if (
        kind === "click" &&
        [x, y].every((v) => Number.isInteger(v) && v >= 0 && v < 32768)
      )
        return send((await invoke("remoq_click", { x, y })) ? 204 : 403);
      if (
        kind === "type" &&
        typeof text === "string" &&
        /^[ -~]{1,256}$/.test(text)
      )
        return send((await invoke("remoq_type", { text })) ? 204 : 403);
      return send(400);
    } catch {
      send(400);
    }
  },
);
process.on("exit", stop);
process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
server.listen(0, "127.0.0.1", () => {
  authority = "127.0.0.1:" + server.address().port;
  console.log("Open http://" + authority + "/#connect");
  console.log("Private launcher token (never share): " + key);
  console.log(
    "Use once before creating an invitation. Hide this terminal before sharing. Ctrl+C stops local input.",
  );
});
