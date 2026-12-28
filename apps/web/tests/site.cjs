// Private, loopback-only rehearsal of the independent viewer + directory.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { setTimeout: wait } = require("node:timers/promises");
const WebSocket = require("ws");
const base = "http://127.0.0.1:9081";
const state = mkdtempSync(join(tmpdir(), "remoq-site-"));
let child;
async function start() {
  child = spawn(process.execPath, ["transport/server.js"], {
    stdio: "inherit",
    env: { ...process.env, PORT:"9081", REMOQ_TEST:"1", REMOQ_DIRECT_SITE:"1",
      REMOQ_DB:join(state,"ids.sqlite"), REMOQ_ALLOW_RELAY:"0" }
  });
  for (let i=0; i<50; i++) {
    await wait(100);
    if (child.exitCode !== null) throw Error("Site did not start");
    if (await fetch(base+"/health").then(r=>r.status===204).catch(()=>false)) return;
  }
  throw Error("Site did not become ready");
}
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode) return;
  const done = once(child,"exit");
  child.kill();
  await done;
}
async function run() {
  let browser;
  try {
    await start();
    const page = await fetch(base, {headers:{"Accept-Encoding":"gzip"}});
    assert.equal(page.status, 200);
    assert.equal(page.headers.get("content-encoding"),"gzip");
    assert.equal(page.headers.get("x-frame-options"),"DENY");
    assert.match(await page.text(), /connect-src ws:\/\/127\.0\.0\.1:9081;/);
    const cached = await fetch(base, {headers:{"If-None-Match":page.headers.get("etag")}});
    assert.equal(cached.status,304);
    for (const path of ["/relay","/api/relay","/ids.sqlite","/direct-build/session.js"])
      assert.equal((await fetch(base+path)).status,404);
    for (const [path,origin] of [["/relay",base],["/signal","https://remoq.vercel.app"]]) {
      const socket = new WebSocket(base.replace("http:", "ws:")+path, {origin});
      await new Promise((resolve,reject)=>{
        socket.once("open",()=>reject(Error("Unexpected socket acceptance")));
        socket.once("error",resolve);
      });
    }
    browser = await chromium.launch({executablePath:process.env.CHROME || "/usr/bin/chromium"});
    const tab = await browser.newPage();
    const network = new Set();
    tab.on("request",r=>network.add(new URL(r.url()).origin));
    tab.on("websocket",s=>network.add(s.url()));
    async function register() {
      await tab.goto(base);
      await tab.getByRole("button",{name:"Start invitation"}).click({trial:true,timeout:8000});
      return tab.getByLabel("Your ID",{exact:true}).inputValue();
    }
    const id = await register();
    assert.match(id,/^\d{9}$/);
    await stop();
    await start();
    assert.equal(await register(),id);
    assert.deepEqual([...network].sort(),[base,"ws://127.0.0.1:9081/signal"]);
    console.log("No off-site web requests. Registered ID survived restart. Cache, origin and relay checks passed.");
  } finally {
    await browser?.close();
    await stop();
    rmSync(state,{recursive:true,force:true});
  }
}
run();
