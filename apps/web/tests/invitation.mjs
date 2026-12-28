import assert from "node:assert/strict";
import { issue, inviteURL, parse } from "../src/invite.ts";
const real = Date.now;
const start = real();
try {
  Date.now = () => start;
  const id = "123456789",
    v = issue(id);
  assert.notEqual(v.key, issue(id).key);
  assert.throws(() => issue("invalid"));
  const url = new URL(inviteURL(v));
  assert.equal(url.origin, "https://remoq.vercel.app");
  assert.equal(url.pathname, "/");
  assert.equal(url.search, "");
  assert.deepEqual(parse(url.hash), v);
  assert.equal(parse(url.hash + "x"), undefined);
  assert.equal(parse(url.hash.slice(0, -1)), undefined);
  Date.now = () => start + 299999;
  assert.deepEqual(parse(url.hash), v);
  Date.now = () => start + 300000;
  assert.equal(parse(url.hash), undefined);
  console.log(
    "Private fragment, key uniqueness, invalid link and expiry checks passed",
  );
} finally {
  Date.now = real;
}
