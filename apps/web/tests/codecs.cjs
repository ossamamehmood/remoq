// Local synthetic text workload. No remote connection or desktop capture.
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium'});
 try{
 const page=await browser.newPage();
 await page.route("https://fixture.test/",r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
 await page.goto("https://fixture.test/");
 for(const codec of ['vp8','vp09.00.41.08','av01.0.08M.08','avc1.42002a']){
 console.log(await page.evaluate(async codec=>{
 const width=1440,height=810,config={codec,width,height,latencyMode:'realtime',bitrateMode:'variable',bitrate:160000,framerate:30};
 if(!await VideoEncoder.isConfigSupported(config).then(c=>c.supported).catch(()=>false))return {codec,supported:false};
 const canvas=new OffscreenCanvas(width,height),ctx=canvas.getContext('2d');
 const sizes=[],times=[],errors=[];
 const refs=new Map(),quality=[];
 const view=new OffscreenCanvas(width,height).getContext("2d",{willReadFrequently:true});
 const decoder=new VideoDecoder({output:f=>{
  const ref=refs.get(f.timestamp);
  view.drawImage(f,0,0);
  const pixels=view.getImageData(90,88,980,190).data;
  let error=0;
  for(let i=0;i<ref.length;i+=4)error+=(pixels[i]-ref[i])**2;
  quality.push(10*Math.log10(255*255/(error*4/ref.length)));
  refs.delete(f.timestamp);
  f.close();
 },error:e=>errors.push(e.message)});
 let piece;
 const enc=new VideoEncoder({output:(chunk,meta)=>{
  if(meta.decoderConfig)decoder.configure(meta.decoderConfig);
  sizes.push(chunk.byteLength);piece=chunk;
 },error:e=>errors.push(e.message)});
 enc.configure(config);
 for(let i=0;i<36 && !errors.length;i++){
  ctx.setTransform(1.8,0,0,1.8,0,0);ctx.fillStyle='#bcff55';ctx.fillRect(0,0,800,450);
  ctx.fillStyle='#202330';ctx.fillRect(30,30,740,400);ctx.fillStyle='#fafafa';ctx.font='16px monospace';
  for(let j=0;j<15;j++){
    const line=j+Math.floor(i*12/26);
    ctx.fillText('Line '+line+'  Budget approval and notes for the project '+(line%5),50,72+j*26-i*12%26);
  }
  refs.set(Math.round(i*1e6/30),ctx.getImageData(90,88,980,190).data);
  const start=performance.now();
  const f=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/30)});
  piece=undefined;enc.encode(f,{keyFrame:i===0});f.close();await enc.flush();
  times.push(performance.now()-start);
  if(piece)decoder.decode(piece);
  await new Promise(r=>setTimeout(r,10));
 }
 if(decoder.state==='configured')await decoder.flush();
 if(enc.state!=='closed')enc.close();
 if(decoder.state!=='closed')decoder.close();
 const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
 return {codec,errors,redPSNR:median(quality),frames:sizes.length,first:sizes[0],max:Math.max(...sizes),median:median(sizes),ms:median(times),kbps:sizes.reduce((a,b)=>a+b,0)*8/1200};
 },codec).catch(e=>e.message));
 }
 }finally{await browser.close()}
})();
