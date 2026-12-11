const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kingCatDesktop", {
  openDashboard: () => ipcRenderer.send("king-cat:dashboard"),
  setInteractive: enabled => ipcRenderer.send("king-cat:interactive", enabled),
  setShape: areas => ipcRenderer.send("king-cat:shape", areas),
  hoverPassThrough: process.platform !== "linux",
});
