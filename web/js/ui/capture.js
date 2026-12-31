// Test mode: holds on to every key press, with a green border and a title so it's obvious.
// The desktop app also pauses KDE's own shortcuts, so things like F12 and Print Screen stay here too.
import { h } from "./dom.js";
import { desktop } from "./state.js";

const TAP = 1500;                       // three taps within this long end a test
/** Returns true on the third quick tap in a row. */
export function tripleTap() {
  let times = [];
  return { tap(now = performance.now()) { times = [...times, now].slice(-3); return times.length === 3 && now - times[0] <= TAP; }, reset() { times = []; } };
}

let current = null;
const swallow = (e) => {
  if (!current) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  current.onkey?.(e);
};
addEventListener("keydown", swallow, true);
addEventListener("keyup", swallow, true);
addEventListener("contextmenu", (e) => { if (current) e.preventDefault(); }, true);
const strip = h("div", { id: "test-mode", role: "status", hidden: true });
document.body.append(strip);
const show = (paused) => {
  strip.hidden = !current;
  strip.textContent = paused ? `${current?.label} PAUSED. Click here to carry on.` : current?.label ?? "";
  document.body.classList.toggle("test-mode", !!current);
  document.body.classList.toggle("paused", !!current && paused);
  document.title = titled();
};
/** The window's title. */
export const titled = () => (current ? "8BitRedo: Test mode" : "8BitRedo");
// Never keep the computer's shortcuts paused while the person is in another window.
addEventListener("blur", () => { if (current) { show(true); current.onblur?.(); desktop?.releaseShortcuts?.().catch(() => {}); } });
addEventListener("focus", () => { if (current) { show(false); desktop?.holdShortcuts?.().catch(() => {}); current.onfocus?.(); } });
addEventListener("pagehide", () => endCapture());

/** handlers: { onkey(event), onblur(), onfocus() } */
export function startCapture(handlers, label = "TEST MODE") {
  current = { ...handlers, label };
  show(false);
  desktop?.holdShortcuts?.().catch(() => {});
}
export function endCapture() {
  if (!current) return;
  current = null;
  show(false);
  desktop?.releaseShortcuts?.().catch(() => {});
}
