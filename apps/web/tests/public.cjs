const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    args:process.env.VOICE_TEST?["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]:[],
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  const h = await b.newPage(),
    g = await b.newPage(process.env.TOUCH ? {
      hasTouch:true, isMobile:true, viewport:{width:390,height:844}
    } : {});
  if (process.env.TOUCH) await g.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = undefined;
    Element.prototype.requestFullscreen = undefined;
  });
  const mode = process.env.ROUTE;
  const benchDir=process.env.RD_BENCH;
  if(benchDir){
    assert.equal(mode,"direct");
    assert.ok(!process.env.ROOM_ORIGIN);
    assert.equal(process.env.ROOM_RECOVERY,"direct");
    await require("./direct-bench.cjs").mount(h,benchDir);
    for (const page of [g,h])await page.addInitScript(codec=>{
      // Only explicit comparison runs restrict codecs. The default path
      // exercises the application's own negotiation with no overrides.
      if(codec){
        const original=RTCRtpTransceiver.prototype.setCodecPreferences;
        RTCRtpTransceiver.prototype.setCodecPreferences=function(caps){
          return original.call(this,caps.filter(c=>c.mimeType==="video/"+codec || c.mimeType==="video/rtx"));
        };
      }
      const add=RTCPeerConnection.prototype.addTrack;
      RTCPeerConnection.prototype.addTrack=function(track,...streams){
        const sender=add.call(this,track,...streams);
        if(track.kind==="video")window.benchSender=sender;
        return sender;
      };
    },process.env.RD_CODEC);
  }
  let relays = 0, wsBytes = 0;
  const mixed=process.env.HTTP_ONLY==="guest";
  const httpOnly=mixed || process.env.HTTP_ONLY==="1";
  const requests=new Set();
  try {
    if(process.env.NO_ICE_POOL)await g.addInitScript(()=>{
      window.RTCPeerConnection=class extends RTCPeerConnection {
        constructor(config){
          if(config?.iceCandidatePoolSize) {
            window.poolRejected=true;
            throw new TypeError("Candidate pooling unsupported");
          }
          super(config);
        }
      };
    });
    if (mode === "disabled")
      await g.addInitScript(() => {
        window.RTCPeerConnection = undefined;
      });
    if (mode === "none")
      await g.addInitScript(() => {
        const proto = RTCPeerConnection.prototype;
        const read = Object.getOwnPropertyDescriptor(
          proto,
          "localDescription",
        ).get;
        Object.defineProperty(proto, "localDescription", {
          get() {
            const d = read.call(this);
            return d
              ? {
                  type: d.type,
                  sdp: d.sdp.replace(/^a=candidate:.*\r\n/gm, ""),
                }
              : d;
          },
        });
      });
    if (mode === "failed")
      await g.addInitScript(() => {
        const original = RTCPeerConnection.prototype.setRemoteDescription;
        RTCPeerConnection.prototype.setRemoteDescription = function (desc) {
          if (desc.type === "answer") {
            window.unpaired = true;
            return Promise.resolve();
          }
          return original.call(this, desc);
        };
      });
    if(process.env.STARTUP==="clip"){
      assert.ok(!process.env.ROOM_ORIGIN);
      await h.addInitScript(()=>{
        window.enc={inputs:0,keys:0,deltas:0,keyBytes:0,deltaBytes:0,oversize:0};
        window.VideoEncoder=class extends VideoEncoder{
          constructor(config){
            super({...config,output:(chunk,metadata)=>{
              const n=chunk.byteLength,key=chunk.type==="key";
              window.enc[key?"keys":"deltas"]++;
              window.enc[key?"keyBytes":"deltaBytes"]+=n;
              if(n>41999)window.enc.oversize++;
              config.output(chunk,metadata);
            }});
          }
          encode(frame,opts){window.enc.inputs++;super.encode(frame,opts)}
        };
      });
    }
    if(process.env.FAIL_HINT)await h.addInitScript(()=>{
      const configure=VideoEncoder.prototype.configure;
      VideoEncoder.prototype.configure=function(config){
        if(config.contentHint==="detail"){
          window.hintFailures=(window.hintFailures||0)+1;
          throw Error("detail mode unsupported");
        }
        return configure.call(this,config);
      };
    });
    if(process.env.FAIL_ENCODER)await h.addInitScript(()=>{
      const encode=VideoEncoder.prototype.encode;
      VideoEncoder.prototype.encode=function(...args){
        if(!window.encoderFailed){window.encoderFailed=true;throw Error("transient encoder failure")}
        window.afterFailure=(window.afterFailure||0)+1;
        return encode.apply(this,args);
      };
    });
    if(process.env.FAIL_DECODER)await g.addInitScript(()=>{
      const decode=VideoDecoder.prototype.decode;
      VideoDecoder.prototype.decode=function(chunk){
        if(!window.injectedFailure){
          window.injectedFailure=true;
          throw Error("Fixture decoder unavailable");
        }
        return decode.call(this,chunk);
      };
    });
    if(process.env.PROFILE)await g.addInitScript(()=>{window.profile=true});
    if(process.env.PAN_LOW_RATE){
      assert.equal(process.env.STARTUP,"pan");
      assert.ok(!process.env.ROOM_ORIGIN);
      await h.routeWebSocket("ws://127.0.0.1:9080/api/attended",socket=>{
        const server=socket.connectToServer();
        server.onMessage(message=>socket.send(typeof message==="string" &&
          /^pace:[0-9]+$/.test(message)?"pace:5":message));
      });
    }
    if(process.env.VOICE_TEST)for(const page of [h,g])await page.addInitScript(()=>{
      const replace=RTCRtpSender.prototype.replaceTrack;
      RTCRtpSender.prototype.replaceTrack=function(track){
        if(track?.kind==="audio")window.testAudioSender=this;
        return replace.call(this,track);
      };
      const audio=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia=async config=>{
        const stream=await audio(config);
        window.testMic=stream.getAudioTracks()[0];
        return stream;
      };
    });
    for (const p of [h, g]) {
      p.setDefaultTimeout(35000);
      if (process.env.ROOM_RECOVERY) await p.addInitScript(()=>{
        window.roomOpened=0;
        const create=RTCPeerConnection.prototype.createDataChannel;
        RTCPeerConnection.prototype.createDataChannel=function(label,...args) {
          const channel=create.call(this,label,...args);
          if(label==="remoq") window.liveChannel=channel;
          return channel;
        };
        window.WebSocket=class extends WebSocket {
          constructor(...args) {
            super(...args);
            if(new URL(this.url).pathname==="/api/attended"){
              window.roomSocket=this;
              this.addEventListener("open",()=>window.roomOpened++);
            }
          }
        };
      });
      if(httpOnly && (!mixed || p===g)){
        await p.addInitScript(()=>{
          // A proxy accepts normal HTTP requests but never finishes the upgrade.
          window.WebSocket=class extends EventTarget {
            static OPEN=1;
            readyState=0;
            close(){this.readyState=3}
          };
        });
        p.on("request",req=>{
          const u=new URL(req.url());
          if(u.pathname.startsWith("/poll/")){
            assert.equal(u.origin,"http://127.0.0.1:9080");
            requests.add(u.pathname);
          }
        });
      }
      p.on("pageerror", (e) => console.error(e.message.slice(0, 125)));
      p.on("websocket", (w) => {
        const u = new URL(w.url());
        if (u.pathname === "/relay" || u.pathname==="/api/attended") {
          assert.equal(u.origin, process.env.ROOM_ORIGIN?.replace(/^https:/,"wss:") || "ws://127.0.0.1:9080");
          if(mixed)assert.ok(p===h,"Only the host can open a WebSocket relay");
          relays++;
          if (p === g && process.env.MEASURE_WS)
            w.on("framereceived", ({payload})=>{wsBytes+=Buffer.byteLength(payload)});
        }
      });
    }
    await h.addInitScript(
      ({ hd, browserOnly, variant, mirror, portrait, unavailable, bench, watermark }) => {
        window.actions = [];
        window.captures = 0;
        if (!browserOnly)
          window.remoq = {
            name: "Test host",
            checkUpdate: async () => "",
            action(fn) {window.hostAction=fn;return ()=>{window.hostAction=null}},
            prepare(v) {
              window.control = v.control;
              return 144;
            },
            sharing: async () => window.control,
            inject: async e=>{
              if(e.op==="text"){
                window.received=(window.received||"")+e.text;
                for(const glyph of e.text)window.actions.push({op:"key",down:true,glyph});
              } else window.actions.push(e);
              return true;
            },
            input: (e) => {
              window.actions.push(e);
              if(window.still && e.op==="button" && e.down){
                window.changed=bench?!window.changed:true;
                if(bench)(window.points??=[]).push({input:Date.now()});
              }
            },
            pause() {},
            end() {},
          };
        navigator.mediaDevices.getDisplayMedia = unavailable ? undefined : async (options) => {
          window.requestRate = options.video.frameRate;
          window.requestSurface = options.video.displaySurface;
          window.captures++;
          if(window.testCapture)return window.testCapture();
          const c = document.createElement("canvas");
          if(variant==="scroll"){
            window.scrollFixture=c;
            window.drawScroll=(ctx,scroll)=>{
              ctx.fillStyle="#202330";
              ctx.fillRect(30,30,740,400);
              ctx.fillStyle="#fafafa";
              ctx.font="16px monospace";
              for(let i=0;i<15;i++) {
                const line=i+Math.floor(scroll/26);
                ctx.fillText("Line "+line+"  Budget approval and notes for the project "+(line%5),50,72+i*26-scroll%26);
              }
            };
          }
          c.width = bench ? 1440 : hd ? 1920 : 800;
          c.height = bench ? 810 : portrait ? 1280 : hd ? 1080 : 450;
          const ctx = c.getContext("2d", {
            willReadFrequently: variant === "cpu",
          });
          window.processed = 0;
          window.resets = 0;
          const replace = RTCRtpSender.prototype.replaceTrack;
          if (window.captures === 1)
            RTCRtpSender.prototype.replaceTrack = function (track) {
              if (track) window.resets++;
              return replace.call(this, track);
            };
          let texture;
          if(["pan","strip","clip"].includes(variant)){
            texture=document.createElement("canvas");
            texture.width=1024;texture.height=450;
            const t=texture.getContext("2d");
            let seed=719;
            const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216;
            for(let i=0;i<35000;i++){
              t.fillStyle="hsl("+Math.floor(360*random())+" 55% "+Math.floor(random()*80+10)+"%)";
              t.fillRect(random()*1024,random()*450,2+random()*8,2+random()*8);
            }
          }
          window.draws = 0;
          const t = setInterval(
            () => {
              if (track.readyState === "ended") {
                clearInterval(t);
                return;
              }
              window.draws++;
              if(bench && window.points?.length)window.points.at(-1).draw??=Date.now();
              if(bench)ctx.setTransform(1.8,0,0,1.8,0,0);
              ctx.fillStyle = window.changed && variant !== "editor" ? "#3055aa" : "#bcff55";
              ctx.fillRect(0, 0, c.width, c.height);
              // Optional loopback-only marker. Both Chromium pages use the
              // same system clock. Duplicate the timestamp to reject corruption.
              if (watermark && !window.still) {
                const ms=Date.now() & 65535;
                for(let bit=0;bit<32;bit++){
                  ctx.fillStyle=(ms>>(bit%16))&1?"white":"black";
                  ctx.fillRect(10+bit*20,4,20,18);
                }
              }
              if (hd && variant!=="clip" && !window.still) {
                const x = Math.floor(performance.now() / 3) % c.width;
                ctx.fillStyle = "#3a52ff";
                ctx.fillRect(x, 100, 250, 900);
                ctx.fillStyle = "#141619";
                for (let y = 100; y < 1050; y += 32)
                  ctx.fillText("Remoq test motion " + y, (x + y) % 1700, y);
              }
              if (variant === "editor") {
                ctx.fillStyle = "#121923";
                ctx.fillRect(40, 115, 720, 320);
                ctx.fillStyle = "#eeeeee";
                ctx.font = "14px monospace";
                for (let i=0; i<15; i++)
                  ctx.fillText("Line "+i+"   The quick brown fox jumps over the lazy dog. 0123456789", 68, 140+i*19);
                ctx.fillStyle = window.changed ? "#ff0000" : "#00ff00";
                ctx.fillRect(8,8,20,20);
              }
              ctx.fillStyle = "black";
              if(texture && !window.still){
                if(variant==="clip" || variant==="strip"){
                  if(variant==="clip"){
                    ctx.setTransform(2.4,0,0,2.4,0,0);
                    ctx.drawImage(texture,window.draws*5%220,0,680,380,40,60,680,380);
                  }else
                  ctx.drawImage(texture,window.draws%220,0,680,112,40,100,680,112);
                  ctx.fillStyle="#131313";
                  ctx.fillRect(40,100,320,18);
                  ctx.fillStyle="#fff";
                  const id=window.draws%65536;
                  for(let i=0;i<16;i++)if(id&(1<<i))ctx.fillRect(40+i*20,100,20,18);
                }else ctx.drawImage(texture,window.draws%220,0,780,410,10,30,780,410);
              }else if (variant==="scroll") {
                window.drawScroll(ctx,window.still?0:window.draws*3);
              }
              else if (variant==="caret") ctx.fillRect(window.still?100:100+(window.draws%80)*4,80,2,20);
              else ctx.fillText(window.still ? "Stationary" : String(Date.now()), 100, 100);
              if(window.still && window.activeCaret){
                ctx.fillStyle=window.draws%2?"#fff":"#111";
                ctx.fillRect(1800,1040,5,18);
              }
            },
            ["pan","strip","clip"].includes(variant)?16:["caret","scroll"].includes(variant) ? 8 : hd ? 33 : 70,
          );
          const stream = (window.synthetic = c.captureStream(["pan","strip","clip"].includes(variant)?60:["caret","scroll"].includes(variant) ? 120 : hd ? 30 : 13));
          const track = stream.getVideoTracks()[0];
          track.getSettings = () => (
            window.processed++,
            {
              displaySurface: mirror || (browserOnly ? "browser" : "monitor"),
              width: c.width,
              height: c.height,
            }
          );
          return stream;
        };
      },
      {
        variant: process.env.STARTUP, bench:!!process.env.PROFILE, watermark:!!process.env.FRAME_AGE,
        portrait: !!process.env.PORTRAIT,
        unavailable: !!process.env.NO_CAPTURE,
        hd: process.env.STARTUP==="clip" || !!process.env.SOAK_SECONDS || !!process.env.HD_DETAIL,
        browserOnly: !!process.env.BROWSER_HOST,
        mirror: process.env.MIRROR,
      },
    );
    if(benchDir)await h.addInitScript({content:"window.testCapture="+require("./direct-bench.cjs").capture.toString()});
    const url = (process.env.ROOM_ORIGIN || "http://127.0.0.1:5194")+"/#connect";
    async function load(p) {
      await p.goto(url);
      assert.equal(await p.locator("input[type=password]").count(), 0);
      const id = await p.getByLabel("Your ID", { exact: true }).inputValue();
      assert.match(id, /^\d{9}$/);
      return id;
    }
    const [host, guest] = await Promise.all([load(h), load(g)]);
    assert.notEqual(host, guest);
    if (process.env.TOUCH) await g.getByText(/cannot broadcast/).waitFor();
    for (const p of [h, g]) {
      assert.equal(await p.getByRole("button", {name: /invitation/i}).count(), 0);
    }
    // Old links must never populate an ID or initiate a request.
    await g.evaluate(() => { location.hash = "#invite/123456789/" + (Date.now()+60000) + "/" + "a".repeat(64); });
    await g.waitForFunction(() => location.hash === "#connect");
    assert.equal(await g.getByLabel("Connection ID", { exact: true }).inputValue(), "");
    const click = (p, name) =>
      p.getByRole("button", { name, exact: true }).click();
    async function checkHistory(){
        await g.locator(".device-art img").waitFor();
        await g.waitForFunction(()=>document.querySelector(".device-art img")?.naturalWidth>0);
        await g.getByRole("button",{name:"Reconnect "+host}).waitFor();
        await g.locator(".device-list summary").click();
        await g.locator(".device-list select").selectOption("Laptop");
        await g.locator(".device-frame.Laptop").waitFor();
        await click(g,"Remove preview");
        assert.equal(await g.locator(".device-art img").count(),0);
        await click(g,"Forget");
        assert.equal(await g.locator(".device-frame").count(),0);
    }
    for (const role of ["Human", "AI Agent"]) {
      await click(g, role);
      await g
        .getByLabel("Connection ID", { exact: true })
        .fill(host.match(/.../g).join(" "));
      await click(g, "Connect");
      if (process.env.NO_CAPTURE) {
        await g.getByText(/host browser cannot share/).waitFor();
        await h.getByText(/This device cannot share/).waitFor();
        assert.equal(await h.locator("dialog[open]").count(), 0);
        assert.equal(await h.evaluate(() => window.captures), 0);
        assert.equal(await h.getByLabel("Your ID", {exact:true}).inputValue(), host);
        console.log("Unsupported host declined without capture or dialog");
        return;
      }
      await h.getByText(role + " requests access").waitFor();
      await h.getByText("Device " + guest, { exact: false }).waitFor();
      assert.equal(await h.evaluate(() => window.captures), 0);
      if (role === "Human" && !process.env.VOICE_TEST) {
        await click(h, "Deny");
        await g.getByLabel("Connection ID", { exact: true }).waitFor();
        await g.waitForTimeout(1700);
        continue;
      }
      if (!process.env.BROWSER_HOST)
        await h.getByLabel("Allow mouse and keyboard control").check();
      if (process.env.MIRROR) await h.getByLabel(/Mirrored phone/).check();
      await click(h, "Accept");
      if (process.env.MIRROR) {
        await h.waitForFunction(() => window.requestSurface === "window");
        if (process.env.MIRROR !== "window") {
          await h.waitForFunction(() => window.synthetic?.getTracks()[0].readyState === "ended");
          assert.equal(await g.locator("video").count(), 0);
          console.log("Rejected incorrect mirror source and stopped capture");
          return;
        }
      }
      await g.waitForFunction(
        () => document.querySelector("video")?.videoWidth > 0,
      );
      if(process.env.VOICE_TEST){
        await click(h,"Call");
        await g.getByText(/Host requests a voice call/).waitFor();
        for(const p of [h,g])assert.equal(await p.evaluate(()=>!!window.testMic),false);
        await click(g,"Decline call");
        await click(h,"Call");
        await click(g,"Accept call");
        for(const p of [h,g]){
          await p.getByText(/Voice connected/).waitFor();
          await p.waitForFunction(async()=>Array.from((await window.testAudioSender.getStats()).values())
            .some(r=>r.type==="outbound-rtp" && r.kind==="audio" && r.packetsSent>2));
        }
        await click(h,"Pause");
        for(const p of [h,g])await p.waitForFunction(()=>window.testMic.readyState==="ended");
        await click(h,"Resume");
        await g.getByText("Live · mouse and keyboard enabled").waitFor();
        for(const [from,to] of [[h,g],[g,h]]){
          await click(from,"Text");
          await from.getByPlaceholder("Type or use system dictation").fill("hello — test");
          await click(from,"Send message");
          await to.getByText("hello — test",{exact:true}).waitFor();
        }
        await click(g,"Save preview");
        await g.getByText(/Preview saved on this device/).waitFor();
        await click(g,"Disconnect");
        await checkHistory();
        console.log("Direct voice consent, pause teardown, chat, preview, device and forget passed");
        return;
      }
      if(["clip","strip"].includes(process.env.STARTUP)){
        await g.waitForTimeout(2500);
        wsBytes=0;
        const result=await g.evaluate(async()=>{
          const v=document.querySelector("video"),ctx=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
          ctx.canvas.width=800;ctx.canvas.height=450;
          const ids=new Set();
          let frames=0;
          function sample(){
            ctx.drawImage(v,0,0,800,450);
            const bytes=ctx.getImageData(50,109,301,1).data;
            let id=0;
            for(let i=0;i<16;i++)if(bytes[i*80]>127)id|=1<<i;
            ids.add(id);frames++;
            callback=v.requestVideoFrameCallback(sample);
          }
          let callback=v.requestVideoFrameCallback(sample);
          const start=performance.now();
          await new Promise(r=>setTimeout(r,12000));
          v.cancelVideoFrameCallback(callback);
          return {unique:ids.size,frames,ms:performance.now()-start,width:v.videoWidth,height:v.videoHeight};
        });
        console.log(process.env.STARTUP,JSON.stringify({...result,bytes:wsBytes}));
        if(process.env.STARTUP==="clip")console.log("encoder",JSON.stringify(await h.evaluate(()=>window.enc)));
        if(process.env.FAIL_HINT)assert.equal(await h.evaluate(()=>window.hintFailures),1,"retire rejected detail setting");
        if(process.env.FAIL_ENCODER)assert.ok(await h.evaluate(()=>window.afterFailure>1),"motion encoder never recovered");
        assert.ok(result.unique>24,process.env.STARTUP+" motion stalled");
        await click(g,"Disconnect");
        return;
      }
      if(process.env.HD_DETAIL){
        await g.locator(".connect.expanded").waitFor();
        const video=g.locator("video");
        await g.waitForFunction(()=>document.querySelector("video")?.videoWidth>0);
        console.log("Motion preview",await video.evaluate(v=>[v.videoWidth,v.videoHeight]));
        // Compare against the synthetic text strokes only. Time to the new
        // pixel dimensions can be much shorter than time to readable text.
        const reference=await h.evaluate(()=>{
          const fixture=document.createElement("canvas");
          fixture.width=1920;fixture.height=1080;
          const ctx=fixture.getContext("2d");
          window.drawScroll(ctx,0);
          const pixels=ctx.getImageData(45,52,650,360).data;
          const bright=[];
          for(let i=0;i<pixels.length;i+=4)if(pixels[i]>215)bright.push([i,pixels[i]]);
          return bright;
        });
        assert.ok(reference.length>1000,"synthetic text absent");
        // Transfer the reference before timing so automation overhead is
        // excluded equally for both the released and candidate viewers.
        await g.evaluate(data=>{window.textReference=data},reference);
        const began=Date.now();
        await h.evaluate(active=>{window.activeCaret=active;window.still=true},!!process.env.ACTIVE_CARET);
        await g.waitForFunction(()=>document.querySelector("video")?.videoWidth===1920);
        console.log("Native grid after motion ms",Date.now()-began);
        const error=await g.evaluate(async ()=>{
          const reference=window.textReference;
          const v=document.querySelector("video");
          const ctx=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
          ctx.canvas.width=650;ctx.canvas.height=360;
          const start=performance.now();
          for(;;){
            ctx.drawImage(v,45,52,650,360,0,0,650,360);
            const pixels=ctx.getImageData(0,0,650,360).data;
            const error=reference.reduce((sum,[i,value])=>sum+Math.abs(pixels[i]-value),0)/reference.length;
            if(error<30 || performance.now()-start>6000)return error;
            await new Promise(r=>setTimeout(r,60));
          }
        });
        const elapsed=Date.now()-began;
        console.log("1080p text error",error,"after ms",elapsed);
        assert.ok(error<30);
        if(process.env.TEXT_GATE)assert.ok(elapsed<=3000,"text refresh exceeded 3s");
        await g.locator(".display-scale").filter({hasText:"1920×1080"}).waitFor();
        await g.getByLabel("Display scale").selectOption("actual");
        assert.equal(await video.evaluate(v=>v.getBoundingClientRect().width),1920);
        await g.getByLabel("Display scale").selectOption("fit");
        await click(h,"Pause");
        await g.getByText("Host paused sharing.").waitFor();
        await click(h,"Resume");
        await g.getByText("Live · mouse and keyboard enabled").waitFor();
        await g.waitForFunction(()=>document.querySelector("video")?.videoWidth===1920);
        await click(g,"Windowed");
        await click(g,"Full screen");
        await click(g,"Exit full screen");
        await h.evaluate(()=>window.changed=true);
        await g.waitForFunction(()=>document.querySelector("video")?.videoWidth<=1440);
        await click(g,"Disconnect");
        console.log("Auto expand, 1:1, restored detail and return to motion passed");
        return;
      }
      if(process.env.PRIORITY_TEST){
        await g.getByLabel("Remote keyboard").waitFor();
        await click(g,"Connection stats");
        await g.getByText(/^Host build /).waitFor();
        await g.locator(".session-stats span").filter({hasText:/encrypted|kbps/i}).first().waitFor();
        await g.locator(".session-stats span").filter({hasText:/encoder restarts this transport/}).first().waitFor();
        await click(g,"Export stats");
        const report=await g.getByLabel("Session stats report").inputValue();
        assert.ok(report.split("\n").every(line=>JSON.parse(line).build.includes("Remoq")));
        assert.match(report,/encoder restarts this transport/);
        if(mode==="none")assert.match(report,/no local candidates/);
        await click(g,"Close report");
        await click(g,"Connection stats");
        await h.evaluate(()=>{window.hostAction("pause");window.hostAction("pause")});
        await g.getByText("Host paused sharing.").waitFor();
        const pausedCount=await h.evaluate(()=>window.actions.length);
        if(process.env.ROOM_RECOVERY==="pause"){
          const opened=await g.evaluate(()=>{window.roomSocket.close(4003);return window.roomOpened});
          await g.waitForFunction(n=>window.roomOpened>n,opened);
          await g.getByText("Host paused sharing.").waitFor();
        }
        assert.equal(await g.getByLabel("Remote keyboard").count(),0);
        await g.keyboard.type("blocked");
        await g.evaluate(()=>document.querySelector("video")?.dispatchEvent(new PointerEvent("pointerdown")));
        await h.evaluate(()=>{window.hostAction("resume");window.hostAction("resume")});
        await g.getByLabel("Remote keyboard").waitFor();
        assert.equal(await h.evaluate(()=>window.actions.length),pausedCount);
        await h.evaluate(()=>window.hostAction("local"));
        await g.getByText(/Host is using the mouse/).waitFor();
        const before=await h.evaluate(()=>window.actions.length);
        await g.locator("video").click();
        await g.keyboard.type("blocked");
        assert.equal(await h.evaluate(()=>window.actions.length),before);
        await click(h,"Pause");
        await h.evaluate(()=>window.hostAction("idle"));
        await g.getByText("Host paused sharing.").waitFor();
        await click(h,"Resume");
        await g.getByLabel("Remote keyboard").fill("resumed");
        await click(g,"Send");
        await h.waitForFunction(()=>window.received==="resumed");
        await g.evaluate(()=>window.addEventListener("remoq:agent-call",e=>window.agentVoice=e.detail));
        const start=performance.now();
        await click(h,"Call");
        await g.getByRole("alert").filter({hasText:"Incoming call from host"}).waitFor({timeout:2000});
        const elapsed=performance.now()-start;
        console.log("Agent call to incoming banner ms",Math.round(elapsed));
        assert.ok(elapsed<2000);
        await h.getByText(/Delivered to the agent viewer/).waitFor();
        await g.evaluate(()=>window.agentVoice.started());
        await h.getByText(/Agent reports voice started/).waitFor();
        await g.getByLabel("Remote keyboard").fill(" on call");
        await click(g,"Send");
        await h.waitForFunction(()=>window.received==="resumed on call");
        await click(h,"End request");
        await g.waitForFunction(()=>window.agentVoice.signal.aborted);
        await g.evaluate(()=>window.agentVoice.started());
        await g.getByText(/Call request ended/).waitFor();
        await click(h,"Call");
        await click(g,"Unavailable");
        await h.getByText(/Voice unavailable or declined/).waitFor();
        await click(h,"Text");
        await h.getByPlaceholder("Type or use system dictation").fill("test task");
        await click(h,"Send message");
        await g.getByText("test task",{exact:true}).waitFor();
        await g.getByLabel("Remote keyboard").waitFor();
        assert.equal(await g.getByRole("button",{name:"Save preview"}).count(),0);
        await click(g,"Disconnect");
        await g.getByRole("button",{name:"Reconnect "+host}).waitFor();
        assert.equal(await g.locator(".device-art img").count(),0);
        await g.locator(".device-list summary").click();
        await click(g,"Forget");
        assert.equal(await g.locator(".device-frame").count(),0);
        console.log("Mouse priority, pause, agent messaging and screenshot-free history passed");
        return;
      }
      if(benchDir){
        assert.ok(await g.evaluate(()=>window.liveChannel?.readyState==="open" && !window.roomOpened));
        await require("./direct-bench.cjs").measure(g,h);
        await click(g,"Disconnect");
        return;
      }
      await g.waitForFunction(() => {
        const v = document.querySelector("video");
        if (!v || (window.profile?v.videoWidth < 1:v.videoWidth!==800)) return false;
        const ctx = document.createElement("canvas").getContext("2d");
        ctx.drawImage(v, 0, 0);
        return ctx.getImageData(10, 10, 1, 1).data[1] > 210;
      });
      if (mode === "failed") assert.ok(await g.evaluate(() => window.unpaired));
      if(httpOnly){
        if(mixed)assert.ok(relays>0);
        else assert.equal(relays,0);
        assert.ok(requests.has("/poll/signal/") && requests.has("/poll/relay/"));
      }else if (mode && mode !== "direct") assert.ok(relays >= 2);
      else if(process.env.ROOM_RECOVERY==="direct") {
        assert.equal(await g.evaluate(()=>window.roomOpened),0);
        assert.ok(await g.evaluate(()=>window.liveChannel?.readyState==="open"));
      } else assert.equal(relays, 0);
      if(process.env.NO_ICE_POOL)assert.ok(await g.evaluate(()=>window.poolRejected));
      if(process.env.SENDER_STALL){
        // Detach only the synthetic track. Simulate frozen RTP counters
        // until the app explicitly unbinds the stalled sender.
        await h.evaluate(()=>{
          const proto=RTCRtpSender.prototype;
          const read=proto.getStats,replace=proto.replaceTrack;
          proto.replaceTrack=function(track){
            if(!track)window.detached=true;
            return replace.call(this,track);
          };
          proto.getStats=async function(){
            if(window.detached || this.track?.kind==="audio")return read.call(this);
            if(!window.frozen){
              window.frozen=true;
              await replace.call(this,null);
              window.changed=true;
            }
            return [{type:"media-source",kind:"video",frames:1},
              {type:"outbound-rtp",kind:"video",framesEncoded:1}];
          };
        });
        await h.waitForFunction(()=>window.detached && window.resets>0,null,{timeout:12000});
        await g.waitForFunction(()=>{
          const ctx=document.createElement("canvas").getContext("2d");
          ctx.drawImage(document.querySelector("video"),0,0);
          return ctx.getImageData(10,10,1,1).data[1]<130;
        });
        await g.getByText("Live · mouse and keyboard enabled").waitFor();
        assert.equal(await h.evaluate(()=>window.captures),1);
        assert.equal(await g.evaluate(()=>window.roomOpened),0);
        await click(h,"Pause");
        await g.getByText("Host paused sharing.").waitFor();
        assert.equal(await g.getByLabel("Remote keyboard").count(),0);
        await h.evaluate(()=>window.changed=false);
        await click(h,"Resume");
        await g.getByText("Live · mouse and keyboard enabled").waitFor();
        await g.waitForFunction(()=>{
          const ctx=document.createElement("canvas").getContext("2d");
          ctx.drawImage(document.querySelector("video"),0,0);
          return ctx.getImageData(10,10,1,1).data[1]>210;
        });
        console.log("Direct sender rebound with fresh video and pause under original approval");
        await click(g,"Disconnect");
        return;
      }
      if (process.env.MEASURE_WS==="check") {
        await click(g,"Connection stats");
        await g.getByText(/Low data · unchanged images skipped/).waitFor();
        await click(g,"Connection stats");
      }
      if(process.env.FAIL_DECODER){
        await g.waitForFunction(()=>window.injectedFailure);
        await click(g,"Connection stats");
        await g.getByText(/still-image updates/).waitFor();
        await click(g,"Connection stats");
        await h.evaluate(()=>window.changed=true);
        await g.waitForFunction(()=>{
          const ctx=document.createElement("canvas").getContext("2d");
          ctx.drawImage(document.querySelector("video"),0,0);
          return ctx.getImageData(10,10,1,1).data[1]<130;
        });
        assert.equal(await h.evaluate(()=>window.captures),1);
        console.log("Recovered fresh picture from decoder failure without another capture");
      }
      if(process.env.PROFILE){
        const stats=async()=>g.evaluate(()=>{
          const v=document.querySelector("video"),q=v.getVideoPlaybackQuality();
          return {ms:performance.now(),width:v.videoWidth,height:v.videoHeight,shown:q.totalVideoFrames-q.droppedVideoFrames,drops:q.droppedVideoFrames};
        });
        await click(g,"Connection stats");
        if(process.env.STAGES)await click(h,"Connection stats");
        if(process.env.FRAME_AGE)await g.evaluate(()=>{
          const v=document.querySelector("video");
          const c=document.createElement("canvas");
          c.width=32;c.height=1;
          const ctx=c.getContext("2d",{willReadFrequently:true});
          window.ages=[];window.invalid=0;
          function read(){
            if(!window.ages)return;
            ctx.drawImage(v,v.videoWidth/80,v.videoHeight*13/450,v.videoWidth*.8,1,0,0,32,1);
            const bytes=ctx.getImageData(0,0,32,1).data;
            const stamp=i=>Array.from({length:16},(_,k)=>(bytes[(i+k)*4]>127?1:0)<<k).reduce((x,y)=>x|y);
            const ms=stamp(0);
            if(ms===stamp(16))window.ages.push((Date.now()-ms)&65535);
            else window.invalid++;
            v.requestVideoFrameCallback(read);
          }
          v.requestVideoFrameCallback(read);
        });
        let previous=await stats(),lastBytes=wsBytes;
        for(let sec=0;sec<20;sec+=2){
          await g.waitForTimeout(2000);
          const now=await stats(),ms=now.ms-previous.ms;
          const raw=await g.locator(".session-stats").innerText();
          if(process.env.STAGES)console.log(JSON.stringify({host:await h.locator(".session-stats").innerText(),guest:raw}));
          console.log(JSON.stringify({active:true,fps:(now.shown-previous.shown)*1000/ms,
            kbps:8*(wsBytes-lastBytes)/ms,drops:now.drops-previous.drops,
            rtt:raw.match(/(\d+) ms round trip/)?.[1],width:now.width,height:now.height}));
          lastBytes=wsBytes;previous=now;
        }
        if(process.env.FRAME_AGE)console.log(JSON.stringify(await g.evaluate(()=>{
          const ages=window.ages;
          window.ages=null;
          return {ages,invalid:window.invalid};
        })));
        await h.evaluate(()=>window.still=true);
        if(process.env.STARTUP==="pan"){
          await g.waitForTimeout(6500);
          const final=await stats();
          console.log("After motion",final);
          assert.equal(final.width,1440,"Desktop remained downscaled after motion");
          assert.equal(final.height,810);
          return;
        }
        const samples=[];
        await g.evaluate(()=>{
          const v=document.querySelector("video");
          v.scrollIntoView({block:"center"});
          v.addEventListener("pointerdown",()=>{
            window.pointerTime=performance.now();
            (window.downTimes??=[]).push(Date.now());
          },true);
        });
        for(let i=0;i<20;i++){
          await g.locator("video").click();
          samples.push(await g.evaluate(async (index)=>{
            const v=document.querySelector("video"),ctx=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
            do {
              await new Promise(requestAnimationFrame);
              ctx.drawImage(v,0,0);
              if(performance.now()-window.pointerTime>8000)throw Error("Click not rendered");
            }while((ctx.getImageData(10,10,1,1).data[1]<130)!==(index%2===0));
            return performance.now()-window.pointerTime;
          },i));
        }
        console.log(JSON.stringify({clicks:samples}));
        if(process.env.STAGES){
          const points=await h.evaluate(()=>window.points);
          const downs=await g.evaluate(()=>window.downTimes);
          assert.equal(points.length,samples.length);
          assert.equal(downs.length,samples.length);
          console.log(JSON.stringify({
            downToHost:points.map((p,i)=>p.input-downs[i]),
            hostToDraw:points.map(p=>p.draw-p.input),
            drawToVisible:points.map((p,i)=>samples[i]-(p.draw-downs[i])),
          }));
          await click(h,"Connection stats");
        }
        await g.waitForTimeout(1000);
        const still=await stats(),bytes=wsBytes;
        await g.waitForTimeout(5000);
        const end=await stats(),ms=end.ms-still.ms;
        console.log(JSON.stringify({idle:true,fps:(end.shown-still.shown)*1000/ms,kbps:8*(wsBytes-bytes)/ms}));
        await click(g,"Connection stats");
      }else if (process.env.MEASURE_HTTP || process.env.MEASURE_WS) {
        const cdp = await g.context().newCDPSession(g);
        await cdp.send("Network.enable");
        const active = new Set();
        let bytes=0;
        cdp.on("Network.responseReceived",e=>{
          if(new URL(e.response.url).pathname==="/poll/relay/")active.add(e.requestId);
        });
        cdp.on("Network.loadingFinished", e=>{
          if(active.delete(e.requestId))bytes+=e.encodedDataLength;
        });
        const presented = () => g.evaluate(() => (() => {
          const stats=document.querySelector("video").getVideoPlaybackQuality();
          return stats.totalVideoFrames-stats.droppedVideoFrames;
        })());
        const initial = await presented();
        wsBytes=0;
        await g.waitForTimeout(3000);
        const frames = (await presented()) - initial;
        console.log("Video frames in 3s", frames);
        if(process.env.STARTUP==="scroll" && process.env.CHECK_MOTION){
          await click(g,"Connection stats");
          await g.getByText(/VP[89] motion frames/).waitFor({timeout:8000});
          await click(g,"Connection stats");
          assert.ok(frames>=6,"Scrolling stalled");
        }
        if (process.env.STARTUP==="editor") assert.ok(frames>=6, "Editor updates stalled");
        const motion=process.env.MEASURE_WS?wsBytes:bytes;
        await h.evaluate(()=>{window.still=true});
        await g.waitForTimeout(1000);
        bytes=wsBytes=0;
        await g.waitForTimeout(3000);
        if (process.env.MEASURE_WS) bytes=wsBytes;
        console.log(process.env.MEASURE_WS?"WS guest payload bytes over 3s":"Poll response bytes over 3s", {motion,idle:bytes});
        if(process.env.MEASURE_HTTP==="check" || process.env.MEASURE_WS==="check"){
          assert.ok(motion>1000 && motion<150000);
          assert.ok(bytes<motion/4);
        }
        if(process.env.STARTUP==="scroll" && process.env.CHECK_MOTION){
          // Compare the remote text strokes with the actual synthetic source.
          const reference=await h.evaluate(()=>{
            const pixels=window.scrollFixture.getContext("2d").getImageData(45,52,650,360).data;
            const bright=[];
            for(let i=0;i<pixels.length;i+=4)if(pixels[i]>215)bright.push([i,pixels[i]]);
            return bright;
          });
          assert.ok(reference.length>1000);
          const error=await g.evaluate(reference=>{
            const canvas=document.createElement("canvas");
            canvas.width=800;
            canvas.height=450;
            const ctx=canvas.getContext("2d");
            ctx.drawImage(document.querySelector("video"),0,0,800,450);
            const pixels=ctx.getImageData(45,52,650,360).data;
            return reference.reduce((sum,[i,value])=>sum+Math.abs(pixels[i]-value),0)/reference.length;
          },reference);
          console.log("Still text mean absolute red-channel error out of 255",error);
          assert.ok(error<30,"Still text did not recover after scrolling");
        }
        const start=performance.now();
        await g.locator("video").click();
        await g.waitForFunction(()=>{
          const ctx=document.createElement("canvas").getContext("2d");
          ctx.drawImage(document.querySelector("video"),0,0);
          return ctx.getImageData(10,10,1,1).data[1]<130;
        },null,{timeout:4000});
        console.log("Synthetic click to visible change including automation (ms)", Math.round(performance.now()-start));
        await cdp.detach();
      }
      if (process.env.PORTRAIT) {
        const grip = g.getByLabel("Move portrait screen");
        await grip.waitFor();
        const video = g.locator("video");
        const before = await video.boundingBox();
        assert.ok(before.height > before.width);
        await grip.press("ArrowRight");
        await g.waitForFunction(x => document.querySelector("video").getBoundingClientRect().x > x, before.x);
        console.log("Portrait display moved without interrupting video");
      }
      await g.locator("video").click();
      await g.keyboard.press("a");
      if (!process.env.BROWSER_HOST)
        await h.waitForFunction(
          () =>
            window.actions.some((e) => e.op === "button") &&
            window.actions.some((e) => e.op === "key"),
        );
      else assert.equal(await h.evaluate(() => window.actions.length), 0);
      if (!process.env.BROWSER_HOST && !process.env.TOUCH) {
        await g.getByLabel("Remote keyboard").fill("Qa7!");
        await click(g,"Send");
        await h.waitForFunction(()=>window.actions.filter(e=>e.op==="key" && e.down && e.glyph)
          .map(e=>e.glyph).join("").endsWith("Qa7!"));
        console.log("Approved agent text delivered");
        if (process.env.STARTUP==="caret") {
          const sample="AbC 0123456789!?@#$%".repeat(8)+"End!?";
          const before=await h.evaluate(()=>window.actions.length);
          await g.getByLabel("Remote keyboard").fill(sample);
          const start=performance.now();
          await click(g,"Send");
          await h.waitForFunction(({before,sample})=>window.actions.slice(before)
            .filter(e=>e.op==="key" && e.down && e.glyph).map(e=>e.glyph).join("")===sample,{before,sample});
          console.log("Exact glyphs",sample.length,"in ms",Math.round(performance.now()-start));
        }
      }
      if(process.env.ROOM_RECOVERY==="integrity"){
        await h.evaluate(()=>{window.still=true});
        const block=require("node:fs").readFileSync(__dirname+"/exact.txt","utf8").replace(/\r\n/g,"\n").trimEnd();
        const enter=async value=>{
          await g.getByLabel("Remote keyboard").fill(value);
          await click(g,"Send");
        };
        const received=()=>h.evaluate(()=>window.received);
        const expect=async value=>{
          await h.waitForFunction(v=>window.received===v,value);
          assert.equal(await received(),value);
        };
        let expected="Qa7!";
        for(const value of [block, "AbC 0123456789!?@#$%".repeat(8)+"End!?", "Δ café 東京 🚀\n",block.repeat(4).slice(0,560),block.repeat(30).slice(0,5000)]){
          const old=expected;
          expected+=value;
          await enter(value);
          if(value.length>=560){
            await h.waitForFunction(n=>window.received.length>=n,old.length+128);
            const opened=await g.evaluate(()=>window.roomOpened);
            const start=performance.now();
            await g.evaluate(()=>window.roomSocket.close(4003));
            await g.waitForFunction(n=>window.roomOpened>n,opened);
            await g.getByLabel("Remote keyboard").waitFor();
            console.log("Recovery to field ms",Math.round(performance.now()-start));
          }
          await expect(expected);
          await g.getByText("Host input adapter received "+Array.from(value).length+" / "+Array.from(value).length+" characters. Check the text in the app.",{exact:true}).waitFor();
          console.log("Exact host adapter readback",Array.from(value).length);
        }
        if(process.env.SOAK_MINUTES || process.env.CHECK_RENEW)await g.evaluate(()=>{
          const ctx=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
          window.gaps={max:0,last:performance.now()};
          setInterval(()=>{
            const v=document.querySelector("video");
            if(v && v.readyState>=2 && getComputedStyle(v).visibility==="visible"){
              ctx.drawImage(v,0,0);
              if(ctx.getImageData(10,10,1,1).data[1]>140)window.gaps.last=performance.now();
            }
            window.gaps.max=Math.max(window.gaps.max,performance.now()-window.gaps.last);
          },50);
        });
        async function renewalReport(){
          await g.getByText("Connection diagnostics",{exact:true}).click();
          // The browser dispatches toggle in a later task. Read only after
          // React has committed the report, including at least one timestamped event.
          const details=g.locator("details[open]").filter({hasText:"Connection diagnostics"});
          await details.getByRole("button",{name:"Refresh",exact:true}).click();
          const output=details.locator("pre");
          await output.filter({hasText:/\d+ms /}).waitFor();
          const trace=await output.innerText();
          const events=trace.split("\n").filter(line=>/planned renewal|interrupted|transport restored|Standby room/.test(line));
          console.log("Transport observations",events.slice(-24));
          return trace;
        }
        if(process.env.CHECK_RENEW){
          await g.waitForTimeout(44000);
          const gap=await g.evaluate(()=>window.gaps.max);
          console.log("Maximum missing marker ms",gap);
          assert.ok(gap<=500);
          await click(g,"Connection stats");
          const report=await renewalReport();
          assert.ok(report.match(/planned renewal/g)?.length>=2);
          await click(g,"Connection stats");
          await enter(block);
          expected+=block;
          await expect(expected);
        }
        const start=performance.now();
        for(let minute=1;minute<=Number(process.env.SOAK_MINUTES||0);minute++){
          await g.waitForTimeout(Math.max(0,start+minute*60000-performance.now()));
          const value="Minute "+minute+" Hi!";
          await enter(value);
          expected+=value;
          await expect(expected);
          assert.equal(await h.evaluate(()=>window.captures),1);
          const stats=await g.evaluate(()=>({maxMissingMs:window.gaps.max,sockets:window.roomOpened}));
          console.log("Minute",minute,"exact input, single approval",stats);
        }
        if(process.env.SOAK_MINUTES) {
          const gap=await g.evaluate(()=>window.gaps.max);
          assert.ok(gap<=500,"Missing video marker for "+gap+" ms");
          await click(g,"Connection stats");
          const report=await renewalReport();
          const renewals=report.match(/planned renewal/g)?.length||0;
          console.log("Planned renewals in trace",renewals);
          assert.ok(renewals>=Math.min(20,Math.floor(Number(process.env.SOAK_MINUTES)/5)));
        }
      } else if (process.env.ROOM_RECOVERY) {
        const opened=await g.evaluate(()=>window.roomOpened);
        if(process.env.ROOM_RECOVERY==="expiry") {
          console.log("Waiting 315 seconds for provider rollover");
          await g.waitForTimeout(315000);
        } else {
          const offline = process.env.ROOM_RECOVERY==="offline";
          if (offline) await g.context().setOffline(true);
          if(process.env.ROOM_RECOVERY==="direct") await g.evaluate(()=>window.liveChannel.close());
          else await g.evaluate(()=>window.roomSocket.close(4003));
          await h.getByRole("button",{name:"Keep paused"}).waitFor();
          if (offline) {
            await g.waitForTimeout(55000);
            assert.equal(await g.getByLabel("Remote keyboard").count(),0);
            assert.equal(await g.evaluate(()=>window.roomOpened),opened);
            await g.context().setOffline(false);
            console.log("Guest offline for 55s with control suspended");
          }
        }
        await g.waitForFunction(n=>window.roomOpened>n,opened);
        await g.getByLabel("Remote keyboard").waitFor();
        await g.waitForFunction(()=>document.querySelector("video")?.videoWidth===800);
        await g.locator("video").click();
        await g.locator("video").evaluate(v=>{
          for(const [key,code] of [["a","KeyA"],["1","Digit1"],["/","Slash"]])
            for(const type of ["keydown","keyup"])
              v.dispatchEvent(new KeyboardEvent(type,{key,code,shiftKey:true,bubbles:true}));
        });
        await h.waitForFunction(()=>window.actions.filter(e=>e.op==="key" && e.down && e.glyph)
          .map(e=>e.glyph).join("").endsWith("A!?"));
        assert.equal(await h.evaluate(()=>window.captures),1);
        console.log("Same approval, video and shifted keyboard input after recovery passed");
      }
      if (process.env.TOUCH) {
        await g.getByRole("button",{name:"Windowed",exact:true}).waitFor();
        await g.locator(".connect.expanded").waitFor();
        const buttons = await h.evaluate(()=>window.actions.filter(e=>e.op==="button").length);
        await g.locator("video").tap();
        await h.waitForFunction(n=>window.actions.filter(e=>e.op==="button").length===n+2,buttons);
        await g.getByLabel("Remote keyboard").fill("Hi2!");
        await click(g,"Send");
        await h.waitForFunction(()=>window.actions.filter(e=>e.op==="key" && e.down && e.glyph)
          .map(e=>e.glyph).join("").endsWith("Hi2!"));
        await click(g,"Remote Enter");
        await h.waitForFunction(()=>window.actions.some(e=>e.key==="Enter" && !e.down));
        await click(g,"Windowed");
        console.log("Touch click, remote text, Enter and expanded viewer passed");
      }
      await g.keyboard.press("Control+Shift+x");
      await h.getByLabel("Connection ID", { exact: true }).waitFor();
      assert.equal(
        await h.getByLabel("Your ID", { exact: true }).inputValue(),
        host,
      );
    }
    console.log(
      "Nine-digit IDs, deny, retry, AI approval, video, permissions and disconnect passed.",
    );
  } catch (e) {
    for (const p of [h, g])
      console.error(
        (await p.innerText("body")).replace(/\d{9}/g, "ID").slice(0, 680),
      );
    throw e;
  } finally {
    await b.close();
  }
})();
