const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  const h = await b.newPage(),
    g = await b.newPage();
  const mode = process.env.ROUTE;
  let relays = 0;
  const mixed=process.env.HTTP_ONLY==="guest";
  const httpOnly=mixed || process.env.HTTP_ONLY==="1";
  const requests=new Set();
  try {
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
    for (const p of [h, g]) {
      p.setDefaultTimeout(35000);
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
        if (u.pathname === "/relay") {
          assert.equal(u.origin, "ws://127.0.0.1:9080");
          if(mixed)assert.ok(p===h,"Only the host can open a WebSocket relay");
          relays++;
        }
      });
    }
    await h.addInitScript(
      ({ hd, browserOnly, variant }) => {
        window.actions = [];
        window.captures = 0;
        if (!browserOnly)
          window.remoq = {
            name: "Test host",
            checkUpdate: async () => "",
            action() {},
            prepare(v) {
              window.control = v.control;
              return 144;
            },
            sharing: async () => window.control,
            input: (e) => {
              window.actions.push(e);
              if(window.still && e.op==="button" && e.down)window.changed=true;
            },
            pause() {},
            end() {},
          };
        navigator.mediaDevices.getDisplayMedia = async (options) => {
          window.requestRate = options.video.frameRate;
          window.captures++;
          const c = document.createElement("canvas");
          c.width = hd ? 1920 : 800;
          c.height = hd ? 1080 : 450;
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
          window.draws = 0;
          const t = setInterval(
            () => {
              if (track.readyState === "ended") {
                clearInterval(t);
                return;
              }
              window.draws++;
              ctx.fillStyle = window.changed ? "#3055aa" : "#bcff55";
              ctx.fillRect(0, 0, c.width, c.height);
              if (hd) {
                const x = Math.floor(performance.now() / 3) % c.width;
                ctx.fillStyle = "#3a52ff";
                ctx.fillRect(x, 100, 250, 900);
                ctx.fillStyle = "#141619";
                for (let y = 100; y < 1050; y += 32)
                  ctx.fillText("Remoq test motion " + y, (x + y) % 1700, y);
              }
              ctx.fillStyle = "black";
              ctx.fillText(window.still ? "Stationary" : String(Date.now()), 100, 100);
            },
            hd ? 33 : 70,
          );
          const stream = (window.synthetic = c.captureStream(hd ? 30 : 13));
          const track = stream.getVideoTracks()[0];
          track.getSettings = () => (
            window.processed++,
            {
              displaySurface: browserOnly ? "browser" : "monitor",
              width: c.width,
              height: c.height,
            }
          );
          return stream;
        };
      },
      {
        variant: process.env.STARTUP,
        hd: !!process.env.SOAK_SECONDS,
        browserOnly: !!process.env.BROWSER_HOST,
      },
    );
    const url = "http://127.0.0.1:5194/#connect";
    async function load(p) {
      await p.goto(url);
      assert.equal(await p.locator("input[type=password]").count(), 0);
      const id = await p.getByLabel("Your ID", { exact: true }).inputValue();
      assert.match(id, /^\d{9}$/);
      return id;
    }
    const [host, guest] = await Promise.all([load(h), load(g)]);
    assert.notEqual(host, guest);
    const click = (p, name) =>
      p.getByRole("button", { name, exact: true }).click();
    const testLink=process.env.INVITE==="1";
    const create=async()=>{
      await h.evaluate(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:{
        writeText:async s=>{window.copiedLink=s}
      }}));
      await click(h,"Create five-minute invitation");
      await click(h,"Copy private invitation");
      await h.getByText("Copied",{exact:true}).waitFor();
      const hash=await h.evaluate(()=>new URL(window.copiedLink).hash);
      assert.ok(hash.startsWith("#invite/"+host+"/"));
      return hash;
    };
    const join=async hash=>{
      await g.evaluate(v=>{location.hash=v},hash);
      await g.getByText("Join by invitation",{exact:true}).waitFor();
      await g.waitForFunction(()=>location.hash==="#connect");
      assert.equal(await g.getByLabel("Connection ID",{exact:true}).inputValue(),host);
      await click(g,"Connect");
    };
    const rejected=async hash=>{
      await join(hash);
      await g.getByText("Join by invitation",{exact:true}).waitFor();
      await h.getByLabel("Your ID",{exact:true}).waitFor();
      assert.equal(await h.evaluate(()=>window.captures),0);
      await click(g,"Discard invitation");
      await g.waitForTimeout(1800);
    };
    if(testLink){
      const first=await create();
      await click(h,"Revoke invitation");
      await rejected(first);
      const second=await create();
      await rejected(second.slice(0,-1)+(second.endsWith("0")?"1":"0"));
      await join(second);
      await h.getByText(/One-time invitation verified/).waitFor();
      await click(h,"Deny");
      await g.getByText("Join by invitation",{exact:true}).waitFor();
      await click(g,"Discard invitation");
      await g.waitForTimeout(1800);
      await rejected(second);
      console.log("Revocation, tampering, denial and replay rejected before capture");
    }
    for (const role of testLink?["AI Agent"]:["Human", "AI Agent"]) {
      if(testLink)await join(await create());
      else {
      await click(g, role);
      await g
        .getByLabel("Connection ID", { exact: true })
        .fill(host.match(/.../g).join(" "));
      await click(g, "Connect");
      }
      await h.getByText(role + " requests access").waitFor();
      await h.getByText("Device " + guest, { exact: false }).waitFor();
      assert.equal(await h.evaluate(() => window.captures), 0);
      if (role === "Human") {
        await click(h, "Deny");
        await g.getByLabel("Connection ID", { exact: true }).waitFor();
        await g.waitForTimeout(1700);
        continue;
      }
      if (!process.env.BROWSER_HOST)
        await h.getByLabel("Allow mouse and keyboard control").check();
      await click(h, "Accept");
      await g.waitForFunction(
        () => document.querySelector("video")?.videoWidth > 0,
      );
      await g.waitForFunction(() => {
        const v = document.querySelector("video");
        if (!v || v.videoWidth !== 800) return false;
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
      else assert.equal(relays, 0);
      if (process.env.MEASURE_HTTP) {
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
        await g.waitForTimeout(3000);
        const motion=bytes;
        await h.evaluate(()=>{window.still=true});
        await g.waitForTimeout(1000);
        bytes=0;
        await g.waitForTimeout(3000);
        console.log("Poll response bytes over 3s", {motion,idle:bytes});
        if(process.env.MEASURE_HTTP==="check"){
          assert.ok(motion>1000 && motion<150000);
          assert.ok(bytes<motion/4);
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
      await g.locator("video").click();
      await g.keyboard.press("a");
      if (!process.env.BROWSER_HOST)
        await h.waitForFunction(
          () =>
            window.actions.some((e) => e.op === "button") &&
            window.actions.some((e) => e.op === "key"),
        );
      else assert.equal(await h.evaluate(() => window.actions.length), 0);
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
