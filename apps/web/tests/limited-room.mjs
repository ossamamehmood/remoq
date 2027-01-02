// Reproducible loopback stress case. Run this instead of the ordinary
// attended room in a dedicated Node process. No public listener.
import assert from "node:assert/strict";
import {WebSocket} from "ws";

assert.equal(process.env.REMOQ_TEST,"1");
assert.ok(!process.env.VERCEL && !process.env.VERCEL_ENV);
const {default:room}=await import("../api/attended.js");
const original=WebSocket.prototype.send;
WebSocket.prototype.send=function(payload, ...args){
  // Leave the admission handshake and server abuse limits untouched.
  // Only add propagation delay to binary records. Ordered delivery, no
  // packet loss or congestion simulation. Clamp the sender hint downward.
  if(typeof payload==="string" && /^pace:\d+$/.test(payload))
    payload="pace:"+Math.min(8,Number(payload.slice(5)));
  if(args[0]?.binary===true){
    setTimeout(()=>{
      if(this.readyState===WebSocket.OPEN)original.call(this,payload,...args);
    },394);
    return;
  }
  return original.call(this,payload,...args);
};
room.listen(9080,"127.0.0.1");
