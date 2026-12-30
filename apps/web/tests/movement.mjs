import assert from "node:assert/strict";
import { attachViewer } from "../src/live.ts";
globalThis.window = new EventTarget();
const video = Object.assign(new EventTarget(), {
  videoWidth: 100,
  videoHeight: 100,
  getBoundingClientRect: () => ({ width: 100, height: 100, left: 0, top: 0 }),
});
let pending = true,
  next,
  now = 0;
globalThis.performance = { now: () => now };
globalThis.requestAnimationFrame = (callback) => {
  next = callback;
  return 1;
};
globalThis.cancelAnimationFrame = () => {
  next = undefined;
};
const events = [];
const stop = attachViewer(video, {
  movePending: () => pending,
  transmit: (event) => events.push(event),
});
const move = (clientX) =>
  video.dispatchEvent(
    Object.assign(new Event("pointermove"), { clientX, clientY: 25 }),
  );
for (let i = 0; i < 1000; i++) {
  move(i % 100);
  next();
}
assert.equal(events.length, 0);
pending = false;
next();
assert.deepEqual(events, [{ op: "move", u: 0.99, v: 0.25 }]);
pending = true;
move(20);
now += 300;
pending = false;
next();
assert.equal(events.length, 1);
move(12);
assert.equal(events.at(-1).u, 0.12);
pending = true;
move(3);
video.dispatchEvent(new Event("blur"));
assert.equal(next, undefined);
assert.equal(events.at(-1).op, "reset");
stop();
console.log(
  "Congested movement coalesced, stale movement dropped, blur cancels pending input",
);
events.length = 0;
pending = false;
const stopAgent = attachViewer(video, {
  movePending: () => pending,
  transmit: e => events.push(e),
}, true);
for (let i = 0; i < 100; i++) move(i);
assert.deepEqual(events.map(e => e.u), [0]);
next();
assert.deepEqual(events.map(e => e.u), [0, 0.99]);
stopAgent();
console.log("Agent hover burst preserves first and last positions");
events.length = 0;
const stopKeys = attachViewer(video, {transmit:event=>events.push(event),movePending:()=>false});
function press(key,code,mods={}) {
  for (const type of ["keydown","keyup"])
    video.dispatchEvent(Object.assign(new Event(type),{
      key,code,getModifierState:()=>false,...mods,
    }));
}
press("a","KeyA",{shiftKey:true});
press("1","Digit1",{shiftKey:true});
press("?","Slash",{shiftKey:true});
press("a","KeyA",{shiftKey:true,getModifierState:k=>k==="CapsLock"});
press("x","KeyX",{ctrlKey:true});
assert.equal(events.filter(e=>e.glyph).map(e=>e.glyph).join(""),"A!?a");
assert.equal(events.filter(e=>e.key==="Shift" && e.down).length,3);
assert.equal(events.at(-2).glyph,undefined);
assert.deepEqual(events.filter(e=>e.down).map(e=>e.key).sort(),events.filter(e=>!e.down).map(e=>e.key).sort());
stopKeys();
console.log("Shift modifiers, literal punctuation, Caps Lock and shortcuts passed");
