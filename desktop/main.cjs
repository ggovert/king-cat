const path = require("node:path");
const { app, BrowserWindow, ipcMain, Menu, screen, shell } = require("electron");

const site = new URL(process.env.KING_CAT_URL || "https://ggovert.github.io/king-cat/");
if (site.href !== "https://ggovert.github.io/king-cat/" && !["localhost", "127.0.0.1"].includes(site.hostname)) {
  throw new Error("KING_CAT_URL must be the King Cat site or localhost");
}

const dashboardURL = new URL("./", site).href;
const kingURL = new URL("companion.html?layer=king", site).href;
const straysURL = new URL("companion.html?layer=strays", site).href;
const externalURLs = new Set([
  "https://github.com/ggovert/king-cat/archive/refs/heads/main.zip",
  "https://github.com/ggovert/king-cat/archive/refs/heads/devin/king-cat-app.zip",
  "https://github.com/ggovert/king-cat/releases/latest",
  "https://github.com/ggovert/king-cat/releases/latest/download/KingCat-Setup.exe",
  "https://github.com/ggovert/king-cat/releases/latest/download/KingCat.dmg",
  "https://github.com/ggovert/king-cat/releases/latest/download/KingCat.AppImage",
]);
let dashboard, king, strays;
let quitTimer;
const hoverPassThrough = process.platform === "win32" || process.platform === "darwin";

function fromKing(event) {
  return king && !king.isDestroyed() && event.sender === king.webContents && event.senderFrame?.url === kingURL;
}

function lockWindow(win, url) {
  const openDownload = target => {
    if (url === dashboardURL && externalURLs.has(target)) void shell.openExternal(target).catch(() => {});
  };
  win.webContents.setWindowOpenHandler(details => {
    openDownload(details.url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, target) => {
    if (target === url) return;
    event.preventDefault();
    openDownload(target);
  });
  win.webContents.on("will-redirect", (event, target) => {
    if (target !== url) event.preventDefault();
  });
}

function openDashboard() {
  if (!dashboard || dashboard.isDestroyed()) {
    dashboard = new BrowserWindow({
      width: 1080, height: 850, title: "King Cat",
      webPreferences: { backgroundThrottling: false, preload: path.join(__dirname, "dashboard-preload.cjs") },
    });
    dashboard.removeMenu();
    lockWindow(dashboard, dashboardURL);
    dashboard.loadURL(dashboardURL);
    dashboard.on("close", event => {
      if (!app.quitting) {
        event.preventDefault();
        dashboard.hide();
      }
    });
  }
  if (dashboard.isMinimized()) dashboard.restore();
  dashboard.show();
  dashboard.focus();
}

function overlay(bounds, extra = {}) {
  const window = new BrowserWindow({
    ...bounds, frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true,
    resizable: false, fullscreenable: false, hasShadow: false, show: false,
    ...extra,
  });
  window.removeMenu();
  // "screen-saver" is the highest level, so the King stays above full-screen apps, the dock and menu bar.
  window.setAlwaysOnTop(true, "screen-saver");
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  return window;
}

function launch() {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  strays = overlay(display.bounds, { focusable: false });
  strays.setIgnoreMouseEvents(true);
  lockWindow(strays, straysURL);
  strays.once("ready-to-show", () => { strays.showInactive(); if (king?.isVisible()) king.moveTop(); });
  strays.loadURL(straysURL);

  const { x, y, width, height } = display.workArea;
  king = overlay({ x: x + width - 246, y: y + height - 251, width: 230, height: 235 }, {
    webPreferences: { preload: path.join(__dirname, "preload.cjs") },
  });
  lockWindow(king, kingURL);
  king.once("ready-to-show", () => {
    if (hoverPassThrough) king.setIgnoreMouseEvents(true, { forward: true });
    king.showInactive();
    king.moveTop();
  });
  king.on("moved", () => strays.setBounds(screen.getDisplayMatching(king.getBounds()).bounds));
  king.on("closed", () => { if (!app.quitting) app.quit(); });
  king.webContents.on("context-menu", () => Menu.buildFromTemplate([
    { label: "Open King Cat", click: openDashboard },
    { label: "Quit King Cat", click: () => app.quit() },
  ]).popup({ window: king }));
  king.loadURL(kingURL);
  openDashboard();
}

function completeQuit() {
  clearTimeout(quitTimer);
  app.quitting = true;
  app.quit();
}

app.on("before-quit", event => {
  if (app.quitting || !dashboard || dashboard.isDestroyed()) return;
  event.preventDefault();
  if (quitTimer) return;
  quitTimer = setTimeout(completeQuit, 2_500);
  dashboard.webContents.send("king-cat:before-quit");
});
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => { if (app.isReady()) openDashboard(); });
  app.on("activate", () => { if (king && !king.isDestroyed()) openDashboard(); });
  ipcMain.on("king-cat:quit-ready", event => {
    if (quitTimer && event.sender === dashboard?.webContents && event.senderFrame?.url === dashboardURL) completeQuit();
  });
  ipcMain.on("king-cat:dashboard", event => {
    if (fromKing(event)) openDashboard();
  });
  ipcMain.on("king-cat:interactive", (event, interactive) => {
    if (fromKing(event) && hoverPassThrough && typeof interactive === "boolean") {
      king.setIgnoreMouseEvents(!interactive, { forward: true });
    }
  });
  ipcMain.on("king-cat:shape", (event, areas) => {
    if (!fromKing(event) || process.platform !== "linux" || !Array.isArray(areas) || areas.length > 4) return;
    const { width, height } = king.getContentBounds();
    if (areas.every(area => area && [area.x, area.y, area.width, area.height].every(n => Number.isInteger(n) && n >= 0)
      && area.x + area.width <= width && area.y + area.height <= height)) king.setShape(areas);
  });
  app.whenReady().then(launch);
}
