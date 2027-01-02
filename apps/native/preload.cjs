const { contextBridge, ipcRenderer } = require("electron");
const event = (topic, fn) => {
  const listener = (_, v) => fn(v);
  ipcRenderer.on(topic, listener);
  return () => ipcRenderer.removeListener(topic, listener);
};
contextBridge.exposeInMainWorld("remoq", {
  localAgentPath: () => ipcRenderer.invoke("local-agent-path"),
  checkUpdate: () => ipcRenderer.invoke("update-check"),
  installUpdate: () => ipcRenderer.invoke("update-install"),
  name: ipcRenderer.sendSync("name"),
  windows: process.platform === "win32",
  dictate: () => ipcRenderer.invoke("dictate"),
  prepare: (v) => ipcRenderer.invoke("prepare", v),
  sharing: () => ipcRenderer.invoke("sharing"),
  inject: (v) => ipcRenderer.invoke("input-confirmed",v),
  input: (v) => ipcRenderer.send("input", v),
  recovering: (v) => ipcRenderer.send("recovering", v),
  pause: (v) => ipcRenderer.send("pause", v),
  end: () => ipcRenderer.send("end"),
  closeDraft: ()=>ipcRenderer.send("close-draft"),
  guestMessage: (message)=>ipcRenderer.send("guest-message",message),
  callState: (state,available)=>ipcRenderer.send("call-state",state,available),
  action: (fn) => event("action", fn),
  status: (fn) => event("status", fn),
  command: (v) => ipcRenderer.send("command", v),
});
