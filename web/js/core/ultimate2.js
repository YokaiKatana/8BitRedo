// The Ultimate 2 Wireless controller's settings. Messages are 64-byte reports.
// Protocol facts come from Miguel Sanz's 8bitdo-ultimate2-linux (MIT); see docs/ultimate2.md.
//
// All settings live in one 1592-byte block with three profiles. Changes are made to
// a copy of the block just read, so anything we don't understand goes back untouched.
import { Blocked, DeviceError, NoAnswer, hex, unhex } from "./protocol.js";

export const BLOCK = 1592;
const REPORT = 64, CHUNK = 45, TRIES = 12;
const WRITE = 1, READ = 2, COMMIT = 6, REPORTS = 7, SET_THEME = 0x40, GET_THEME = 0x41, INFO = 0x100;
const COMMIT_KEY = 0x123;
const ON = 0x20200911;
const XINPUT = 3;
const MACROS = [500, 1148];                              // steps live elsewhere, so this part is never changed

export const THEMES = { 2: "Glow", 3: "Spin", 4: "My colours", 5: "Off" };
/** Physical buttons, in the order the controller stores them. */
export const BUTTONS = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "L3", "R3", "Select", "Start", "Star", "Home",
  "Up", "Down", "Left", "Right", "PR", "PL", "L4", "R4"];
export const BUTTON_NAMES = { A: "A", B: "B", X: "X", Y: "Y", LB: "Left bumper", RB: "Right bumper", LT: "Left trigger", RT: "Right trigger",
  L3: "Left stick click", R3: "Right stick click", Select: "Minus button", Start: "Plus button", Star: "Star button", Home: "Home button",
  Up: "D-pad up", Down: "D-pad down", Left: "D-pad left", Right: "D-pad right", PR: "Right back paddle", PL: "Left back paddle",
  L4: "Extra left button (L4)", R4: "Extra right button (R4)" };
const CODES = { 0x2000: "A", 0x1000: "B", 0x10: "X", 0x20: "Y", 0x400: "Left bumper", 0x800: "Right bumper", 0x4000: "Left trigger", 0x8000: "Right trigger",
  0x2: "Left stick click", 0x4: "Right stick click", 0x8: "Minus", 0x1: "Plus", 0x200: "D-pad up", 0x100: "D-pad down", 0x80: "D-pad left", 0x40: "D-pad right" };
const SINGLE = { 0: "Nothing", 0x20000: "Home", 0x10000: "Menu", 0x400000: "Screenshot", 0x800000: "Turbo", 0x1000000: "Auto turbo",
  0x08000010: "Left stick up", 0x08000020: "Left stick down", 0x08000040: "Left stick left", 0x08000080: "Left stick right",
  0x08000001: "Right stick up", 0x08000002: "Right stick down", 0x08000004: "Right stick left", 0x08000008: "Right stick right" };
export const CHOICES = {
  Buttons: [0x2000, 0x1000, 0x10, 0x20, 0x400, 0x800, 0x4000, 0x8000, 0x2, 0x4, 0x8, 0x1, 0x20000],
  "D-pad": [0x200, 0x100, 0x80, 0x40],
  "Stick directions": [0x08000010, 0x08000020, 0x08000040, 0x08000080, 0x08000001, 0x08000002, 0x08000004, 0x08000008],
  Nothing: [0],
};
const SETTABLE = new Set([...Object.values(CHOICES).flat(), 0x10000]);
/** What each button does on a fresh profile. */
export const NORMAL = { A: 0x2000, B: 0x1000, X: 0x10, Y: 0x20, LB: 0x400, RB: 0x800, LT: 0x4000, RT: 0x8000, L3: 0x2, R3: 0x4, Select: 0x8, Start: 0x1,
  Star: 0x10000, Home: 0x20000, Up: 0x200, Down: 0x100, Left: 0x80, Right: 0x40, PR: 0, PL: 0, L4: 0, R4: 0 };
