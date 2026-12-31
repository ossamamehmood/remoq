// Model one 430 ms round trip per receipt. No network or desktop required.
import assert from "node:assert/strict";
import {Delivery} from "../src/delivery.ts";
const text="v1.20.0 encrypted — encrypted v1.20.0 ".repeat(4);
const received=[];
let packets=0;
const start=performance.now();
await new Promise((done,reject)=>{
  const q=new Delivery((seq,event)=>{
    packets++;
    if(event.op==="text")received.push(event.text);
    else if(event.down)received.push(event.glyph);
    setTimeout(()=>{
      q.ack(seq);
      if(!q.failure())done();
    },430);
  },()=>{},reject);
  q.resume(0,false);
  for(const key of text){
    q.key({op:"key",key,glyph:key,down:true,mods:0});
    q.key({op:"key",key,down:false,mods:0});
  }
});
assert.equal(received.join(""),text);
console.log(JSON.stringify({characters:text.length,packets,ms:Math.round(performance.now()-start)}));
assert.ok(packets<=10,"Plain printable bursts should use acknowledged batches");

// A lost receipt must never change a sequence which the host may have applied.
const sent=[];
const queue=new Delivery((seq,event)=>sent.push({seq,event}),()=>{},assert.fail);
queue.resume(0,false);
const tap=(key,mods=0)=>{
  queue.key({op:"key",key,down:true,mods,glyph:key});
  queue.key({op:"key",key,down:false,mods});
};
tap("x");
tap("A",1);
tap("c",2);
tap("—");
tap("y");
await new Promise(r=>setTimeout(r,180));
assert.deepEqual(sent.slice(0,6).map(s=>s.event.mods),[0,0,1,1,2,2]);
assert.deepEqual(sent[6],{seq:7,event:{op:"text",text:"—y"}});
queue.suspend();
tap("z");
queue.resume(6,false);
await new Promise(r=>setTimeout(r,100));
assert.deepEqual(sent[7],sent[6]);
assert.deepEqual(sent[8],{seq:8,event:{op:"text",text:"z"}});
queue.ack(8);
queue.close();
