const assert = require("node:assert/strict");
const base = "http://127.0.0.1:9080/poll/signal/?transport=polling&EIO=4";
const headers = {
  Origin: "http://127.0.0.1:5194",
  "X-Remoq-Session": crypto.randomUUID(),
};
async function denied(url, changes) {
  const response = await fetch(url, {
    headers: { ...headers, ...changes },
    signal: AbortSignal.timeout(3000),
  });
  assert.equal(response.status, 403);
}
(async () => {
  await denied(base, { Origin: "https://other.invalid" });
  await denied(base, { Origin: "null", "X-Remoq-Desktop": "1" });
  await denied(base, { "X-Remoq-Session": "" });
  await denied(base + "&j=1");
  await denied(base + "&transport=websocket");
  const opening = await fetch(base, { headers });
  assert.equal(opening.status, 200);
  assert.equal(opening.headers.get("cache-control"), "no-store");
  const { sid } = JSON.parse((await opening.text()).slice(1));
  assert.ok(sid);
  const path = base + "&sid=" + encodeURIComponent(sid);
  await denied(path, { "X-Remoq-Session": crypto.randomUUID() });
  await denied(path, { Origin: "file://" });
  await denied(path + "&sid=second");
  assert.equal(
    (await fetch(path, { headers, method: "POST", body: "1" })).status,
    200,
  );
  console.log("Polling origin, handshake and session binding passed");
})();