export function functionName(code) {
  if (code in SINGLE) return SINGLE[code];
  if (code in CODES) return CODES[code];
  const parts = Object.keys(CODES).map(Number).filter((bit) => code & bit);
  if (parts.length && parts.reduce((a, b) => a | b, 0) === code) return parts.map((bit) => CODES[bit]).join(" + ");
  return `Unrecognised (0x${code.toString(16)})`;
}
export const SWITCHES = { 0x1: "Flip left stick sideways", 0x2: "Flip left stick up and down", 0x4: "Flip right stick sideways", 0x8: "Flip right stick up and down",
  0x10: "Swap the sticks", 0x80: "Swap the triggers", 0x100: "Swap left stick and D-pad" };
const KNOWN_SWITCHES = Object.keys(SWITCHES).reduce((a, b) => a | Number(b), 0);

// ---- settings block ------------------------------------------------------
export function crc16(data) {
  let c = 0xffff;
  for (const byte of data) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = c & 1 ? (c >> 1) ^ 0xa001 : c >> 1;
  }
  return c;
}
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const between = (v, max, what) => { if (!Number.isInteger(v) || v < 0 || v > max) throw new DeviceError(`${what} is out of range.`); return v; };

/** Section start for a profile, and what a fresh one holds after its flag. */
const SECTIONS = {
  rumble: { at: (s) => 116 + 12 * s, fresh: (v, o) => { v.setFloat32(o + 4, 1, true); v.setFloat32(o + 8, 1, true); } },
  sticks: { at: (s) => 152 + 8 * s, fresh: (v, o) => [17, 128, 17, 128].forEach((n, i) => v.setUint8(o + 4 + i, n)) },
  triggers: { at: (s) => 176 + 8 * s, fresh: (v, o) => [0, 255, 0, 255].forEach((n, i) => v.setUint8(o + 4 + i, n)) },
  special: { at: (s) => 200 + 8 * s, fresh: (v, o) => v.setUint32(o + 4, 0, true) },
  mapping: { at: (s) => 224 + 92 * s, fresh: (v, o) => BUTTONS.forEach((b, i) => v.setUint32(o + 4 + 4 * i, NORMAL[b], true)) },
  triggerRumble: { at: (s) => 1148 + 8 * s, fresh: (v, o) => [1, 100, 1, 100].forEach((n, i) => v.setUint8(o + 4 + i, n)) },
  glow: { at: (s) => 1208 + 12 * s, fresh: (v, o) => { v.setUint32(o + 4, 0x260032, true); v.setUint32(o + 8, 0x084e50, true); } },
  spin: { at: (s) => 1244 + 16 * s, fresh: (v, o) => { v.setUint32(o + 4, 0xcc6200, true); v.setUint32(o + 8, 0xcc0000, true); v.setUint8(o + 12, 7); } },
  mine: { at: (s) => 1292 + 100 * s, fresh: (v, o) => { for (let i = 0; i < 24; i++) v.setUint32(o + 4 + 4 * i, 0x7e3200, true); } },
};
const SIZES = { rumble: 12, sticks: 8, triggers: 8, special: 8, mapping: 92, triggerRumble: 8, glow: 12, spin: 16, mine: 100 };
const colour = (n) => `#${(n & 0xffffff).toString(16).padStart(6, "0")}`;
const uncolour = (text) => { if (!/^#[0-9a-f]{6}$/i.test(text)) throw new DeviceError("That isn't a colour."); return parseInt(text.slice(1), 16); };
const percent = (f) => (Number.isFinite(f) ? Math.round(Math.min(1, Math.max(0, f)) * 100) : 100);

/** One profile in plain values. Sections that aren't switched on show what a fresh one would hold. */
export function profile(block, s) {
  const v = view(block), on = v.getUint32(4 * s, true) === ON;
  const fresh = new Uint8Array(BLOCK), f = view(fresh);
  const get = (name) => {
    const at = SECTIONS[name].at(s);
    if (v.getUint32(at, true) === ON) return [v, at + 4];
    SECTIONS[name].fresh(f, at);
    return [f, at + 4];
  };
  const four = (name) => { const [d, o] = get(name); return [0, 1, 2, 3].map((i) => d.getUint8(o + i)); };
  const [rv, ro] = get("rumble"), [sv, so] = get("special"), [mv, mo] = get("mapping"), [gv, go] = get("glow"), [pv, po] = get("spin"), [cv, co] = get("mine");
  const raw = block.subarray(20 + 32 * s, 52 + 32 * s);
  let end = 0;
  while (end < 32 && (raw[end] || raw[end + 1])) end += 2;
  return {
    on, name: !on || raw.includes(0xff) ? "" : new TextDecoder("utf-16be").decode(raw.subarray(0, end)),
    buttons: Object.fromEntries(BUTTONS.map((b, i) => [b, mv.getUint32(mo + 4 * i, true)])),
    sticks: four("sticks"), triggers: four("triggers"),
    rumble: [percent(rv.getFloat32(ro, true)), percent(rv.getFloat32(ro + 4, true))],
    switches: sv.getUint32(so, true) === 0xffffffff ? 0 : sv.getUint32(so, true) & KNOWN_SWITCHES,
    glow: [colour(gv.getUint32(go, true)), colour(gv.getUint32(go + 4, true))],
    spin: [colour(pv.getUint32(po, true)), colour(pv.getUint32(po + 4, true))], speed: pv.getUint8(po + 8),
    mine: Array.from({ length: 24 }, (_, i) => colour(cv.getUint32(co + 4 * i, true))),
  };
}
export const activeProfile = (block) => { const n = view(block).getUint16(18, true); return n < 3 ? n : null; };
export const editable = (block) => view(block).getUint16(16, true) === XINPUT;

/** Turns a profile on, filling in only the parts that were never set up. */
export function setUp(block, s, name) {
  const out = block.slice(), v = view(out);
  for (const { at, fresh } of Object.values(SECTIONS)) if (v.getUint32(at(s), true) !== ON) { fresh(v, at(s)); v.setUint32(at(s), ON, true); }
  const macros = 500 + 216 * s;
  if (v.getUint32(macros, true) !== ON) { out.fill(0, macros + 4, macros + 216); v.setUint32(macros, ON, true); for (let r = 0; r < 4; r++) v.setUint8(macros + 8 + 52 * r + 32, XINPUT); }
  if (v.getUint32(1172 + 12 * s, true) !== ON) v.setUint32(1172 + 12 * s, 0x20190000, true);      // motion stays off
  v.setUint32(4 * s, ON, true);
  return edit(out, s, "name", name);
}

/** Copies one profile's settings over another. Macro recordings stay where they are, so a button that plays one goes back to normal. */
export function copyProfile(block, from, to) {
  if (![from, to].every((s) => [0, 1, 2].includes(s)) || from === to) throw new DeviceError("Choose a different profile to copy to.");
  const source = profile(block, from);
  if (!source.on) throw new DeviceError("That profile isn't set up yet.");
  const out = profile(block, to).on ? block.slice() : setUp(block, to, `Profile ${to + 1}`), v = view(out);
  const move = (at, size) => out.copyWithin(at(to), at(from), at(from) + size);
  for (const [name, { at }] of Object.entries(SECTIONS)) move(at, SIZES[name]);
  move((s) => 20 + 32 * s, 32);                          // name
  move((s) => 1172 + 12 * s, 12);                        // motion
  if (v.getUint32(SECTIONS.mapping.at(to), true) === ON) BUTTONS.forEach((b, i) => { const o = SECTIONS.mapping.at(to) + 4 + 4 * i; if (!SETTABLE.has(v.getUint32(o, true))) v.setUint32(o, NORMAL[b], true); });
  return out;
}

/** Returns a copy with one thing changed. */
export function edit(block, s, what, value, index = 0) {
  if (![0, 1, 2].includes(s)) throw new DeviceError("There are only three profiles.");
  const out = block.slice(), v = view(out);
  const open = (name) => {
    const at = SECTIONS[name].at(s);
    if (v.getUint32(at, true) !== ON) { SECTIONS[name].fresh(v, at); v.setUint32(at, ON, true); }
    return at + 4;
  };
  if (what === "name") {
    const name = String(value).normalize("NFC").trim();
    if (!name) throw new DeviceError("Give the profile a name first.");
    if (name.length > 16) throw new DeviceError("That name is too long. The limit is 16 characters.");
    if (/\p{C}/u.test(name)) throw new DeviceError("That name has characters the controller can't store.");
    out.fill(0, 20 + 32 * s, 52 + 32 * s);
    for (let i = 0; i < name.length; i++) v.setUint16(20 + 32 * s + 2 * i, name.charCodeAt(i), false);
  } else if (what === "button") {
    if (!BUTTONS.includes(index) || !SETTABLE.has(value)) throw new DeviceError("That isn't something this app can set.");
    v.setUint32(open("mapping") + 4 * BUTTONS.indexOf(index), value, true);
  } else if (what === "sticks" || what === "triggers") {
    const o = open(what) + index, max = what === "sticks" ? 128 : 255;
    between(value, max, what === "sticks" ? "That stick setting" : "That trigger setting");
    v.setUint8(o, value);
    const pair = index & ~1, base = o - index + pair;
    if (v.getUint8(base) >= v.getUint8(base + 1)) throw new DeviceError("The start has to be lower than the end.");
  } else if (what === "rumble") v.setFloat32(open("rumble") + 4 * index, between(value, 100, "Vibration") / 100, true);
  else if (what === "switch") {
    if (!(index in SWITCHES)) throw new DeviceError("That isn't something this app can set.");
    const o = open("special"), now = v.getUint32(o, true);
    v.setUint32(o, (value ? now | index : now & ~index) >>> 0, true);
  } else if (what === "glow" || what === "spin") v.setUint32(open(what) + 4 * index, uncolour(value), true);
  else if (what === "mine") v.setUint32(open("mine") + 4 * between(index, 23, "That light"), uncolour(value), true);
  else if (what === "speed") { if (value < 1) throw new DeviceError("Speed starts at 1."); v.setUint8(open("spin") + 8, between(value, 15, "Speed")); }
  else throw new DeviceError("That isn't something this app can set.");
  return out;
}

/** Plain list of differences, for the review before saving. */
export function differences(before, after) {
  const out = [];
  const pct = (n, max) => `${Math.round((n / max) * 100)}%`;
  for (let s = 0; s < 3; s++) {
    const a = profile(before, s), b = profile(after, s), where = `Profile ${s + 1}`;
    if (!b.on) { if (a.on) out.push(`${where}: turned off`); continue; }
    if (!a.on) out.push(`${where}: set up as "${b.name}"`);
    else if (a.name !== b.name) out.push(`${where}: renamed to "${b.name}"`);
    for (const k of BUTTONS) if (a.buttons[k] !== b.buttons[k]) out.push(`${where}: ${BUTTON_NAMES[k]} is now ${functionName(b.buttons[k])}`);
    [["sticks", 128, ["Left stick starts at", "Left stick is full at", "Right stick starts at", "Right stick is full at"]],
      ["triggers", 255, ["Left trigger starts at", "Left trigger is full at", "Right trigger starts at", "Right trigger is full at"]]]
      .forEach(([k, max, names]) => names.forEach((n, i) => { if (a[k][i] !== b[k][i]) out.push(`${where}: ${n} ${pct(b[k][i], max)}`); }));
    ["Left", "Right"].forEach((n, i) => { if (a.rumble[i] !== b.rumble[i]) out.push(`${where}: ${n} vibration ${b.rumble[i]}%`); });
    for (const [bit, n] of Object.entries(SWITCHES)) if ((a.switches ^ b.switches) & bit) out.push(`${where}: ${n} ${b.switches & bit ? "on" : "off"}`);
    if (a.glow.join() !== b.glow.join()) out.push(`${where}: Glow colours`);
    if (a.spin.join() !== b.spin.join() || a.speed !== b.speed) out.push(`${where}: Spin colours or speed`);
    if (a.mine.join() !== b.mine.join()) out.push(`${where}: My colours`);
  }
  return out;
}

// The profile button can change bytes 18-19 at any time, and 12-15 is a checksum, so neither counts.
const VOLATILE = (i) => (i >= 12 && i < 16) || i === 18 || i === 19;
export const sameSettings = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i] || VOLATILE(i));
/** The block to write: wanted settings, with the controller's own live bytes and macros kept. */
function prepare(wanted, now) {
  const out = wanted.slice();
  out.set(now.subarray(12, 20), 12);
  view(out).setUint32(12, crc16(out), true);
  return out;
}

