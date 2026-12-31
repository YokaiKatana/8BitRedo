// Turns a browser gamepad reading into named buttons, sticks and triggers.
const STANDARD = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Select", "Start", "L3", "R3", "Up", "Down", "Left", "Right", "Home"];
const PLAIN = ["A", "B", "X", "Y", "LB", "RB", "Select", "Start", "Home", "L3", "R3"];         // Linux's own order
export const SIGNALS = STANDARD;

export const pickPad = (pads) => [...pads].find((p) => p?.connected && /2dc8|8bitdo/i.test(p.id)) ?? null;

const hat = (down, x, y) => { if (x < -0.5) down.add("Left"); if (x > 0.5) down.add("Right"); if (y < -0.5) down.add("Up"); if (y > 0.5) down.add("Down"); };

/** { down: Set, left: [x, y], right: [x, y], lt, rt }. y grows downwards. Null if the layout isn't one we know. */
export function readPad(pad) {
  const b = (i) => pad.buttons[i]?.pressed, a = (i) => pad.axes[i] ?? 0, down = new Set();
  if (pad.mapping === "standard") {
    STANDARD.forEach((n, i) => b(i) && down.add(n));
    return { down, left: [a(0), a(1)], right: [a(2), a(3)], lt: pad.buttons[6]?.value ?? 0, rt: pad.buttons[7]?.value ?? 0 };
  }
  if (pad.axes.length === 8 && pad.buttons.length >= 15) {        // Bluetooth, or the receiver in D-input mode
    ["A", "B", "PR", "X", "Y", "PL", "LB", "RB", , , "Select", "Start", "Home", "L3", "R3"].forEach((n, i) => b(i) && down.add(n));
    const rt = (a(4) + 1) / 2, lt = (a(5) + 1) / 2;
    hat(down, a(6), a(7));
    if (lt > 0.1) down.add("LT");
    if (rt > 0.1) down.add("RT");
    return { down, left: [a(0), a(1)], right: [a(2), a(3)], lt, rt };
  }
  if (pad.axes.length !== 8 || pad.buttons.length < 11) return null;
  PLAIN.forEach((n, i) => b(i) && down.add(n));
  const lt = (a(2) + 1) / 2, rt = (a(5) + 1) / 2;
  if (lt > 0.1) down.add("LT");
  if (rt > 0.1) down.add("RT");
  hat(down, a(6), a(7));
  return { down, left: [a(0), a(1)], right: [a(3), a(4)], lt, rt };
}
/** Which physical buttons could have sent a signal, given what each is set to do. The normal owner comes first. */
export const sources = (signal, jobs, normal) => Object.keys(jobs).filter((b) => jobs[b] === normal[signal]).sort((x, y) => (y === signal) - (x === signal));
