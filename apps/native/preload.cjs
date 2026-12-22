const { contextBridge, ipcRenderer } = require("electron");
const event = (topic, fn) => {
  const listener = (_, v) => fn(v);
  ipcRenderer.on(topic, listener);
  return () => ipcRenderer.removeListener(topic, listener);
};
contextBridge.exposeInMainWorld("remoq", {
  name: ipcRenderer.sendSync("name"),
  windows: process.platform === "win32",
  dictate: () => ipcRenderer.invoke("dictate"),
  prepare: (v) => ipcRenderer.send("prepare", v),
  sharing: () => ipcRenderer.invoke("sharing"),
  input: (v) => ipcRenderer.send("input", v),
  pause: (v) => ipcRenderer.send("pause", v),
  end: () => ipcRenderer.send("end"),
  action: (fn) => event("action", fn),
  status: (fn) => event("status", fn),
  command: (v) => ipcRenderer.send("command", v),
});
