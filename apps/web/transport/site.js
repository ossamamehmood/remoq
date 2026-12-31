import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { transportOrigin } from "./origin.mjs";

// Only the packaged panel is served. Never map user paths to the filesystem.
export function directSite(local) {
  const html = readFileSync(new URL("../direct-build/panel.html", import.meta.url));
  const endpoint = html.toString("utf8").match(/; connect-src ([^; ]+); base-uri /)?.[1];
  if (!endpoint || !transportOrigin(endpoint, !local)) throw Error("Invalid direct build");
  const gzip = gzipSync(html);
  const tag = 'W/"' + createHash("sha256").update(html).digest("hex") + '"';
  return {
    origin: endpoint.replace(/^ws/, "http"),
    serve(req, res) {
      if (!["GET", "HEAD"].includes(req.method)) {
        res.writeHead(405, { Allow: "GET, HEAD" });
        return res.end();
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
      res.setHeader("Cache-Control", "private, no-cache");
      res.setHeader("Vary", "Accept-Encoding");
      res.setHeader("ETag", tag);
      if (req.headers["if-none-match"] === tag) {
        res.writeHead(304);
        return res.end();
      }
      const compressed = /(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers["accept-encoding"] || "");
      const body = compressed ? gzip : html;
      if (compressed) res.setHeader("Content-Encoding", "gzip");
      res.setHeader("Content-Length", body.length);
      res.end(req.method === "HEAD" ? undefined : body);
    },
  };
}
