import assert from "node:assert/strict";
import { ImagePacing } from "../src/image-pacing.ts";
const p = new ImagePacing();
assert.equal(p.delay(0), 0);
p.record(0, 42000);
p.input(100);
assert.equal(p.delay(100), 2000); // input cannot cancel unsaved debt
assert.equal(p.delay(2100), 0);
p.record(2100, 0);
p.record(4200, 0); // idle credit available
assert.equal(p.delay(4200), 200);
p.input(4200);
assert.equal(p.delay(4200), 0);
p.record(4240, 42000);
assert.equal(p.delay(4240), 0);
p.record(4280, 42000);
assert.equal(p.delay(4280), 2060);
assert.equal(p.delay(6340), 0);
p.record(6340, 0);
assert.equal(p.delay(6340), 200);
let sent = 0;
for (let t = 0; t < 60000; t += 10) {
  p.input(t + 7000);
  if (p.delay(t + 7000) > 0) continue;
  p.record(t + 7000, 3000);
  sent += 3000;
}
assert.ok(sent <= 60000 * 20 + 42000 + 3000);
console.log(
  "Active refresh, idle budget, repeated input and sustained pacing passed",
);

// A responsive source can sample at its own cadence during input while
// enough unused budget remains. Sustained traffic is checked above.
const burst = new ImagePacing();
burst.record(0, 0);
burst.input(3000);
for (let i=0; i<32; i++) {
  const now = 3000 + i*6;
  assert.equal(burst.delay(now), 0);
  burst.record(now, 1000);
}
