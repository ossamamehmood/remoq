// Exercise the Remoq room protocol with disposable local device identities.
import {once} from "node:events";
import {generateKeyPairSync,sign,createHash} from "node:crypto";
import assert from "node:assert/strict";
import WebSocket from "ws";
process.env.REMOQ_TEST="1";
const {default:server}=await import("../api/attended.js");
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const url="ws://127.0.0.1:"+server.address().port+"/api/attended";
const next=async s=>JSON.parse((await once(s,"message"))[0]);
const send=(s,obj)=>s.send(JSON.stringify(obj));
const key=()=>{
  const pair=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
  const {x,y}=pair.publicKey.export({format:"jwk"});
  const pub=Buffer.concat([Buffer.from([4]),Buffer.from(x,"base64url"),Buffer.from(y,"base64url")]).toString("base64");
  return {...pair,pub};
};
async function join(target="",bad=false, rejoin="", signed=rejoin, identity=key()) {
  const socket=new WebSocket(url,{origin:"http://127.0.0.1:5194"});
  const {challenge}=await next(socket);
  const {pub,privateKey}=identity, exchange=key().pub, op=target?"join":"listen";
  const signature=sign("sha256",Buffer.from(JSON.stringify([bad?"stale":challenge,op,target,pub,exchange,...(signed?[signed]:[])])),
    {key:privateKey,dsaEncoding:"ieee-p1363"}).toString("base64");
  send(socket,{op,target,signature,pub,exchange,rejoin:rejoin||undefined});
  return socket;
}
async function pair() {
  const host=await join();
  assert.equal((await next(host)).policy,true);
  send(host,{blocked:[]});
  const {listening}=await next(host);
  const guest=await join(listening);
  const [a,b]=await Promise.all([next(host),next(guest)]);
  assert.equal(a.room,b.room);
  assert.equal(listening,b.peer);
  for(const s of [host,guest]) send(s,{action:"ready"});
  await Promise.all([once(host,"message"),once(guest,"message")]);
  for(const s of [host,guest]) s.send(Buffer.alloc(33,5));
  await Promise.all([once(host,"message"),once(guest,"message")]);
  guest.send(Buffer.alloc(48));
  await once(host,"message");
  host.send(Buffer.alloc(48));
  await once(guest,"message");
  return {host,guest};
}
try {
  const badOrigin=new WebSocket(url,{origin:"https://invalid.example"});
  await once(badOrigin,"error");
  const swapped=await join("",false,"a".repeat(64),"b".repeat(64));
  assert.equal((await once(swapped,"close"))[0],1008);
  const reserved=await join("",false,"c".repeat(64));
  assert.equal((await next(reserved)).policy,true);
  send(reserved,{blocked:[]});
  const {listening}=await next(reserved);
  const ordinary=await join(listening);
  assert.equal((await once(ordinary,"close"))[0],4404);
  reserved.close();
  // Guest completes its private claim before the host sends its policy.
  const identity=key(), slot="d".repeat(64);
  const target=String(100000000+createHash("sha256").update(identity.pub).digest().readUInt32BE(0)%900000000);
  const listener=await join("",false,slot,slot,identity);
  assert.equal((await next(listener)).policy,true);
  const early=await join(target,false,slot);
  const paired=Promise.race([next(early),once(early,"close").then(()=>null)]);
  await new Promise(resolve=>setTimeout(resolve,300));
  send(listener,{blocked:[]});
  assert.equal((await paired)?.peer,target);
  listener.close();
  early.close();
  const absent=await join(target,false,"e".repeat(64));
  assert.equal((await once(absent,"close"))[0],4404);
  const clean=await pair();
  const ended=once(clean.guest,"close");
  clean.host.close(4100);
  assert.equal((await ended)[0],4100);
  const stale=await join("",true);
  assert.equal((await once(stale,"close"))[0],1008);
  for(const scenario of ["preapproval","guestGrant","guestImage","oversize","burst"]) {
    const {host,guest}=await pair();
    const rejected=once(guest,"close");
    if(scenario==="preapproval")host.send(Buffer.alloc(64,1));
    else if(scenario==="guestGrant")send(guest,{action:"approve"});
    else {
      send(host,{action:"approve"});
      host.send(Buffer.alloc(64));
      await once(guest,"message");
      if(scenario==="guestImage")guest.send(Buffer.alloc(64,1));
      if(scenario==="oversize")host.send(Buffer.alloc(42019,1));
      if(scenario==="burst")for(let i=0;i<3;i++)host.send(Buffer.alloc(42018,1));
    }
    assert.equal((await rejected)[0],scenario==="burst"?4002:1008);
  }
  // An image or keyboard acknowledgment can already be in flight when
  // the other socket starts closing. Preserve its close reason.
  for(const code of [4003,4101,4003,4101]){
    const {host,guest}=await pair();
    send(host,{action:"approve"});
    host.send(Buffer.alloc(64));
    await once(guest,"message");
    const closed=once(host,"close");
    guest.close(code);
    host.send(Buffer.alloc(64));
    assert.equal((await closed)[0],code);
  }
  if (process.env.ROOM_SOAK) {
    const {host,guest}=await pair();
    send(host,{action:"approve"});
    host.send(Buffer.alloc(64));
    await once(guest,"message");
    const start=Date.now();
    for(let i=0;i<126;i++) {
      const received=once(guest,"message");
      host.send(Buffer.alloc(21000,1));
      assert.equal((await received)[0].length,21000);
      await new Promise(r=>setTimeout(r,1000));
    }
    const reply=once(host,"message");
    guest.send(Buffer.alloc(128));
    assert.equal((await reply)[0].length,128);
    console.log("Room carried 2646000 bytes and guest reply in ms", Date.now()-start);
    host.close();
  }
  console.log("Origins, signed claims, preapproval, guest restrictions, frame and rate limits passed");
} finally {server.close()}
