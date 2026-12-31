// Desktop wrapper: shows the same pages as the web version, with no internet needed.
"use strict";
const { BrowserWindow, Menu, app, dialog, ipcMain, net, protocol, session, shell } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const linux = require("./linux.js");
const shortcuts = require("./shortcuts.js");
const borrow = require("./borrow.js");
const firmware = require("./firmware.js");
const launch = require("./launch.js");
const { newer } = require("./version.js");
const info = require("./package.json");

const VENDOR = 0x2dc8;
const HOME = "app://8bitredo/index.html";
const WEB = [path.join(__dirname, "web"), path.join(__dirname, "../web")].find((p) => fs.existsSync(path.join(p, "index.html")));
let win = null, arcade = null;

if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.setPath("userData", path.join(app.getPath("appData"), "8BitRedo"));
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const ours = (url) => typeof url === "string" && url.startsWith("app://8bitredo/");
const openOutside = (url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); };

/** Serves only files inside web/. */
async function serve(request) {
  const url = new URL(request.url);
  const file = path.normalize(path.join(WEB, decodeURIComponent(url.pathname)));
  if (url.host !== "8bitredo" || !file.startsWith(WEB + path.sep)) return new Response("Not found", { status: 404 });
  try { return await net.fetch(pathToFileURL(file).toString()); } catch { return new Response("Not found", { status: 404 }); }
}

function allowDevices(ses) {
  ses.setPermissionCheckHandler((_, permission, origin) => ours(`${origin.replace(/\/$/, "")}/`) && ["hid", "clipboard-sanitized-write"].includes(permission));
  ses.setPermissionRequestHandler((contents, permission, done) => done(ours(contents.getURL()) && ["clipboard-sanitized-write"].includes(permission)));
  // 8BitDo devices only, and only for our own pages.
  ses.setDevicePermissionHandler(({ deviceType, origin, device }) => deviceType === "hid" && ours(`${origin.replace(/\/$/, "")}/`) && device.vendorId === VENDOR);
  ses.on("select-hid-device", (event, details, done) => {
    event.preventDefault();
    const found = details.deviceList.filter((d) => d.vendorId === VENDOR);
    done((found.find((d) => d.productId !== 0x5200) ?? found[0])?.deviceId ?? "");
  });
}

function open() {
  win = new BrowserWindow({
    width: 1240, height: 860, minWidth: 700, minHeight: 560, backgroundColor: "#131019", title: "8BitRedo",
    icon: path.join(WEB, "icons/icon-512.png"), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (event, url) => { if (!ours(url)) { event.preventDefault(); openOutside(url); } });
  // The page asks us to wait if it's in the middle of changing the keyboard.
  win.webContents.on("will-prevent-unload", (event) => {
    const choice = dialog.showMessageBoxSync(win, { type: "warning", buttons: ["Go back and finish", "Close anyway"], defaultId: 0, cancelId: 0,
      message: "8BitRedo hasn't finished with your device", detail: "If you're finding buttons, press Stop and put settings back first. Otherwise some buttons may type numbers until you restore a backup." });
    if (choice === 1) event.preventDefault();
  });
  win.on("closed", () => { win = null; arcade?.close(); linux.release(); shortcuts.release(); borrow.release(); });
  win.webContents.on("render-process-gone", () => { shortcuts.release(); borrow.release(); });
  win.on("blur", () => { shortcuts.release(); borrow.release(); });
  win.loadURL(HOME);
}

/** The secret one. */
function openArcade() {
  if (arcade) { if (arcade.isMinimized()) arcade.restore(); arcade.focus(); return true; }
  arcade = new BrowserWindow({ width: 960, height: 780, minWidth: 480, minHeight: 420, useContentSize: true, backgroundColor: "#131019", title: "8BitRedo Arcade", icon: path.join(WEB, "icons/icon-512.png"), autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: "no-user-gesture-required" } });
  arcade.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  arcade.webContents.on("will-navigate", (event) => event.preventDefault());
  arcade.on("closed", () => { arcade = null; });
  arcade.loadURL("app://8bitredo/arcade.html");
  return true;
}

const handle = (name, work) => ipcMain.handle(name, async (event, ...details) => {
  if (!ours(event.senderFrame?.url)) throw new Error("Not allowed");
  try { return { ok: true, value: await work(...details) }; } catch (error) { return { ok: false, error: error.message }; }
});
handle("permission", () => ({ needed: process.platform === "linux", ready: linux.ready() }));
handle("allow", () => linux.allow());
handle("keyboard-version", () => linux.keyboardVersion());
handle("borrow-pad", () => borrow.hold((state) => { if (win && !win.webContents.isDestroyed()) win.webContents.send("pad", state); }));
handle("return-pad", () => borrow.release());
handle("rumble-left", () => borrow.rumble("left"));
handle("rumble-right", () => borrow.rumble("right"));
handle("arcade", () => openArcade());
handle("launch-state", () => launch.state());
handle("launch-apps", () => launch.apps());
handle("launch-set", (key, target) => launch.set(key, target));
handle("launch-remove", (key) => launch.remove(key));
handle("launch-folder", async () => {
  const { canceled, filePaths: [value] } = await dialog.showOpenDialog(win, { title: "Choose a folder", properties: ["openDirectory"] });
  return canceled || !value ? null : { value, name: path.basename(value) || value };
});
handle("save-pdf", async () => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, { title: "Save the cheat sheet", defaultPath: path.join(app.getPath("documents"), "8BitRedo cheat sheet.pdf"), filters: [{ name: "PDF", extensions: ["pdf"] }] });
  if (canceled || !filePath) return "";
  await fs.promises.writeFile(filePath, await win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true }));
  return path.basename(filePath);
});
handle("hold-shortcuts", () => shortcuts.hold());
handle("release-shortcuts", () => shortcuts.release());
handle("hold-controller", () => linux.hold());
handle("release-controller", () => linux.release());
handle("firmware", () => firmware.latest((url, options) => net.fetch(url, options)));
handle("old-settings", () => {
  // Carries plug-in button setup over from the earlier Linux app.
  try {
    const old = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".config/8bitredo/settings.json"), "utf8"));
    return { extras: old.extras ?? null, edition: typeof old.edition === "string" ? old.edition : "" };
  } catch { return null; }
});
handle("update", async () => {
  if (!/^[\w.-]+\/[\w.-]+$/.test(info.updates)) return { ready: false };
  let reply;
  try { reply = await net.fetch(`https://api.github.com/repos/${info.updates}/releases?per_page=10`, { signal: AbortSignal.timeout(10000) }); } catch { throw new Error("I couldn't reach GitHub. Check your internet connection."); }
  if (!reply.ok) throw new Error(`GitHub didn't answer properly (code ${reply.status}).`);
  const out = (await reply.json()).filter((r) => !r.draft && (!r.prerelease || info.version.includes("-"))).map((r) => String(r.tag_name).replace(/^v/, ""));
  const latest = out.reduce((best, v) => (newer(v, best) ? v : best), info.version);
  return { ready: true, published: out.length > 0, current: info.version, latest, isNew: newer(latest, info.version), page: `https://github.com/${info.updates}/releases` };
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(process.platform === "darwin" ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }, { role: "windowMenu" }]) : null);
  protocol.handle("app", serve);
  allowDevices(session.defaultSession);
  open();
  launch.refresh().catch(() => {});
  app.on("activate", () => { if (!win) open(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
