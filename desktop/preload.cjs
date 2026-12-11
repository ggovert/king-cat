const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kingCatDesktop", {
  openDashboard: () => ipcRenderer.send("king-cat:dashboard"),
});
