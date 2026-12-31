// Shared state. Kept apart so the pages and the logic can both use it.
import * as ex from "../core/extras.js";
import * as store from "../core/store.js";

export const VERSION = "1.0.0-beta.14";
export const KEYBOARD = "retro-keyboard";
export const isLinux = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);

/** Extra abilities when running as the desktop app; null in a browser. */
export const desktop = globalThis.desktop ?? null;

export const app = {
  system: { ready: true, keyboard: "", update: null, updateText: "", firmware: null, firmwareText: "" },
  launch: { works: false, slots: {} },
  device: null, others: [], state: null, source: null, identity: {}, busy: "", notice: null, selected: null,
  extras: ex.load(store.get("extras", { X: { kind: "dual" } })), edition: store.get("edition", ""),
  finder: { phase: "idle", text: "Ready when you are.", queue: [], found: [] }, install: null, writing: false,
};