// ---- conversation --------------------------------------------------------
const request = (cmd, { sub = 0, data = new Uint8Array(), total = 0, offset = 0, length = data.length, crc = true } = {}) => {
  const out = new Uint8Array(REPORT), v = view(out), body = new Uint8Array(length);
  body.set(data);
  out.set([0x81, 0x04]);
  [cmd, sub, length, crc ? crc16(body) : 0].forEach((n, i) => v.setUint16(2 + 2 * i, n, true));
  v.setUint32(10, total, true);
  v.setUint32(14, offset, true);
  out.set(body, 18);
  return out;
};

/** transport: { write(report), read(ms) -> report or null, drain(), instant? } */
export class Ultimate2 {
  #io; #plan = null; #wait; #pause;
  constructor(transport, { timeout = 500 } = {}) {
    this.#io = transport;
    this.#wait = timeout;
    this.#pause = transport.instant ? 0 : 100;
  }

  /** Reading is always allowed. Writing only while a plan is set, and only that plan's exact bytes. */
  #allowed(report) {
    const v = view(report), cmd = v.getUint16(2, true), sub = v.getUint16(4, true), length = v.getUint16(6, true), offset = v.getUint32(14, true);
    if (report[0] !== 0x81 || report[1] !== 0x04) return false;
    if (cmd === INFO || cmd === GET_THEME) return true;
    if (cmd === READ) return sub === 0 && offset + length <= BLOCK;
    if (!this.#plan) return false;
    if (cmd === SET_THEME) return sub === this.#plan.theme;
    if (!this.#plan.block) return false;
    if (cmd === REPORTS) return sub <= 1;
    if (this.#plan.only && !(cmd === WRITE && offset >= this.#plan.only[0] && offset + length <= this.#plan.only[1])) return false;
    if (cmd === COMMIT) return sub === COMMIT_KEY;
    return cmd === WRITE && sub === 0 && length <= CHUNK && offset + length <= BLOCK
      && report.subarray(18, 18 + length).every((b, i) => b === this.#plan.block[offset + i]);
  }

  async #ask(cmd, options, { wait = this.#wait, match = false } = {}) {
    const report = request(cmd, options);
    if (!this.#allowed(report)) throw new Blocked(`Blocked controller message ${cmd}`);
    await this.#io.write(report);
    const end = performance.now() + wait;
    for (;;) {
      const r = await this.#io.read(Math.max(0, end - performance.now()));
      if (!r) return null;
      if (r.length < 18 || r[0] !== 2 || r[1] !== 4) continue;
      const v = view(r);
      if (v.getUint16(2, true) !== 4 || v.getUint16(4, true) !== cmd) continue;
      if (match && v.getUint32(14, true) !== options.offset) continue;       // late answer to an earlier try
      return { length: v.getUint16(6, true), data: r.slice(18), raw: r };
    }
  }

  async read() {
    this.#io.drain();
    let info = null;
    for (let i = 0; i < 3 && !info; i++) info = await this.#ask(INFO, { crc: false });
    if (!info) throw new NoAnswer("The controller didn't answer.");
    const firmware = view(info.raw).getUint16(18, true) / 100;
    const block = await this.#readBlock(), theme = await this.#theme();
    return { firmware, block, theme };
  }

  async #theme() {
    const r = await this.#ask(GET_THEME, {});
    return r?.length ? r.data[0] : null;
  }

  async #readBlock() {
    const out = new Uint8Array(BLOCK);
    for (let at = 0, misses = 0; at < BLOCK;) {
      const want = Math.min(CHUNK, BLOCK - at);
      const r = await this.#ask(READ, { total: BLOCK, offset: at, length: want }, { match: true });
      if (!r || !r.length || r.length > want) {
        if (++misses >= TRIES) throw new NoAnswer("The controller stopped answering partway through.");
        continue;
      }
      misses = 0;
      out.set(r.data.subarray(0, r.length), at);
      at += r.length;
    }
    return out;
  }

  /**
   * Shows lighting straight away without storing it for good: only the chosen style's colours are sent, and never
   * the "keep this" message. Switching the controller off should bring the stored colours back.
   */
  async showLights(slot, { block, theme }) {
    if (![0, 1, 2].includes(slot) || !(theme in THEMES)) throw new DeviceError("That lighting style doesn't exist.");
    const only = lightsArea(slot, theme);
    if (only) {
      this.#plan = { block, only, theme: null };
      try {
        await this.#ask(REPORTS, { sub: 0, crc: false });
        try {
          for (let at = only[0], misses = 0; at < only[1];) {
            const r = await this.#ask(WRITE, { data: block.subarray(at, Math.min(at + CHUNK, only[1])), total: BLOCK, offset: at }, { match: true });
            if (!r || !r.length || r.length > CHUNK) { if (++misses >= TRIES) throw new NoAnswer("The controller stopped answering."); continue; }
            misses = 0;
            at += r.length;
          }
        } finally { await this.#ask(REPORTS, { sub: 1, crc: false }); }
      } finally { this.#plan = null; }
    }
    this.#plan = { theme };
    try { if (!await this.#ask(SET_THEME, { sub: theme })) throw new NoAnswer("The controller didn't confirm the lighting style."); } finally { this.#plan = null; }
  }

  /**
   * Saves new settings. expected is what the person was looking at.
   * beforeWrite(state) must finish (a saved backup) or nothing is written.
   */
  async save({ block, theme }, expected, beforeWrite) {
    if (block.length !== BLOCK) throw new DeviceError("Those settings are the wrong size.");
    if (theme !== null && !(theme in THEMES)) throw new DeviceError("That lighting style doesn't exist.");
    const now = await this.read();
    if (!editable(now.block)) throw new DeviceError("The controller has to be in Xbox (X-input) mode to change its settings.");
    if (!sameSettings(now.block, expected.block)) throw new DeviceError("The controller's settings changed since you looked. Read it again first.");
    if (!block.subarray(...MACROS).every((b, i) => b === now.block[MACROS[0] + i]) && !onlyFreshMacros(now.block, block)) {
      throw new DeviceError("This would change macros, which 8BitRedo can't do safely yet.");
    }
    await beforeWrite(now);
    if (!sameSettings(block, now.block)) {
      const next = prepare(block, now.block);
      this.#plan = { block: next, theme: null };
      try {
        await this.#ask(REPORTS, { sub: 0, crc: false });
        try {
          for (let at = 0, misses = 0; at < BLOCK;) {
            const r = await this.#ask(WRITE, { data: next.subarray(at, at + CHUNK), total: BLOCK, offset: at }, { match: true });
            if (!r || !r.length || r.length > CHUNK) {
              if (++misses >= TRIES) throw new NoAnswer("The controller stopped answering partway through. Nothing was saved to it, so unplug it and plug it back in.");
              continue;
            }
            misses = 0;
            at += r.length;
          }
          if (this.#pause) await new Promise((done) => setTimeout(done, this.#pause));
          if (!await this.#ask(COMMIT, { sub: COMMIT_KEY, crc: false }, { wait: Math.max(this.#wait, this.#pause * 40) })) throw new NoAnswer("The controller didn't confirm that it saved.");
        } finally {
          await this.#ask(REPORTS, { sub: 1, crc: false });      // always hand the controls back
        }
      } finally { this.#plan = null; }
      if (!sameSettings(await this.#readBlock(), next)) throw new DeviceError("The read-back didn't match what I asked for. Read it again, then restore a backup if anything looks wrong.");
    }
    if (theme !== null && theme !== now.theme) {
      this.#plan = { theme };
      try {
        if (!await this.#ask(SET_THEME, { sub: theme })) throw new NoAnswer("The controller didn't confirm the lighting style.");
      } finally { this.#plan = null; }
    }
    const after = await this.read();
    if (theme !== null && after.theme !== theme) throw new DeviceError("The buttons saved, but the lighting style didn't change.");
    return after;
  }
}
/** Where a style's colours are kept, or null for Off. */
const lightsArea = (s, theme) => ({ 2: [1208 + 12 * s, 1220 + 12 * s], 3: [1244 + 16 * s, 1260 + 16 * s], 4: [1292 + 100 * s, 1392 + 100 * s] })[theme] ?? null;
export function sameLights(a, b, slot) {
  const area = lightsArea(slot, a.theme);
  return a.theme === b.theme && (!area || a.block.subarray(...area).every((x, i) => x === b.block[area[0] + i]));
}
/** True if the only macro changes are blank sections for profiles that never had any. */
function onlyFreshMacros(now, next) {
  return [0, 1, 2].every((s) => {
    const at = 500 + 216 * s, had = view(now).getUint32(at, true) === ON;
    if (next.subarray(at, at + 216).every((b, i) => b === now[at + i])) return true;
    return !had && next[at + 4] === 0;
  });
}

// ---- backups -------------------------------------------------------------
export const FORMAT = "8bitredo-controller-backup";
const checksum = async ({ sha256: _, ...b }) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256",
  new TextEncoder().encode(JSON.stringify([b.format, b.version, b.created, b.device, b.firmware, b.theme, b.block]))))).replaceAll(" ", "");
export async function buildBackup(state, device, version, when = new Date()) {
  const body = { format: FORMAT, version: 1, app_version: version, created: when.toISOString(), source: "live", device: device.usb_id,
    firmware: state.firmware, theme: state.theme, block: hex(state.block), not_covered: ["Macro steps", "Firmware", "Wireless pairing"] };
  body.sha256 = await checksum(body);
  return body;
}
export async function verifyBackup(body) {
  if (body?.format !== FORMAT || body.version !== 1) throw new DeviceError("This isn't an 8BitRedo controller backup.");
  if (typeof body.block !== "string" || body.sha256 !== await checksum(body)) throw new DeviceError("This backup has been changed or damaged.");
  const block = unhex(body.block);
  if (block.length !== BLOCK) throw new DeviceError("This backup is the wrong size.");
  return { block, theme: body.theme in THEMES ? body.theme : null, firmware: body.firmware };
}
/** A backup's settings laid over the controller's current macros, which backups don't hold the steps for. */
export function restoreOver(current, saved) {
  const out = saved.slice();
  out.set(current.subarray(...MACROS), MACROS[0]);
  out.set(current.subarray(12, 20), 12);
  return out;
}
