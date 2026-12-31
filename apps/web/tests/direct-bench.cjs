// Optional local rd-bench adapter. No user desktop capture or external service.
const assert = require("node:assert/strict");
const path = require("node:path");

exports.mount=async (host,dir)=>{
  for(const name of ["index.html","texture.avif"]){
    await host.route("http://127.0.0.1:5194/workload/"+name+"*",route=>
      route.fulfill({path:path.resolve(dir,"workload",name)}));
  }
};

exports.capture=async ()=>{
  const frame=document.createElement("iframe");
  frame.style.cssText="position:fixed;top:0;left:0;width:1280px;max-width:none;height:720px;pointer-events:none;border:0";
  frame.src="/workload/index.html?mode=code_scroll&fps=60&ui=0";
  await new Promise(resolve=>{
    frame.onload=resolve;
    document.body.append(frame);
  });
  const canvas=frame.contentDocument.querySelector("#stage");
  if(canvas.width!==1280 || canvas.height!==720)throw Error("Unexpected source dimensions");
  const stream=canvas.captureStream(60);
  const [track]=stream.getVideoTracks();
  const settings=track.getSettings.bind(track);
  track.getSettings=()=>({...settings(),displaySurface:"monitor"});
  return stream;
};

exports.measure=async (guest,host)=>{
  const inspect=()=>host.evaluate(async()=>{
    const stats=await window.benchSender.getStats();
    for(const row of stats.values())if(row.type==="outbound-rtp" && row.kind==="video"){
      return {codec:stats.get(row.codecId)?.mimeType,frames:row.framesEncoded,
        seconds:row.totalEncodeTime,bytes:row.bytesSent,reason:row.qualityLimitationReason,
        input:stats.get(row.mediaSourceId)?.frames,scale:row.frameWidth};
    }
  });
  const before=await inspect();
  const checkpoints=[];
  const timer=setInterval(()=>void inspect().then(s=>checkpoints.push(s)).catch(()=>{}),3000);
  const result=await guest.evaluate(async()=>{
    const v=document.querySelector("video");
    const canvas=document.createElement("canvas");
    canvas.width=36;canvas.height=1;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    let last,invalid=0;
    const times=[],sizes=new Set();
    const start=performance.now();
    await new Promise(resolve=>{
      const tick=now=>{
        if(now-start>=32000)return resolve();
        sizes.add(v.videoWidth+"x"+v.videoHeight);
        ctx.drawImage(v,0,3,v.videoWidth,1,0,0,36,1);
        const p=ctx.getImageData(0,0,36,1).data;
        const byte=i=>{
          let value=0;
          for(let j=0;j<8;j++)value=value*2+Number(p[(2+8*i+j)*4]>127);
          return value;
        };
        const id=byte(1)*256+byte(2);
        let crc=0;
        for(let i=0;i<3;i++){
          crc^=byte(i);
          for(let j=0;j<8;j++)crc=((crc<<1)^((crc&128)?7:0))&255;
        }
        if(byte(0)>>4!==10 || crc!==byte(3)) invalid++;
        else if(id!==last){times.push(now-start);last=id}
        v.requestVideoFrameCallback(tick);
      };
      v.requestVideoFrameCallback(tick);
      setTimeout(resolve,32000);
    });
    const gaps=[...times,32000].map((t,i)=>t-(times[i-1]||0));
    return {sizes:[...sizes],invalid,unique:times.length,fps:times.length/32,
      freezes:gaps.filter(x=>x>200).length,worstGapMs:Math.max(...gaps)};
  });
  clearInterval(timer);
  const after=await inspect();
  if(!before || !after || result.freezes>0)console.log("Checkpoints",JSON.stringify(checkpoints));
  assert.ok(before && after,"WebRTC outbound video disappeared during measurement");
  const encoded=after.frames-before.frames;
  console.log(JSON.stringify({...result,codec:after.codec,reason:after.reason,
    encodedFPS:encoded/32,captureFPS:(after.input-before.input)/32,
    encodeMs:1000*(after.seconds-before.seconds)/encoded,kbps:(after.bytes-before.bytes)/4000}));
  if(process.env.RD_CODEC)assert.equal(after.codec,"video/"+process.env.RD_CODEC);
  assert.ok(result.unique>0);
  assert.ok(result.worstGapMs<1000,"Viewer stopped for at least one second");
};
