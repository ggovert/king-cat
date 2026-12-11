const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kingCatSession", {
  onQuit: callback => {
    ipcRenderer.once("king-cat:before-quit", async () => {
      try { await callback(); } finally { ipcRenderer.send("king-cat:quit-ready"); }
    });
  },
});
