import assert from "node:assert/strict";
import {publishedRelay} from "../transport/origin.mjs";
const origin = "wss://remoq-transport-test.onrender.com";
const using = value => publishedRelay(async (url,options) => {
  assert.equal(url,"https://raw.githubusercontent.com/ossamamehmood/remoq/main/deploy/transport/public-v1.json");
  assert.equal(options.redirect,"error");
  assert.equal(options.credentials,"omit");
  return Response.json({origin:value});
});
assert.equal(await using(origin),origin);
for (const bad of ["",null,0,origin+"/",origin+"?test",origin+":443",origin+".example.org",
  "wss://evil.onrender.com","wss://remoq.vercel.app","ws://127.0.0.1:9080"]) {
  assert.equal(await using(bad),"");
}
assert.equal(await publishedRelay(async()=>{throw Error()}),"");
assert.equal(await publishedRelay(async()=>new Response("not JSON")),"");
console.log("Public relay loading, validation and offline mode passed");
