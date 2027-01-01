// Remoq attended assistance. No outbound connections, URLs, storage or file transfer.
// The signed identity exchange matches registry.ts. All room state is instance-local.
import http from "node:http";
import { randomBytes, createHash, createPublicKey, verify } from "node:crypto";
import { WebSocketServer } from "ws";

export const config = {maxDuration:300};
const server = http.createServer((_,res)=>res.writeHead(426,{"Cache-Control":"no-store"}).end());
const hub = new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:42032});
const hosts = new Map(), limits = new Map(), pendingRecovery = new Map();
const origins = new Set(["file://","https://remoq.vercel.app"]);
if(process.env.VERCEL_ENV==="preview") origins.add("https://"+process.env.VERCEL_URL);
if(!process.env.VERCEL && process.env.REMOQ_TEST==="1") origins.add("http://127.0.0.1:5194");
const hash=s=>createHash("sha256").update(s).digest();
const nonce=()=>randomBytes(32).toString("hex");
function budget(k,n,window,amount=1) {
  const now=Date.now();
  let b=limits.get(k);
  if(!b || b.until<=now) {
    if(limits.size>=4096) return false;
    limits.set(k,b={until:now+window,left:n});
  }
  return (b.left-=amount)>=0;
}
setInterval(()=>{for(const [k,v] of limits)if(v.until<=Date.now())limits.delete(k)},60000).unref();
// Share available headroom between live senders. The server still enforces
// the independent abuse limits; this hint never carries session data.
function advise(host) {
  const now=Date.now(), total=limits.get("total");
  if(!host.flow || !total || now<host.nextHint)return;
  host.nextHint=now+2000;
  let active=0;
  for(const c of hub.clients)if(c.host && c.session?.phase==="live")active++;
  const remaining=Math.max(1,total.until-now);
  // Use spare burst capacity for motion, then reserve time for interaction
  // and control traffic instead of racing toward the hourly cut-off.
  const spare=Math.max(0,total.left-5*remaining);
  const rate=Math.max(1,Math.min(40,Math.floor(
    (0.76*total.left/remaining+spare/160000)/Math.max(1,active))));
  if(host.rate!==rate && host.readyState===1){
    host.rate=rate;
    host.send("pace:"+rate);
  }
}
function point(raw) {
  if(typeof raw!=="string" || !/^[A-Za-z0-9+/]{87}=$/.test(raw))throw Error();
  const key=Buffer.from(raw,"base64");
  if(key[0]!==4 || key.toString("base64")!==raw)throw Error();
  return createPublicKey({format:"jwk",key:{kty:"EC",crv:"P-256",
    x:key.subarray(1,33).toString("base64url"),y:key.subarray(33).toString("base64url")}});
}
server.on("upgrade",(req,sock,head)=>{
  const ip=process.env.VERCEL?req.headers["x-real-ip"]:sock.remoteAddress;
  if(!ip || !origins.has(req.headers.origin) || hub.clients.size>=64 ||
     req.url.split("?")[0]!=="/api/attended" || !budget("ip/"+ip,45,60000))
    return sock.destroy();
  hub.handleUpgrade(req,sock,head,ws=>hub.emit("connection",ws));
});
const send=(s,data)=>s.send(JSON.stringify(data));
hub.on("connection",s=>{
  const challenge=nonce();
  const end=(code=1008)=>{
    s.close(code);
    s.partner?.close(code);
  };
  let timer, pending;
  function clearPending(){
    if(pending && pendingRecovery.get(s.slot)===pending)pendingRecovery.delete(s.slot);
    pending=undefined;
  }
  function expire(ms){clearTimeout(timer);s.timer=timer=setTimeout(()=>end(4001),ms)}
  expire(12000);
  s.on("error",()=>s.terminate());
  s.once("close",code=>{
    clearTimeout(timer);
    clearPending();
    if(hosts.get(s.slot)===s)hosts.delete(s.slot);
    s.partner?.close([4100,4101,4102].includes(code) ? code : 4003);
  });
  send(s,{challenge});
  s.on("message",(data,binary)=>{
    try{
      if(s.readyState!==1)return;
      if(!s.id){
        if(binary||data.length>1536)return end();
        const {op,pub,exchange,signature,target,rejoin}=JSON.parse(data);
        if(rejoin!==undefined && (typeof rejoin!=="string" || !/^[a-f0-9]{64}$/.test(rejoin)))return end();
        if(!["listen","join"].includes(op)||typeof target!=="string"||
           (op==="listen"?target!=="":!/^\d{9}$/.test(target)) ||
           typeof signature!=="string" || !verify("sha256",
             Buffer.from(JSON.stringify([challenge,op,target,pub,exchange,...(rejoin?[rejoin]:[])])),
             {key:point(pub),dsaEncoding:"ieee-p1363"},Buffer.from(signature,"base64")))return end();
        point(exchange);
        s.id=String(100000000+hash(pub).readUInt32BE(0)%900000000);
        s.identity={challenge,signature,identity:pub,exchange};
        s.host=op==="listen";
        // Private recovery slots never compete with the public nine-digit listener.
        s.slot=rejoin || (s.host?s.id:target);
        if(s.host)return send(s,{policy:true});
        const match=()=>{
          clearPending();
          if(s.readyState!==1)return;
          const h=hosts.get(s.slot);
          if(!h||h.id!==target||h.readyState!==1||h.partner||s.id===target||
             h.blocked.has(hash(h.identity.challenge+pub).toString("hex"))||
             !budget("calls/"+target,6,60000)||!budget("guest/"+s.id,8,60000))return end(4404);
          const room=nonce();
          s.partner=h; h.partner=s;
          s.session=h.session={phase:"joining"};
          clearTimeout(h.timer); // The standby lease no longer applies after pairing.
          expire(20000);
          for(const user of [h,s])send(user,{...user.partner.identity,own:user.id,peer:user.partner.id,room,ticket:nonce()});
        };
        // A guest needs one signed exchange, but the host must also send
        // its block policy. Wait only on a signed, private recovery slot.
        // Keep one waiter per slot and never buffer media or input.
        if(rejoin && !hosts.has(rejoin)){
          if(pendingRecovery.has(rejoin))return end(4404);
          pending=match;
          pendingRecovery.set(rejoin,match);
          clearTimeout(timer);
          s.timer=timer=setTimeout(()=>{clearPending();end(4404)},2000);
          return;
        }
        match();
        return;
      }
      if(s.host&&!s.blocked){
        if(binary||data.length>20000||hosts.has(s.slot))return end();
        const {blocked}=JSON.parse(data);
        if(!Array.isArray(blocked)||blocked.length>256||blocked.some(k=>typeof k!=="string"||!/^[a-f0-9]{64}$/.test(k)))return end();
        s.blocked=new Set(blocked); hosts.set(s.slot,s);
        expire(275000);
        send(s,{listening:s.id});
        pendingRecovery.get(s.slot)?.();
        return;
      }
      const peer=s.partner, session=s.session;
      if(!peer||!session)return end();
      // A final in-flight packet must not replace a peer close with 1008.
      // The close handler forwards explicit disconnect or transport recovery.
      if(peer.readyState!==1)return;
      if(!binary){
        if(data.length>100)return end();
        const {action,flow}=JSON.parse(data);
        if(session.phase==="joining" && action==="ready" && !s.joined){
          s.joined=true;
          s.flow=s.host && flow===true;
          if(peer.joined){
            session.phase="keys";
            s.send("paired");peer.send("paired");
          }
          return;
        }
        if(s.host && s.pending && session.phase==="approval" && action==="approve"){
          session.phase="live";
          // Keep the approval deadline until the authenticated grant arrives.
          return;
        }
        return end();
      }
      // One key contribution each, one guest request, then a host decision.
      // Only an approved host can publish screen samples.
      const kind=data[0], size=data.length;
      if(kind===5 && size===33 && !s.keySent && session.phase==="keys"){
        s.keySent=true;
        if(peer.keySent)session.phase="request";
      }else if(kind===0 && size>=18 && size<=1024 && !s.host && session.phase==="request"){
        session.phase="approval"; expire(90000);
      }else if(kind===0 && size>=18 && size<=512 && s.host && session.phase==="approval" && !s.pending){
        s.pending=true;
      }else if(session.phase==="live"){
        if(!((kind===1 && s.host && size<=42018 && size>=18) ||
             (kind===0 && size>=18 && size<=8210) ||
             ((kind===2||kind===3)&&size===26) ||
             (kind===4 && !s.host && size===20)))return end();
      }else return end();
      if(peer.bufferedAmount>131072 ||
         !budget("total",24000000,3600000,size)||
         !budget("events/"+s.id,450,1000)||
         !budget("data/"+s.id,s.host?110000:24000,1000,size))return end(4002);
      peer.send(data,{binary:true});
      if(s.host && session.phase==="live")advise(s);
      if(kind===0 && s.host && session.phase==="live" && !s.granted){
        s.granted=true; clearTimeout(peer.timer);
      }
    }catch{end()}
  });
});
export default server;
