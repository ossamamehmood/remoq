// Use the same validator in Vite, the panel CSP generator and both clients.
export function transportOrigin(value, required = false) {
  const message =
    "Set VITE_REMOQ_ORIGIN to the independent WSS origin (no path).";
  if (!value) {
    if (required) throw Error(message);
    return "";
  }
  if (!required && /^ws:\/\/127\.0\.0\.1:[0-9]+$/.test(value))
    return new URL(value).origin;
  const url = new URL(value);
  const host = url.hostname.replace(/\.+$/, "");
  if (
    url.origin !== value ||
    url.protocol !== "wss:" ||
    !/^[a-z0-9.-]+$/.test(host) ||
    !host.includes(".") ||
    /(^|\.)vercel\.app$/.test(host) ||
    host.startsWith("127.") ||
    host.endsWith(".localhost")
  )
    throw Error(message);
  return url.origin;
}

// Set only after the operator has verified a zero-spend provider and completed
// the public TLS smoke test. Never put a secret, URL path or placeholder here.
export const releaseCompatibility = "";
