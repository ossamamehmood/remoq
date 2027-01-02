// Only for the dedicated, disposable GitHub Actions desktop fixture.
const path = require("node:path");
const dir = path.resolve(__dirname, "../../native");
const { _electron, chromium } = require("playwright");
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
assert.equal(process.env.GITHUB_ACTIONS, "true");
const room = process.env.VITE_REMOQ_ROOM_TEST === "1";
const nativeID = process.env.REMOQ_NATIVE_ID === "1";
const httpOnly = process.env.REMOQ_TEST_HTTP_ONLY === "1";
const tlsTest = process.env.REMOQ_TLS_TEST === "1";
const localDns = tlsTest ? ["--host-resolver-rules=MAP remoq.test 127.0.0.1"] : [];
const restricted = process.env.REMOQ_RESTRICTED_BROWSER === "1";
const linux = process.platform === "linux";
if (linux)
  assert.match(
    execFileSync("pgrep", ["-af", "^Xvfb "], { encoding: "utf8" }),
    new RegExp("Xvfb " + process.env.DISPLAY + " "),
  );
const x = (...args) => execFileSync("xdotool", args).toString().trim();
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).click();
let host, guest, editor;
(async () => {
  try {
    const a = (host = await _electron.launch({
      executablePath: require(path.join(dir, "node_modules/electron")),
      args: [...localDns,dir],
    }));
    const h = await a.firstWindow();
    await h.getByLabel("Your ID", { exact: true }).waitFor();
    if (process.platform === "darwin")
      console.log(
        await a.evaluate(({ systemPreferences: p }) => ({
          screen: p.getMediaAccessStatus("screen"),
          accessibility: p.isTrustedAccessibilityClient(false),
        })),
      );
    await a.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (_parent, options) => ({
        response:
          options.message.includes("Test guest") &&
          options.buttons[1] === "Allow live control"
            ? 1
            : 0,
      });
    });
    let g;
    if(process.env.REMOQ_GUEST_DISPLAY){
      assert.ok(linux && process.env.REMOQ_GUEST_DISPLAY!==process.env.DISPLAY);
      assert.match(execFileSync("pgrep",["-af","^Xvfb "],{encoding:"utf8"}),new RegExp("Xvfb "+process.env.REMOQ_GUEST_DISPLAY+" "));
      guest=await _electron.launch({
        executablePath: require(path.join(dir,"node_modules/electron")),
        args:[...localDns,dir],
        env:{...process.env,DISPLAY:process.env.REMOQ_GUEST_DISPLAY,
          XAUTHORITY:process.env.REMOQ_GUEST_AUTH,
          XDG_CONFIG_HOME:fs.mkdtempSync(path.join(process.env.RUNNER_TEMP,"remoq-guest-"))}
      });
      g=await guest.firstWindow();
      if(httpOnly)await g.evaluate(()=>{window.RTCPeerConnection=undefined});
      console.log("Native guest on second virtual display");
    }else{
      guest = await chromium.launch({ channel: "chrome", args:localDns });
      g = await guest.newPage();
      if(room)
      await g.addInitScript(() => {
        const Socket=window.WebSocket;
        window.WebSocket=class extends Socket {
          constructor(...args){super(...args);if(this.url.includes("/api/attended"))window.testRoom=this}
        };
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
      else if(restricted)await g.addInitScript(()=>{window.RTCPeerConnection=undefined});
      await g.goto(room ? "http://127.0.0.1:5194/#connect" : "http://127.0.0.1:5178/#connect");
    }
    if(httpOnly)await g.getByLabel("Your ID",{exact:true}).waitFor();
    let polls=0;
    g.on("request",req=>{if(req.url().startsWith("https://remoq.test:9443/poll/relay/"))polls++});
    await h.getByLabel("Your display name").fill("Studio");
    await g.getByLabel("Your display name").fill("Test guest");
    if(!restricted && !nativeID){
      await button(h, "Start invitation");
      await h.getByText("Private invitation").waitFor();
    }
    await g
      .getByLabel("Connection ID")
      .fill(await h.getByLabel("Your ID", { exact: true }).inputValue());
    if(!nativeID && !restricted && !process.env.VITE_REMOQ_ORIGIN)await g
      .getByLabel("One-time password")
      .fill(
        await h.getByLabel("One-time password", { exact: true }).inputValue(),
      );
    if (restricted || nativeID) {
      assert.equal(await h.getByRole("button", {name:/invitation/i}).count(), 0);
      assert.equal(await g.locator("input[type=password]").count(), 0);
    }
    await button(g, "AI Agent");
    if (process.env.FORCE_RELAY) await g.getByLabel("Use compatibility relay first").check();
    const sockets=[];
    g.on("websocket",w=>sockets.push(new URL(w.url())));
    const dial=Date.now();
    await button(g, "Connect");
    await h.getByText("AI Agent requests access").waitFor();
    if(room)console.log("Room sockets", sockets.filter(u=>u.pathname==="/api/attended").length, (await h.locator("dialog[open]").innerText()).replace(/\d{9}/g,"[id]").slice(0,220));
    if (restricted || process.env.FORCE_RELAY) await h.getByText(room?/Encrypted Remoq room/:/Encrypted independent relay/).waitFor();
    console.log("Pair reached permission dialog in ms",Date.now()-dial);
    if(nativeID)assert.equal(await h.getByText(/Encrypted independent relay/).count(),0);
    await h.getByRole("checkbox").check();
    if (!restricted && !process.env.FORCE_RELAY) {
      // Drop the initial grant notification to verify guest-initiated sync.
      await h.evaluate(() => {
        const send = RTCDataChannel.prototype.send;
        RTCDataChannel.prototype.send = function (value) {
          if (this.label === "remoq" && typeof value === "string" && JSON.parse(value).kind === "state") {
            RTCDataChannel.prototype.send = send;
            return;
          }
          return send.call(this,value);
        };
      });
    }
    const approved=Date.now();
    await button(h, "Accept");
    await g
      .getByText("Live · mouse and keyboard enabled")
      .waitFor()
      .catch(async (e) => {
        for (const page of [h, g])
          console.log(await page.getByRole("status").allTextContents());
        console.log(
          "windows",
          a.windows().map((page) => page.url().split("/").pop()),
        );
        throw e;
      });
    await g.waitForFunction(
      () => document.querySelector("video")?.videoWidth > 1,
    );
    console.log("Real desktop stream and active control, ms from approval", Date.now()-approved);
    if(nativeID || tlsTest || room){
      assert.ok(!sockets.some(u=>u.hostname.endsWith("vercel.app")));
      if(room)assert.ok(sockets.some(u=>u.href==="ws://127.0.0.1:9080/api/attended"));
      else if(httpOnly)assert.ok(polls>0);
      else if(tlsTest)assert.ok(sockets.some(u=>u.href==="wss://remoq.test:9443/relay"));
      if(nativeID)assert.ok(!sockets.some(u=>u.pathname==="/relay"));
      await button(g,"Connection stats");
      await wait(4500);
      const stats=await g.locator(".session-stats").innerText();
      console.log(stats);
      assert.match(stats,nativeID?/Selected pair/:httpOnly?/Encrypted HTTPS relay/:/Encrypted WebSocket relay/);
      assert.equal(stats.includes("Low data"),!nativeID);
      await button(g,"Connection stats");
    }
    if(process.env.REMOQ_NOTEPAD_TEST==="1"){
      assert.ok(room && process.platform==="win32");
      const toolbar=a.windows().find(w=>w.url().endsWith("toolbar.html"));
      await button(toolbar,"Text");
      await h.getByPlaceholder("Type or use system dictation").fill("Live text check");
      await button(h,"Send message");
      await g.getByText("Live text check",{exact:true}).waitFor();
      await g.getByText("Live · mouse and keyboard enabled").waitFor();
      await toolbar.getByText("Pause",{exact:true}).waitFor();
      const start=Date.now();
      await button(toolbar,"Call");
      await g.getByRole("alert").filter({hasText:"Incoming call from host"}).waitFor({timeout:2000});
      const elapsed=Date.now()-start;
      console.log("Native Call to agent alert ms",elapsed);
      assert.ok(elapsed<2000);
      await toolbar.getByText("Ringing",{exact:true}).waitFor();
      // Simulate the agent's acknowledgment only. No external audio provider.
      await button(g,"I started voice");
      await toolbar.getByText("End call",{exact:true}).waitFor();
      editor=spawn("python",["-X","utf8","-u",path.join(__dirname,"windows-notepad.py"),"--session"],
        {stdio:["pipe","pipe","inherit"]});
      const lines=require("node:readline").createInterface({input:editor.stdout})[Symbol.asyncIterator]();
      assert.equal((await lines.next()).value,"ready");
      const sample="Remoq v1.21.0 — encrypted! ABC xyz 123 @#$%\nRepeat: 111222333 aaa BBB. café naïve résumé € £ ✓\n";
      const ordinary="Remoq ABC 123! 0123456789 123123 9876543210";
      await g.locator("video").focus();
      await g.keyboard.type(ordinary);
      await wait(1500);
      editor.stdin.write(JSON.stringify(ordinary)+"\n");
      const typed=(await lines.next()).value;
      console.log("Ordinary digits",typed);
      assert.equal(typed,"expected="+ordinary.length+" read="+ordinary.length+" exact=True");
      let expected=ordinary;
      for(const size of [255,638,2000,5000]){
        const text=sample.repeat(60).slice(0,size);
        await g.getByLabel("Remote keyboard").fill(text);
        await button(g,"Send");
        if(size===5000){
          await g.getByText(/^Sending [1-9][0-9]* \/ 5000 characters/).waitFor();
          await g.evaluate(()=>window.testRoom.close(4003));
        }
        await g.getByText("Host input adapter received "+size+" / "+size+" characters. Check the text in the app.",{exact:true}).waitFor().catch(async error=>{
          for(const page of [g,h,toolbar]){
            const body=await page.locator("body").innerText().catch(()=>"closed");
            console.log("Test session",body.replace(/\d{9}/g,"[id]").slice(0,850));
          }
          editor.stdin.write(JSON.stringify(expected+text)+"\n");
          console.log("Editor on timeout",(await lines.next()).value);
          throw error;
        });
        expected+=text;
        editor.stdin.write(JSON.stringify(expected)+"\n");
        const result=(await lines.next()).value;
        console.log("Relay Notepad",result);
        assert.equal(result,"expected="+expected.length+" read="+expected.length+" exact=True");
        if(size===638){
          await button(g,"End request");
          await toolbar.getByText("Call",{exact:true}).waitFor();
          await g.getByText("Live · mouse and keyboard enabled").waitFor();
        }
      }
      await button(toolbar,"Pause");
      await toolbar.getByText("Resume",{exact:true}).waitFor();
      await g.getByText("Host paused sharing.").waitFor();
      await g.evaluate(()=>{window.pausedRoom=window.testRoom;window.testRoom.close(4003)});
      await g.waitForFunction(()=>window.testRoom!==window.pausedRoom && window.testRoom.readyState===1);
      await g.getByText("Host paused sharing.").waitFor();
      assert.equal(await g.getByLabel("Remote keyboard").count(),0);
      await g.keyboard.type("should stay blocked");
      await button(toolbar,"Resume");
      await g.getByLabel("Remote keyboard").waitFor();
      await wait(800);
      editor.stdin.write(JSON.stringify(expected)+"\n");
      assert.equal((await lines.next()).value,"expected="+expected.length+" read="+expected.length+" exact=True");
      console.log("Host and viewer agreed on pause across relay loss. Editor unchanged after resume.");
      const exited=new Promise(resolve=>editor.once("exit",resolve));
      editor.stdin.end();
      assert.equal(await exited,0);
      await button(toolbar,"Disconnect");
      await g.getByLabel("Connection ID").waitFor();
      return;
    }
    await a.evaluate(({ screen }) => {
      screen.emit("display-metrics-changed", {}, screen.getPrimaryDisplay(), [
        "workArea",
      ]);
    });
    if (linux) {
      editor = spawn("/usr/bin/python3", [path.join(__dirname, "scratch.py")], {
        stdio: "inherit",
      });
      await wait(500);
      const edit = execFileSync("timeout", [
        "10",
        "xdotool",
        "search",
        "--sync",
        "--onlyvisible",
        "--name",
        "Synthetic scratch",
      ])
        .toString()
        .split("\n")[0];
      x("windowfocus", edit);
    } else {
      await a.evaluate(async ({ BrowserWindow, screen, app }) => {
        const { x, y, width, height } = screen.getPrimaryDisplay().bounds;
        const w = (global.scratchWindow = new BrowserWindow({
          x: x + 24,
          // Keep the disposable editor away from the macOS Dock.
          y: y + Math.floor((height-280)/2),
          width: 480,
          height: 280,
          frame: false,
          acceptFirstMouse: true,
          alwaysOnTop: true,
          webPreferences: { sandbox: true, nodeIntegration: false },
        }));
        await w.loadURL(
          "data:text/html," +
            encodeURIComponent(
              '<title>Scratch</title><textarea onclick="this.value+=&quot;click&quot;" style="position:fixed;inset:0;width:100%;height:100%;background:#12d477"></textarea>',
            ),
        );
        if (process.platform === "darwin") app.focus({ steal: true });
        w.show();
        w.focus();
      });
      await wait(800);
    }
    // On the disposable runner the guest and the editor share a desktop.
    // Establish the destination before each separate typing task. Never
    // refocus mid-send, rewrite the field or replay missing characters.
    async function prepareScratch(label) {
      if(process.platform!=="darwin")return;
      // Background runner services can activate just after the first
      // click. Require a stable destination before the first long block.
      if(label==="Physical keyboard")await wait(1800);
      const focused=await a.evaluate(()=>global.scratchWindow.isFocused());
      if(!focused){
        console.log(label,"scratch lost focus before send");
        await a.evaluate(({app})=>{
          app.focus({steal:true});
          global.scratchWindow.focus();
        });
        await wait(250);
      }
      assert.ok(await a.evaluate(async()=>{
        const w=global.scratchWindow;
        return w.isFocused() && await w.webContents.executeJavaScript(
          'document.hasFocus() && document.activeElement.tagName==="TEXTAREA"');
      }),label+" needs a focused editor");
    }
    const read = async () =>
      linux
        ? fs.readFileSync("/tmp/inputresult", "utf8")
        : a.evaluate(() =>
            global.scratchWindow.webContents.executeJavaScript(
              'document.querySelector("textarea").value',
            ),
          );
    const diagnostics = async () => {
      if (linux) return;
      const info = await a.evaluate(async ({ screen }) => {
        const w = global.scratchWindow;
        return {
          display: screen.getPrimaryDisplay().bounds,
          scale: screen.getPrimaryDisplay().scaleFactor,
          editor: w.getBounds(),
          focused: w.isFocused(),
          pointer: screen.getCursorScreenPoint(),
          field: await w.webContents.executeJavaScript(
            "document.activeElement.tagName",
          ),
        };
      });
      console.log("scratch", JSON.stringify(info));
    };
    await diagnostics();
    const v = g.locator("video");
    // Aim at pixels from the synthetic editor in the actual incoming stream.
    // Avoid center clicks into unrelated OS dialogs on hosted desktops.
    const clickEditor = async () => {
      if (linux) return v.click();
      const handle = await g.waitForFunction(
        () => {
          const el = document.querySelector("video");
          if (!el?.videoWidth) return false;
          const canvas = document.createElement("canvas");
          canvas.width = 320;
          canvas.height = Math.round((320 * el.videoHeight) / el.videoWidth);
          const c = canvas.getContext("2d");
          c.drawImage(el, 0, 0, canvas.width, canvas.height);
          const data = c.getImageData(0, 0, canvas.width, canvas.height).data;
          const green = (x, y) => {
            const i = 4 * (y * 320 + x);
            return (
              data[i] < 50 &&
              data[i + 1] > 185 &&
              Math.abs(data[i + 2] - 119) < 25
            );
          };
          const r = el.getBoundingClientRect();
          const w = Math.min(
              r.width,
              (r.height * el.videoWidth) / el.videoHeight,
            ),
            h = (w * el.videoHeight) / el.videoWidth;
          for (let y = canvas.height - 24; y > 12; y -= 4)
            for (let x = 18; x < 160; x += 4) {
              if (
                green(x, y) &&
                green(x - 8, y) &&
                green(x + 8, y) &&
                green(x, y - 8) &&
                green(x, y + 8)
              ) {
                const px = (r.width - w) / 2 + (w * x) / 320,
                  py = (r.height - h) / 2 + (h * y) / canvas.height;
                if (r.y + py < innerHeight - 4 && r.y + py > 4)
                  return { x: px, y: py };
              }
            }
          return false;
        },
        null,
        { timeout: 14000, polling: 150 },
      );
      const position = await handle.jsonValue();
      console.log("Found synthetic editor in live video", position);
      await v.hover({ position });
      await wait(200);
      await v.click({ position });
    };
    await v.scrollIntoViewIfNeeded();
    await wait(550);
    await diagnostics();
    await clickEditor();
    await wait(450);
    await g.keyboard.type("remoqRC", { delay: 90 });
    await g.keyboard.press("Shift+KeyR");
    await g.keyboard.type("ReCa!");
    await g.keyboard.press("Shift+Digit1");
    if(room) await v.evaluate(video=>{
      for(const [key,code] of [["a","KeyA"],["1","Digit1"],["/","Slash"]])
        for(const type of ["keydown","keyup"])
          video.dispatchEvent(new KeyboardEvent(type,{key,code,shiftKey:true,bubbles:true}));
    });
    await wait(2600);

    await diagnostics();
    console.log("editor received", await read());
    assert.match(await read(),room ? /click.*remoqRCRReCa!!A!\?/ : /click.*remoqRCRReCa!!/);
    if(room || process.env.REMOQ_EXACT_EDITOR==="1"){
      const sample=fs.readFileSync(path.join(__dirname,"exact.txt"),"utf8").replace(/\r\n/g,"\n").trimEnd();
      const check=async (expected,label)=>{
        for(let i=0;i<400;i++){
          const value=await read();
          if(value===expected){console.log(label,expected.length,"exact editor characters");return}
          if(value.length>=expected.length)break;
          await wait(100);
        }
        const finalValue=await read();
        if(finalValue!==expected){
          console.log("Editor length",finalValue.length,"expected",expected.length);
          await diagnostics();
          for(const page of [g,h]){
            const status=await page.getByRole("status").allTextContents();
            console.log("Session state",status.map(s=>s.replace(/\d{9}/g,"[ID]")));
          }
        }
        assert.equal(finalValue,expected,label);
      };
      await prepareScratch("Physical keyboard");
      assert.equal(await v.evaluate(video=>document.activeElement===video),true);
      let expected=await read();
      const rows=sample.split("\n");
      for(let i=0;i<rows.length;i++){
        if(i)await g.keyboard.press("Enter");
        await g.keyboard.type(rows[i]);
      }
      expected+=sample;
      await check(expected,"Physical keyboard");
      const report="v1.20.0 encrypted";
      await prepareScratch("Version and word");
      await g.keyboard.type(report);
      expected+=report;
      await check(expected,"Version and word");
      if(process.platform==="win32"){
        await a.evaluate(()=>global.scratchWindow.webContents.executeJavaScript(
          "window.digitEvents=[]; document.addEventListener('keydown',e=>window.digitEvents.push(e.code)); true"));
        await g.keyboard.type("123123");
        expected+="123123";
        await check(expected,"Digit codes");
        assert.deepEqual(await a.evaluate(()=>global.scratchWindow.webContents.executeJavaScript(
          "window.digitEvents")),["Digit1","Digit2","Digit3","Digit1","Digit2","Digit3"]);
      }
      for(const value of [sample,"v1.20.0 encrypted —",...(room?[sample.repeat(30).slice(0,5000)]:[])]){
        await g.getByLabel("Remote keyboard").fill(value);
        await prepareScratch("Remote keyboard");
        await button(g,"Send");
        if(value.length===5000){
          await g.getByText(/^Sending [1-9][0-9]* \/ 5000 characters/).waitFor();
          await g.evaluate(()=>window.testRoom.close(4003));
        }
        expected+=value;
        await check(expected,"Remote keyboard");
        await g.getByText("Host input adapter received "+value.length+" / "+value.length+" characters. Check the text in the app.",{exact:true}).waitFor();
      }
    }
    if (process.env.REMOQ_DURATION_TEST === "1") {
      console.log(
        "Checking the live session after the previous ten-minute boundary",
      );
      await wait(610000);
      await clickEditor();
      await wait(450);
      await g.keyboard.type("later", { delay: 90 });
      await wait(1200);
      assert.match(await read(), /later/);
      console.log("Input still works beyond ten minutes");
    }
    const bar = a.windows().find((w) => w.url().endsWith("toolbar.html"));
    await button(bar, "Pause");
    await g.getByText("Host paused sharing.").waitFor();
    await g.keyboard.type("blocked");
    await wait(400);
    assert.doesNotMatch(await read(), /blocked/);
    await button(bar, "Resume");
    await g.getByText("Live · mouse and keyboard enabled").waitFor();
    await clickEditor();
    await wait(450);
    await g.keyboard.type("again", { delay: 90 });
    await wait(800);
    assert.match(await read(), /again/);
    await button(bar, "Disconnect");
    await g.getByLabel("Connection ID").waitFor();
    console.log("Toolbar pause, resume, end OK");
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    editor?.kill();
    await guest?.close();
    await host?.close();
  }
})();
