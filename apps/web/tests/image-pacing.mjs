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

for (const rate of [40,20,5]) {
  const q=new ImagePacing();
  q.setRate(0,rate);
  q.record(0,Math.min(42000,62000-rate*1000),true);
  q.record(0,24000,true);
  q.input(10);
  const ordinary=q.delay(10,true);
  assert.equal(ordinary,24000/rate-10);
  q.input(10,true);
  assert.equal(q.delay(10,true),0);
  assert.equal(q.delay(10,true,3073),ordinary);
  assert.equal(q.delay(10,true,512),0);
  console.log(rate,"KB/s, 512-byte response eligibility (ms)",ordinary,"->",q.delay(10,true,512));
  for(let i=0;i<6;i++){
    q.input(10,true);
    assert.equal(q.delay(10,true,512),0);
    q.record(10,512,true);
  }
  q.input(10,true);
  assert.equal(q.delay(10,true,1),ordinary+3072/rate);
  assert.equal(q.delay(10,true),ordinary+3072/rate);
  assert.equal(q.delay(6000,true),0);
}
const full=new ImagePacing();
full.record(0,42000,true);
full.record(0,42018,true);
full.input(0,true);
assert.equal(full.delay(0,true,64),3.2);
assert.equal(full.delay(4,true,64),0);
assert.equal(full.delay(501,true,64)>0,true);
for(const [rate,bitrate] of [[40,160000],[17,96000],[9,56000],[4,32000]]){
  full.setRate(600,rate);
  assert.equal(full.motionBitrate,bitrate);
}
// Continuous input must never accumulate new credit. Alternate small patches
// with large updates to exercise the pre-capture and post-encode checks.
for (const rate of [1,5,20,40]) {
  const budget=new ImagePacing();
  budget.setRate(0,rate);
  let sent=0, sequence=0;
  for(let now=0;now<60000;now++){
    budget.input(now,true);
    const bytes=[42018,64,320,2800,10000][sequence%5];
    if (budget.delay(now,true)>0 || budget.delay(now,true,bytes)>0) continue;
    budget.record(now,bytes,true);
    sent+=bytes;
    sequence++;
    assert.ok(sent<=Math.min(42000,62000-rate*1000)+rate*now+42018);
  }
  assert.ok(sent>=rate*59000);
}
console.log("Continuous priority input stays inside the original burst and sustained allowance");

{
const width=1440, height=810;
const original=new Uint32Array(width*height).fill(0xffffffff);
const edited=original.slice();
for(let y=0;y<height;y++){
  const row=y*width;
  if(y<55||y>=755)edited.fill(0xff000000,row,row+width);
  else {
    edited.fill(0xff000000,row,row+54);
    edited.fill(0xff000000,row+1386,row+width);
  }
}
const patch=fills(original,edited,width,damage(original,edited,width));
assert.equal(patch.byteLength,45);
const copy=original.slice();
drawFills({width,height,getContext(){return {fillRect(x,y,w,h){
  assert.equal(this.fillStyle,"rgb(0,0,0)");
  for(let i=y;i<y+h;i++)copy.fill(0xff000000,i*width+x,i*width+x+w);
}}}},patch.subarray(1));
assert.deepEqual(copy,edited);
assert.equal(fills(original,new Uint32Array(width*height).fill(0xff000000),width,{x:0,y:0,w:width,h:height}),undefined);
console.log("Large border update exactly reconstructed in 45 bytes. Oversized fill falls back.");
}
