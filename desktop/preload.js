// The only things the pages can ask the desktop app to do.
"use strict";
const { contextBridge, ipcRenderer } = require("electron");
const ask = (name) => async (...details) => {
  const reply = await ipcRenderer.invoke(name, ...details);
  if (!reply.ok) throw new Error(reply.error);
  return reply.value;
};
contextBridge.exposeInMainWorld("desktop", Object.freeze({
  permission: ask("permission"), allow: ask("allow"), update: ask("update"), firmware: ask("firmware"),
  keyboardVersion: ask("keyboard-version"), oldSettings: ask("old-settings"),
  holdController: ask("hold-controller"), releaseController: ask("release-controller"),
  borrowPad: ask("borrow-pad"), returnPad: ask("return-pad"), rumbleLeft: ask("rumble-left"), rumbleRight: ask("rumble-right"),
  onPad: (tell) => { ipcRenderer.removeAllListeners("pad"); ipcRenderer.on("pad", (_, state) => tell(state)); },
  arcade: ask("arcade"), savePdf: ask("save-pdf"),
  launchState: ask("launch-state"), launchApps: ask("launch-apps"), launchFolder: ask("launch-folder"), launchSet: ask("launch-set"), launchRemove: ask("launch-remove"),
  holdShortcuts: ask("hold-shortcuts"), releaseShortcuts: ask("release-shortcuts"),
}));
