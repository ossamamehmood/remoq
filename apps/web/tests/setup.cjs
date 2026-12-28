const {chromium} = require("playwright");
const {pathToFileURL} = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
const WebSocket = require("ws");
const {spawn} = require("node:child_process");
const {setTimeout: delay} = require("node:timers/promises");
(async () => {
  const server = spawn(process.execPath, ["transport/server.js"], {
    env:{...process.env, REMOQ_TEST:"1", PORT:"9082"},stdio:"inherit"
  });
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROME || "/usr/bin/chromium"});
    for(let i=0;i<50;i++){
      if(await fetch("http://127.0.0.1:9082/health").then(r=>r.ok).catch(()=>false)) break;
      await delay(100);
    }
    const p = await browser.newPage();
    p.setDefaultTimeout(12000);
    const requests=[];
    await p.routeWebSocket("wss://connect.example.org/signal", remote => {
      requests.push(remote.url());
      const local = new WebSocket("ws://127.0.0.1:9082/signal",{origin:"file://"});
      local.on("message",data=>remote.send(data.toString()));
      local.on("close",()=>remote.close());
      remote.onMessage(msg=>local.send(msg));
      remote.onClose(()=>local.close());
    });
    const panel=process.env.CI ? pathToFileURL(path.resolve("build/panel.html")).href : "http://127.0.0.1/panel.html";
    if (!process.env.CI) await p.route(panel,r=>r.fulfill({path:path.resolve("build/panel.html")}));
    await p.routeWebSocket("wss://0.peerjs.com/**",ws=>ws.send(JSON.stringify({type:"OPEN"})));
    await p.goto(panel);
    await p.getByLabel("Your ID",{exact:true}).waitFor();
    assert.equal(await p.getByLabel("Directory address").count(),0);
    await p.getByText("Advanced",{exact:true}).click();
    await p.getByText("Use private directory").click();
    const address=p.getByLabel("Directory address");
    await p.getByRole("checkbox").check();
    for (const invalid of ["https://remoq.vercel.app","http://example.org","https://example.org/path","https://a:b@example.org"]) {
      await address.fill(invalid);
      await p.getByText("Save and connect").click();
      await p.getByRole("alert").waitFor();
    }
    assert.equal(requests.length,0);
    await address.fill("https://connect.example.org/");
    await p.getByText("Save and connect").click();
    const id=p.getByLabel("Your ID",{exact:true});
    const ready=()=>p.getByRole("button",{name:"Start invitation"}).click({trial:true});
    await ready();
    const first=await id.inputValue();
    assert.match(first,/^\d{9}$/);
    await p.reload();
    await ready();
    assert.equal(await id.inputValue(),first);
    assert.equal(requests.length,2);
    await p.getByRole("button",{name:/Change directory/}).click();
    await p.getByRole("button",{name:"Cancel"}).click();
    await ready();
    assert.equal(await id.inputValue(),first);
    console.log("Release panel passed first-run setup, origin validation, signed registration, ID persistence and settings reset.");
  } finally {await browser?.close();server.kill();}
})();
