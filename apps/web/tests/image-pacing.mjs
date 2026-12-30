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

import { damage } from "../src/damage.ts";
for (const width of [1, 5, 16, 31]) {
  const a = new Uint32Array(width * 7);
  const b = a.slice();
  assert.equal(damage(a,b,width), undefined);
  for (let i=0; i<b.length; i++) {
    b[i] = 1;
    const {x,y,w,h} = damage(a,b,width);
    assert.ok(x>=0 && y>=0 && x+w<=width && y+h<=7);
    assert.ok(x<=i%width && x+w>i%width && y<=Math.floor(i/width) && y+h>Math.floor(i/width));
    b[i] = 0;
  }
  b[0] = b[b.length-1] = 1;
  assert.deepEqual(damage(a,b,width), {x:0,y:0,w:width,h:7});
}
const interactive = new ImagePacing();
interactive.record(0, 40000, true);
assert.equal(interactive.delay(60, true), 0);
interactive.record(60, 40000, true);
interactive.input(61);
assert.ok(interactive.delay(61, true)>1700);
console.log("Region bounds and one-time startup credit passed");

import {fills, drawFills} from "../src/damage.ts";
import {typeGlyph} from "../src/remote-key.ts";
const before=new Uint32Array(600).fill(0xff000000);
const after=before.slice();
for(let y=0;y<20;y++) {
  after[y*30+1]=0xff1100ff;
  after[y*30+29]=0xff445566;
}
const packet=fills(before,after,30,damage(before,after,30));
assert.equal(packet.length,23);
const draws=[];
const canvas={width:30,height:20,getContext:()=>({fillRect(...rect){draws.push(rect)}})};
drawFills(canvas,packet.subarray(1));
assert.deepEqual(draws,[[1,0,1,20],[29,0,1,20]]);
assert.throws(()=>drawFills(canvas,packet.subarray(2)));
assert.throws(()=>drawFills({...canvas,width:29},packet.subarray(1)));
const complex=after.map((_,i)=>0xff000001+i);
assert.equal(fills(before,complex,30,damage(before,complex,30)),undefined);
for(let i=32;i<127;i++) {
  const ch=String.fromCharCode(i), events=[];
  typeGlyph(ch,e=>events.push(e));
  assert.equal(events.find(e=>e.glyph)?.glyph,ch);
  assert.deepEqual(events.filter(e=>e.down).map(e=>e.key),events.filter(e=>!e.down).map(e=>e.key).reverse());
}
for(const invalid of ["\n","Ctrl","a\nb",""])typeGlyph(invalid,()=>assert.fail("invalid key"));
console.log("Compact rectangles, malformed updates and printable key pairs passed");
const guided=new ImagePacing();
guided.setRate(0,40);
guided.record(0,42000,true);
assert.equal(guided.delay(0,true),500);
guided.setRate(250,5);
assert.equal(guided.delay(250,true),2000);
for(const n of [0,41,Infinity,NaN]) guided.setRate(250,n);
assert.equal(guided.delay(250,true),2000);
console.log("Rate changes preserve outstanding image debt");
