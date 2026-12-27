// Synthetic video and a recording-only desktop bridge. No OS access.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const url = process.env.TEST_WEB || "http://127.0.0.1:5194/#connect";
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME || "/usr/bin/chromium",
    args:["--disable-background-timer-throttling"]});
  const h=await b.newPage(),g=await b.newPage();
  try {
    for(const p of [h,g]) {
      p.setDefaultTimeout(30000);
      p.on("pageerror",e=>console.error(e.name, e.message.slice(0,100)));
      p.on("websocket",s=>{ if(s.url().includes("/api/relay")) {
        s.on("framereceived",e=>{if(typeof e.payload==="string") console.log(p===h?"host":"guest",e.payload)});
        s.on("socketerror",()=>console.error("socket error"));
      }});
    }
    await g.addInitScript(()=>{
      const Base=WebSocket;
      window.WebSocket=class extends Base {
        constructor(url,...args) {
          super(url,...args);
          if(String(url).includes("/api/relay")) {
            window.relaySocket=this;
            if(window.down) this.close();
          }
        }
      };
    });
    await h.addInitScript(()=>{
      window.actions=[]; window.captures=0;
      window.remoq = {name:"Test host",checkUpdate:async()=>"",action(){},prepare(v){window.control=v.control},
        sharing:async()=>window.control,input:e=>window.actions.push(e),pause(){},end(){}};
      navigator.mediaDevices.getDisplayMedia=async()=>{
        window.captures++;
        const c=document.createElement("canvas");
        c.width=800;c.height=450;
        const ctx=c.getContext("2d");
        const t=setInterval(()=>{ctx.fillStyle="#bcff55";ctx.fillRect(0,0,800,450);
          ctx.fillStyle="black";ctx.fillText(String(Date.now()),100,100)},70);
        const stream=window.synthetic=c.captureStream(13);
        const track=stream.getVideoTracks()[0];
        track.getSettings=()=>({displaySurface:"monitor",width:800,height:450});
        return stream;
      };
    });
    if (process.env.PANEL) await h.route("http://127.0.0.1/panel.html",r=>r.fulfill({path:process.env.PANEL}));
    await Promise.all([h.goto(process.env.PANEL?"http://127.0.0.1/panel.html":url),g.goto(url)]);
    const click=(p,name)=>p.getByRole("button",{name,exact:true}).click();
    for (const role of ["Human","AI Agent"]) {
      await click(h,"Start invitation");
      await h.getByText("Private invitation").waitFor();
      await g.getByLabel("Your display name").fill("Test guest");
      await click(g,role);
      if(process.env.FORCE_RELAY) await g.getByLabel("Use compatibility relay first").check();
      for(const [src,dest] of [["Your ID","Connection ID"],["One-time password","One-time password"]])
        await g.getByLabel(dest).fill(await h.getByLabel(src,{exact:true}).inputValue());
      if(role==="Human") {
        // Simulate a lost guest before password confirmation and retry the same invitation.
        await g.evaluate(()=>{
          const send=WebSocket.prototype.send;
          WebSocket.prototype.send=function(data){
            if(this.url.includes("/api/relay") && data instanceof Uint8Array) {
              WebSocket.prototype.send=send;
              return this.close();
            }
            return send.call(this,data);
          };
        });
        const id=await g.getByLabel("Connection ID").inputValue();
        const pass=await g.getByLabel("One-time password").inputValue();
        await click(g,"Connect");
        await h.getByText(/invitation is still active/).waitFor();
        assert.equal(await h.getByLabel("Your ID",{exact:true}).inputValue(),id);
        assert.equal(await h.getByLabel("One-time password",{exact:true}).inputValue(),pass);
        await g.getByLabel("Connection ID").fill(id);
        await g.getByLabel("One-time password").fill(pass);
        if(process.env.FORCE_RELAY) await g.getByLabel("Use compatibility relay first").check();
      }
      await click(g,"Connect");
      await h.getByText(role+" requests access").waitFor();
      await h.getByText(/Encrypted independent relay/).waitFor();
      assert.equal(await h.evaluate(()=>window.captures),role==="Human"?0:1);
      const input=role==="AI Agent";
      if(input)await h.getByLabel("Allow mouse and keyboard control").check();
      await click(h,"Accept");
      await g.waitForFunction(()=>{
        const v=document.querySelector("video");if(!v || v.videoWidth!==800)return false;
        const ctx=document.createElement("canvas").getContext("2d");
        ctx.drawImage(v,0,0);
        return ctx.getImageData(10,10,1,1).data[1]>210;
      });
      await click(g,"Connection stats");
      await g.getByText(/superseded frames/).waitFor();
      await click(g,"Connection stats");
      await click(h,"Connection stats");
      await h.getByText(/ms viewer feedback/).waitFor();
      await click(h,"Connection stats");
      await g.locator("video").click();
      await g.keyboard.press("a");
      if(input)await h.waitForFunction(()=>window.actions.some(e=>e.op==="button")&&window.actions.some(e=>e.op==="key"));
      else assert.equal(await h.evaluate(()=>window.actions.length),0);
      if(input) {
        await g.evaluate(()=>{window.down=true;window.relaySocket.close(4003)});
        await h.getByText(/reconnecting to the approved/).waitFor();
        await g.getByText(/reconnecting to the approved/).waitFor();
        const count=await h.evaluate(()=>window.actions.length);
        await g.keyboard.type("blocked");
        await g.waitForTimeout(16000);
        assert.equal(await h.evaluate(()=>window.actions.length),count);
        await g.evaluate(()=>{window.down=false;window.dispatchEvent(new Event("online"))});
        await g.getByText("Live · mouse and keyboard enabled").waitFor();
        await g.locator("video").click();
        await g.keyboard.press("r");
        await h.waitForFunction(()=>window.actions.some(e=>e.key==="r"));
        console.log("Recovered after 16 seconds, input restored");
      }
      await click(h,"Pause");
      await g.getByText("Host paused sharing.").waitFor();
      if(input) {
        await g.evaluate(()=>window.relaySocket.close(4003));
        await h.getByText(/reconnecting to the approved/).waitFor();
        await g.getByText("Host paused sharing.").waitFor();
      }
      await click(h,"Resume");
      await g.getByText(input?"Live · mouse and keyboard enabled":"Live · view only").waitFor();
      if(input) {
        await g.locator("video").click();
        await g.keyboard.press("z");
        await h.waitForFunction(()=>window.actions.some(e=>e.key==="z"));
      }
      await click(h,"Disconnect");
      await g.getByLabel("Connection ID").waitFor();
      assert.equal(await h.evaluate(()=>window.synthetic.getVideoTracks()[0].readyState),"ended");
      console.log(role,"approval, verified pixels, permission scope, pause and disconnect passed");
    }
  }catch(e){
    for (const p of [h,g]) console.log((await p.locator('[role="status"]').allTextContents()).map(s=>s.slice(0,135)));
    throw e;
  }finally{await b.close()}
})();
