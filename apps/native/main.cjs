const {
  app,
  BrowserWindow,
  screen,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  session,
  powerMonitor,
} = require("electron");
const path = require("node:path");
const { spawn, execFile } = require("node:child_process");
const { hostname } = require("node:os");
const { pathToFileURL } = require("node:url");
let win,
  permit,
  active,
  quitting = false,
  generation = 0;
const preload = path.join(__dirname, "preload.cjs");
const url = (file) => pathToFileURL(path.join(__dirname, file)).href;
function secureWindow(options) {
  const w = new BrowserWindow({
    ...options,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      preload,
      backgroundThrottling: false,
      devTools: !app.isPackaged,
    },
  });
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  w.webContents.on("will-navigate", (e) => e.preventDefault());
  w.webContents.on("will-attach-webview", (e) => e.preventDefault());
  w.webContents.on("render-process-gone", () => finish(true));
  w.webContents.on("unresponsive", () => finish(true));
  return w;
}
function sender(e, w, file) {
  return (
    !!w &&
    !w.isDestroyed() &&
    e.sender === w.webContents &&
    e.senderFrame === w.webContents.mainFrame &&
    e.senderFrame.url === url(file)
  );
}
function notify(action) {
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed())
    win.webContents.send("action", action);
}
function stopInput(a) {
  const child = a?.child;
  if (!child) return;
  clearInterval(a.poll);
  a.child = null;
  child.stdin.end('{"op":"reset"}\n');
  setTimeout(() => {
    if (child.exitCode === null) child.kill();
  }, 500).unref();
}
function finish(tell = false) {
  generation++;
  permit = null;
  const a = active;
  if (!a) return;
  active = null;
  a.recognizer?.kill();
  globalShortcut.unregisterAll();
  stopInput(a);
  for (const w of [a.bar, a.pointer]) if (w && !w.isDestroyed()) w.destroy();
  if (tell) notify("disconnect");
  if (!quitting && win && !win.isDestroyed()) win.show();
}
function sendStatus(a) {
  if (!a.bar.isDestroyed())
    a.bar.webContents.send("status", {
      name: a.name,
      local: !!a.local,
      role: a.role,
      voice:a.voice, canCall:a.canCall, message:a.message,
      paused: a.paused,
      recovering: a.recovering,
      control: !!a.child,
    });
}
function pause(flag) {
  const a = active;
  if (!a || a.paused === flag) return;
  if (!flag) {
    a.composing=false;
    a.recognizer?.kill();
    win.hide();
  }
  a.paused = flag;
  a.epoch++;
  if (flag) {
    a.pointer?.hide();
    a.child?.stdin.write('{"op":"reset"}\n');
  }
  sendStatus(a);
}
async function inputProcess(a) {
  const binary = path.join(
    app.isPackaged
      ? process.resourcesPath
      : path.resolve(__dirname, "../../target/debug"),
    process.platform === "win32" ? "remoq-input.exe" : "remoq-input",
  );
  const priority=a.role==="AI Agent";
  const child = spawn(binary, priority?["--attended","--agent-priority"]:["--attended"], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  a.child = child;
  a.receipts = new Map();
  a.serial = 0;
  require("node:readline").createInterface({input:child.stdout}).on("line",line=>{
    if(priority && active===a && (line==="local" || line==="idle")){
      a.local=line==="local";
      if(a.local)a.pointer?.hide();
      sendStatus(a);
      notify(line);
    }
    if(/^interrupted [0-9]+$/.test(line))a.receipts.get(Number(line.slice(12)))?.("interrupted");
    if(/^skipped [0-9]+$/.test(line))a.receipts.get(Number(line.slice(8)))?.("local");
    if (/^[0-9]+$/.test(line)) a.receipts.get(Number(line))?.(true);
  });
  child.once("exit",()=>{for(const reply of a.receipts.values()) reply(false)});
  return new Promise((resolve) => {
    const fail = () => {
      resolve(false);
      if (a === active && child === a.child) finish(true);
    };
    child.once("error", fail);
    child.stdin.on("error", fail);
    child.once("exit", fail);
    const t = setTimeout(() => resolve(false), 6000);
    child.stdout.once("data", (d) => {
      clearTimeout(t);
      if(priority && active===a && d.toString().trim()==="ready"){
        a.poll=setInterval(()=>{
          if(active===a && child.stdin.writable && !child.stdin.writableLength)
            child.stdin.write('{"op":"poll"}\n');
        },50);
      }
      resolve(d.toString().trim() === "ready");
    });
  });
}
async function approve(req, callback) {
  const ticket = generation;
  const wanted = permit;
  permit = null;
  if (
    !wanted ||
    Date.now() > wanted.until ||
    active ||
    !req.userGesture ||
    req.audioRequested ||
    req.frame !== win.webContents.mainFrame ||
    req.frame.url !== url("panel.html")
  )
    return callback(null);
  const single = screen.getAllDisplays().length === 1;
  const control = wanted.control && single && !process.env.WAYLAND_DISPLAY;
  const result = await dialog.showMessageBox(win, {
    type: "warning",
    title: "Remoq • Confirm access",
    message: wanted.name + " · " + wanted.role,
    detail: control
      ? "Allow this guest to see your display and use your mouse and keyboard until sharing ends? They can act with your permissions. Verify their identity first."
      : "Share the entire primary display until sharing ends? Notifications and private windows will be visible. Verify the caller separately.",
    ...(wanted.role==="AI Agent" ? {
      checkboxLabel:"Call also opens Remoq Voice in my default browser. The guest can see this tab unless paused.",
      checkboxChecked:false,
    } : {}),
    buttons: ["Deny", control ? "Allow live control" : "Share display"],
    defaultId: 0,
    cancelId: 0,
  });
  if (
    ticket !== generation ||
    result.response !== 1 ||
    active ||
    Date.now() > wanted.until
  )
    return callback(null);
  const display = screen.getPrimaryDisplay();
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width: 0, height: 0 },
  });
  const source =
    sources.find((s) => s.display_id === String(display.id)) ||
    (single && sources.length === 1 ? sources[0] : null);
  if (ticket !== generation || !source || active || Date.now() > wanted.until)
    return callback(null);
  const { x, y, width } = display.bounds;
  const bar = secureWindow({
    title: "Remoq session controls",
    x: x + Math.floor((width - Math.min(width,640)) / 2),
    y: y + 8,
    width: Math.min(width,640),
    height: 54,
    resizable: false,
    frame: false,
    alwaysOnTop: true,
    show: false,
    skipTaskbar: false,
    backgroundColor: "#171b20",
  });
  const a = (active = {
    ...wanted,
    voiceTab:result.checkboxChecked===true,
    control,
    bar,
    display,
    child: null,
    paused: false,
    epoch: 0,
    recovering: false,
  });
  bar.setAlwaysOnTop(true, "screen-saver");
  bar.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  bar.on("minimize", () => finish(true));
  bar.on("closed", () => {
    if (active === a) finish(true);
  });
  await bar.loadFile(path.join(__dirname, "toolbar.html"));
  if (active !== a) return callback(null);
  bar.showInactive();
  if (
    !globalShortcut.register("CommandOrControl+Shift+X", () => finish(true)) &&
    control
  ) {
    finish(true);
    callback(null);
    return;
  }
  if (control) {
    if (!(await inputProcess(a)) || active !== a) {
      finish(true);
      dialog.showErrorBox(
        "Input unavailable",
        "Check Accessibility permissions on macOS or an X11 session on Linux. Start a fresh invitation.",
      );
      return callback(null);
    }
    const pointer = (a.pointer = secureWindow({
      width: 180,
      height: 32,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      focusable: false,
      skipTaskbar: true,
      show: false,
      resizable: false,
    }));
    pointer.setIgnoreMouseEvents(true);
    await pointer.loadFile(path.join(__dirname, "pointer.html"));
    if (active !== a) return callback(null);
    pointer.webContents.send("status", { name: a.name });
  }
  sendStatus(a);
  win.hide();
  callback({ video: source });
}
function relay(e, v, tracked=false) {
  const a = active;
  if (
    !a ||
    !a.child ||
    a.recovering || a.paused ||
    !sender(e, win, "panel.html") ||
    !v ||
    !a.bar.isVisible()
  )
    return;
  if(a.local || (a.composing && win.isFocused()))return tracked?"local":undefined;
  if (a.child.stdin.writableLength > 4096)
    return finish(true);
  const { op } = v;
  if (op==="text" && (!tracked || typeof v.text!=="string" || !v.text ||
      Array.from(v.text).length>32 || /[\x00-\x08\x0b-\x1f\x7f-\x9f]|[\ud800-\udfff]/u.test(v.text))) return;
  if (v.mods!==undefined && (!Number.isInteger(v.mods)||v.mods<0||v.mods>7)) return;
  if (!["key", "reset", "move", "button", "wheel","text"].includes(op)) return;
  if (
    op === "key" &&
    (typeof v.key !== "string" ||
      v.key.length > 16 ||
      typeof v.down !== "boolean")
  )
    return;
  if (["move", "button", "wheel"].includes(op)) {
    if (![v.u, v.v].every((t) => Number.isFinite(t) && t >= 0 && t < 1)) return;
    const { x, y, width, height } = a.display.bounds;
    const px = x + Math.floor(v.u * width),
      py = y + Math.floor(v.v * height);
    const r = a.bar.getBounds();
    if (
      px >= r.x - 6 &&
      px <= r.x + r.width + 6 &&
      py >= r.y - 6 &&
      py <= r.y + r.height + 6
    ) {
      a.child.stdin.write('{"op":"reset"}\n');
      return;
    }
    a.pointer.setPosition(
      px + 12 > width + x - 180 ? px - 182 : px + 12,
      py > height + y - 45 ? py - 36 : py + 9,
    );
    if (!a.pointer.isVisible()) a.pointer.showInactive();
  }
  const receipt=tracked ? ++a.serial : undefined;
  const line = JSON.stringify({
    op, receipt,
    text:op==="text"?v.text:undefined,
    offset:op==="text" && Number.isSafeInteger(v.offset) && v.offset>=0 && v.offset<32768 ? v.offset : undefined,
    mods:op==="key"?v.mods:undefined,
    key: v.key,
    glyph: op === "key" && typeof v.glyph === "string" && Array.from(v.glyph).length === 1 ? v.glyph : undefined,
    u: v.u,
    v: v.v,
    button: v.button,
    down: v.down,
    dy: v.dy,
  });
  if (Buffer.byteLength(line)>480) return;
  if (!tracked) {a.child.stdin.write(line+"\n"); return;}
  return new Promise(resolve=>{
    const timer=setTimeout(()=>{reply(false);if(active===a)finish(true)},6000);
    const reply=ok=>{clearTimeout(timer);a.receipts.delete(receipt);resolve(ok)};
    a.receipts.set(receipt,reply);
    a.child.stdin.write(line+"\n");
  });
}
app.whenReady().then(() => {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, p, cb, details) => {
    if(p==="media"){
      const a=active;
      if(wc!==win?.webContents || wc.getURL()!==url("panel.html") ||
         !details.isMainFrame || details.mediaTypes?.length!==1 || details.mediaTypes[0]!=="audio" ||
         (a && (a.role!=="Human" || a.paused || a.recovering || !a.canCall)))return cb(false);
      const choice=dialog.showMessageBoxSync(a?.bar || win,{
        type:"question",buttons:["Cancel","Use microphone"],defaultId:0,cancelId:0,
        message:"Use your microphone for this Remoq voice call?"
      });
      return cb(choice===1 && active===a && !a?.paused && !a?.recovering);
    }
    cb(
      wc === win?.webContents &&
        ["display-capture", "fullscreen", "clipboard-sanitized-write"].includes(
          p,
        ),
    );
  });
  ses.setDisplayMediaRequestHandler((req, cb) =>
    approve(req, cb).catch(() => {
      finish(true);
      cb(null);
    }),
  );
  ipcMain.on("name", (e) => {
    e.returnValue = hostname().split(".")[0].slice(0, 32);
  });
  ipcMain.handle("local-agent-path", async (e) => {
    if (!sender(e, win, "panel.html") || active) return "";
    const directory = !app.isPackaged
      ? path.resolve(__dirname, "../../target/debug")
      : process.platform === "darwin"
        ? path.dirname(process.execPath)
        : process.resourcesPath;
    const binary = path.join(directory, process.platform === "win32" ? "remoq.exe" : "remoq");
    const fs = require("node:fs/promises");
    try {
      await fs.access(binary, require("node:fs").constants.X_OK);
      return (await fs.stat(binary)).isFile() ? binary : "";
    } catch {
      return "";
    }
  });
  ipcMain.handle("dictate", (e) => {
    const a = active;
    if (
      process.platform !== "win32" ||
      !sender(e, win, "panel.html") ||
      !a?.paused ||
      !win.isFocused() ||
      a.recognizer
    )
      return "";
    // Fixed local dictation request. Neither peer content nor the transcript enters a command.
    const engine = path.join(
      process.env.SystemRoot,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    );
    const script = `$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Speech
$recognizer=New-Object System.Speech.Recognition.SpeechRecognitionEngine
try {
  $recognizer.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $recognizer.SetInputToDefaultAudioDevice()
  $result=$recognizer.Recognize([TimeSpan]::FromSeconds(8))
  if ($result) { [Console]::Write($result.Text) }
} finally { $recognizer.Dispose() }`;
    return new Promise((resolve) => {
      a.recognizer = execFile(
        engine,
        ["-NonInteractive", "-NoProfile", "-Command", script],
        { timeout: 16000, maxBuffer: 4096, windowsHide: true },
        (err, text) => {
          a.recognizer = null;
          resolve(
            !err && active === a && a.paused ? text.trim().slice(0, 400) : "",
          );
        },
      );
    });
  });
  ipcMain.handle("prepare", (e, v) => {
    if (sender(e, win, "panel.html") && !active && v) {
      permit = {
        name: String(v.name || "Unnamed guest").slice(0, 32),
        role: v.role === "AI Agent" ? "AI Agent" : "Human",
        control: v.control === true,
        until: Date.now() + 60000,
      };
      // Capture uses the primary display. Zero indicates an unknown refresh rate.
      const hz = screen.getPrimaryDisplay().displayFrequency;
      return Number.isFinite(hz) && hz > 0 ? hz : true;
    }
    return false;
  });
  ipcMain.handle(
    "sharing",
    (e) => sender(e, win, "panel.html") && !!active?.child,
  );
  ipcMain.on("recovering", (e, flag) => {
    if (!active || !sender(e, win, "panel.html")) return;
    active.recovering = !!flag;
    if (flag) {
      active.pointer?.hide();
      active.child?.stdin.write('{"op":"reset"}\n');
    }
    sendStatus(active);
  });
  ipcMain.on("pause", (e, flag) => {
    if (sender(e, win, "panel.html")) pause(!!flag);
  });
  ipcMain.on("end", (e) => {
    if (sender(e, win, "panel.html")) finish();
  });
  ipcMain.on("input", (e,v)=>relay(e,v));
  ipcMain.handle("input-confirmed", (e,v)=>relay(e,v,true));
  ipcMain.on("call-state",(e,state,available)=>{
    if(!active || !sender(e,win,"panel.html"))return;
    active.voice=state;
    active.canCall=available===true;
    sendStatus(active);
  });
  ipcMain.on("close-draft",e=>{
    if(!active?.composing || !sender(e,win,"panel.html"))return;
    active.composing=false;
    if(!active.paused && !active.recovering)win.hide();
  });
  ipcMain.on("guest-message",(e,message)=>{
    if(!active || active.role!=="Human" || !sender(e,win,"panel.html"))return;
    active.message=String(message).slice(0,400);
    sendStatus(active);
  });
  ipcMain.on("command", (e, cmd) => {
    if (!sender(e, active?.bar, "toolbar.html")) return;
    if (cmd === "stop") finish(true);
    if (active?.recovering && cmd !== "pause") return;
    if (cmd === "pause" || cmd === "resume") {
      // Revoke input immediately. Only the session can confirm a resume.
      if(cmd==="pause")pause(true);
      notify(cmd);
    }
    if(cmd==="call"){
      if(active?.role==="AI Agent"){
        notify("call");
        if(active.voiceTab && !["sending","delivered","reported"].includes(active.voice)){
          // Only a toolbar command can open this fixed, credential-free page.
          // No guest-provided URL, conversation identifier or command.
          void require("electron").shell.openExternal("https://remoq.vercel.app/voice.html")
            .catch(()=>dialog.showErrorBox("Remoq Voice","Open the signed-in conversation and start voice there."));
        }
      }else if(active?.canCall && !active.paused)notify("call");
      return;
    }
    if (cmd === "message") {
      active.composing=true;
      active.child?.stdin.write('{"op":"reset"}\n');
      notify(cmd);
      win.show();
      win.focus();
    }
  });
  for (const event of ["display-added", "display-removed"])
    screen.on(event, () => finish(true));
  screen.on("display-metrics-changed", (_event, _display, changed) => {
    // The macOS Dock and menu bar can resize the work area when the toolbar
    // appears. Capture and pointer mapping both use the full display bounds.
    if (Array.isArray(changed) && changed.length === 1 && changed[0] === "workArea")
      return;
    finish(true);
  });
  for (const event of ["suspend", "lock-screen"])
    powerMonitor.on(event, () => finish(true));
  win = secureWindow({
    width: 1060,
    height: 834,
    minWidth: 480,
    minHeight: 590,
    title: "Remoq",
    backgroundColor: "#0c0e10",
    autoHideMenuBar: true,
  });
  require("./update.cjs").register(
    (e) => sender(e, win, "panel.html"),
    () => !active && !permit,
  );
  win.removeMenu();
  win.on("closed", () => {
    quitting = true;
    finish();
    app.quit();
  });
  win.webContents.on("did-start-navigation", () => finish());
  win.loadFile(path.join(__dirname, "panel.html"));
});
app.on("before-quit", () => {
  quitting = true;
  finish();
});
