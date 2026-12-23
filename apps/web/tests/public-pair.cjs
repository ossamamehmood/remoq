// Explicit opt-in only. Uses the public rendezvous service and generated video.
// The file panel exercises the desktop bundle without any OS control bridge.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const panel = pathToFileURL("build/panel.html").href;
const web = process.env.TEST_WEB || "http://127.0.0.1:5178/#connect";
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROME});
  try {
    for (const [from,to] of [[web,web],[panel,web],[web,panel]]) {
      console.log(from === panel ? "panel host" : to === panel ? "panel guest" : "web pair");
      const h = await b.newPage(), g = await b.newPage();
      for (const p of [h,g]) {
        p.setDefaultTimeout(35000);
        p.on("websocket", ws => ws.on("framereceived", ({payload}) => console.log(JSON.parse(payload).type)));
      }
    await h.addInitScript(() => {
      window.captures = 0;
      Object.defineProperty(screen, "isExtended", {
        get: () => !!window.multiDisplay,
      });
      navigator.mediaDevices.getDisplayMedia = async () => {
        window.captures++;
        const canvas = document.createElement("canvas");
        canvas.width = 800;
        canvas.height = 450;
        const c = canvas.getContext("2d");
        setInterval(() => {
          c.fillStyle = "#bcff55";
          c.fillRect(0, 0, 800, 450);
          c.fillStyle = "black";
          c.fillText("Test " + Date.now(), 100, 200);
        }, 80);
        window.synthetic = canvas.captureStream(12);
        const track = window.synthetic.getVideoTracks()[0];
        track.getSettings = () => ({
          displaySurface: window.surface || "browser",
          width: screen.width,
          height: screen.height,
        });
        return window.synthetic;
      };
    });
      await Promise.all([h.goto(from),g.goto(to)]);
      const click = (p,name) => p.getByRole("button",{name,exact:true}).click();
      await h.getByLabel("Your display name").fill("Test host");
      await g.getByLabel("Your display name").fill("Test guest");
      await click(h,"Start invitation");
      await h.getByText("Private invitation").waitFor();
      for(const [a,c] of [["Your ID","Connection ID"],["One-time password","One-time password"]]) {
        await g.getByLabel(c).fill(await h.getByLabel(a,{exact:true}).inputValue());
      }
      await click(g,"Connect");
      await h.getByText("Human requests access").waitFor();
      await click(h,"Accept");
      await g.waitForFunction(()=> document.querySelector("video")?.videoWidth === 800);
      console.log("Approved video received");
      await click(h,"Disconnect");
      await g.getByLabel("Connection ID").waitFor();
      await h.close();
      await g.close();
    }
  } finally { await b.close(); }
})();
