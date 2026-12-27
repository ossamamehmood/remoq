// Loopback transport fixture. Advance only the server's wall clock. No screen data.
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import WebSocket from "ws";
import server from "./local-relay.mjs";
server.listen(0,"127.0.0.1");
await once(server,"listening");
const connect = () => new WebSocket("ws://127.0.0.1:"+server.address().port+"/api/relay",
  {origin:"http://127.0.0.1:5178"});
const guest=connect(), host=connect(), secondGuest=connect(), secondHost=connect(), original=Date.now;
try {
  await Promise.all([guest,host,secondGuest,secondHost].map(s=>once(s,"open")));
  const room=randomBytes(32).toString("hex");
  guest.send("g"+room);
  assert.equal(String((await once(guest,"message"))[0]),"ready");
  host.send("h"+room);
  await Promise.all([once(host,"message"),once(guest,"message")]);
  const payload=Buffer.alloc(128*1024);
  let time=Date.now();
  Date.now=()=>time;
  for (let n=0;n<520;n++) {
    time+=500;
    host.send(payload);
    const [data]=await once(guest,"message");
    assert.equal(data.length,payload.length);
  }
  // Hold the clock fixed. Two concurrent 5 MiB streams are individually
  // healthy, even when aggregate traffic crosses the old shared threshold.
  const room2=randomBytes(32).toString("hex");
  secondGuest.send("g"+room2);
  assert.equal(String((await once(secondGuest,"message"))[0]),"ready");
  secondHost.send("h"+room2);
  await Promise.all([once(secondHost,"message"),once(secondGuest,"message")]);
  time+=2000;
  async function deliver(sender,receiver,marker) {
    const chunk=Buffer.alloc(payload.length,marker);
    for(let n=0;n<40;n++){
      sender.send(chunk);
      const [data]=await once(receiver,"message",{signal:AbortSignal.timeout(2000)});
      assert.ok(data.equals(chunk));
    }
  }
  await Promise.all([deliver(host,guest,1),deliver(secondHost,secondGuest,2)]);
  console.log("Concurrent sessions delivered 5 MiB each without interference");
  host.close(4100);
  assert.equal((await once(guest,"close"))[0],4100);
  console.log("65 MiB in 260 simulated seconds, host termination propagated");
} finally {
  Date.now=original;
  secondHost.terminate();
  secondGuest.terminate();
  guest.terminate();
  host.terminate();
  server.close();
}
