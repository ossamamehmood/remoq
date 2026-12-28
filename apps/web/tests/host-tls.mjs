// Test-only TLS termination on the isolated host. No public port or proxy target.
import {createServer} from "node:tls";
import {connect} from "node:net";
import {readFileSync} from "node:fs";
const server=createServer({
  key:readFileSync("test.key"),cert:readFileSync("test.crt"),
  minVersion:"TLSv1.2",
},client=>{
  const upstream=connect(9080,"127.0.0.1");
  client.on("error",()=>upstream.destroy());
  upstream.on("error",()=>client.destroy());
  client.on("close",()=>upstream.destroy());
  upstream.on("close",()=>client.destroy());
  client.pipe(upstream).pipe(client);
});
server.listen(9443,"127.0.0.1");
