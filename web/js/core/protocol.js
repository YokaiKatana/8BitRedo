// The wired Retro Mechanical Keyboard's settings language (2dc8:5200).
// Reads and writes 33-byte reports: report ID, then 32 bytes. See docs/protocol.md.
// Nothing here knows about the page or WebHID, so it can be tested with recordings.
import { Blocked, DeviceError, NoAnswer, hex } from "./errors.js";
import * as mac from "./macros.js";
import { KEYBOARD_ACTIONS, MEDIA_ACTIONS, MODIFIERS, MOUSE_ACTIONS, POSITIONS } from "../data/keys.js";

export const SIZE = 33;
const OUT = 0x52, IN = 0x54;
const GET_NAME = 0x80, GET_MAPPED = 0x81, GET_ACTION = 0x83, GET_MACROS = 0x82, GET_MACRO_NAME = 0x84, GET_MACRO = 0x86, STATUS = 0xe4;
const HELLO = [OUT, 0x76, 0xff];
const FINISH = [OUT, 0x76, 0xa5];
const MAP = [OUT, 0xfa, 0x03, 0x0c, 0x00, 0xaa, 0x09, 0x71];
const SET = 0x08, CLEARED = 0x07;

export { Blocked, DeviceError, NoAnswer, hex };

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
export const pad = (bytes) => { const out = new Uint8Array(SIZE); out.set(bytes); return out; };
export const unhex = (text) => Uint8Array.from(text.trim().split(/\s+/), (b) => {
  if (!/^[0-9a-f]{2}$/i.test(b)) throw new DeviceError("A recording contains something that isn't data.");
  return parseInt(b, 16);
});
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Only these message shapes are allowed when reading, padding included.
 * Neighbouring commands are destructive (52 70 deletes the profile).
 */
export function isReadCommand(r) {
  if (r.length !== SIZE || r[0] !== OUT) return false;
  const quiet = (from) => r.subarray(from).every((b) => b === 0);
  if (r[1] === 0x76) return r[2] === 0xff && quiet(3);
  if (r[1] === GET_NAME || r[1] === GET_MAPPED || r[1] === GET_MACROS) return quiet(2);
  return [GET_ACTION, GET_MACRO_NAME, GET_MACRO].includes(r[1]) && r[2] !== 0 && quiet(3);
}

// ---- actions -------------------------------------------------------------
export const PAGES = { 0x07: "Keyboard key", 0x0c: "Media or app key", 0x01: "Mouse button" };
export const NOTHING = [0x07, 0x00, 0x00];

export function encodeAction(page, code) {
  if (page === 0x07) return code in MODIFIERS ? [page, code, 0] : [page, 0, code];
  if (page === 0x0c) return [page, code & 0xff, code >> 8];
  if (page === 0x01) return [page, code, 0];
  throw new Error("Unknown action type");
}

export function decodeAction(data) {
  const [page, first, second] = data;
  const extra = data.slice(3).some((b) => b !== 0);
  let name = null;
  if (page === 0x07 && !extra) {
    if (!first && !second) name = "Does nothing";
    else if (!first) name = KEYBOARD_ACTIONS[second] ?? MODIFIERS[second];
    else if (first in MODIFIERS && !second) name = MODIFIERS[first];
    else if (first in MODIFIERS && second in KEYBOARD_ACTIONS) name = mac.comboName([first], second);
  } else if (page === 0x0c && !extra) name = MEDIA_ACTIONS[first | (second << 8)];
  else if (page === 0x01 && !second && !extra) name = MOUSE_ACTIONS[first];
  let end = data.length;
  while (end > 3 && !data[end - 1]) end--;
  const raw = hex(Array.from(data).slice(0, end));
  return { page, raw, name: name ?? `Unrecognised action (${raw})`, recognised: name != null };
}

const numbers = (table) => Object.keys(table).map(Number);
/** What the picker offers: only actions other owners have reported working. */
export const CHOICES = {
  "Music and sound": [0xcd, 0xb5, 0xb6, 0xe9, 0xea, 0xe2].map((c) => encodeAction(0x0c, c)),
  "Keyboard keys": [...numbers(KEYBOARD_ACTIONS), ...numbers(MODIFIERS)].map((c) => encodeAction(0x07, c)),
  "Mouse buttons": numbers(MOUSE_ACTIONS).map((c) => encodeAction(0x01, c)),
  Apps: [0x192, 0x18a].map((c) => encodeAction(0x0c, c)),
  Nothing: [NOTHING],
};
const ALLOWED = new Set(Object.values(CHOICES).flat().map(hex));
/** One modifier and one key fit in a button's own setting. More than one modifier needs a macro. */
export const chord = (mod, key) => [0x07, mod, key];
const isChord = (a) => a.length === 3 && a[0] === 0x07 && a[1] in MODIFIERS && a[2] in KEYBOARD_ACTIONS;

/** What a key sends when left alone. null for B, A and plug-in buttons. */
export function defaultAction(position) {
  if (position < 0x53) return encodeAction(0x07, position);
  if (position >= 0x64 && position <= 0x6a) return encodeAction(0x07, 0xe0 + position - 0x64);
  return null;
}
export const positionName = (p) => POSITIONS[p] ?? `Unknown position 0x${p.toString(16).toUpperCase()}`;
export const mappingLabel = (m) => m.action?.name ?? `${PAGES[m.page] ?? "Unknown type"}, exact action not read`;

// ---- changes -------------------------------------------------------------
/** One change. action is three bytes, or null for the key's normal job. */
export function change(position, action) {
  if (!(position in POSITIONS)) throw new DeviceError("That key isn't one this app knows.");
  if (action === null) {
    if (!defaultAction(position)) throw new DeviceError("This button has no normal job to go back to.");
  } else if (!ALLOWED.has(hex(action)) && !isChord(action)) throw new DeviceError("That action isn't one this app can set.");
  return { position, action, label: action === null ? "Its normal job" : decodeAction(action).name };
}

/** position -> action bytes. Refuses anything not fully understood. */
export function snapshot(state) {
  if (state.profile === null) throw new DeviceError("The keyboard has no software profile to change.");
  if (!state.complete) throw new DeviceError("Not every key could be read, so changing one isn't safe yet.");
  return new Map(state.mappings.map((m) => [m.position, m.action.raw]));
}

export function changesToRestore(current, saved) {
  if (current.profile !== saved.profile) {
    throw new DeviceError(`This backup is for profile ${saved.profile}, but ${current.profile} is active.`);
  }
  return diff(snapshot(current), snapshot(saved));
}

function diff(now, then) {
  const out = [];
  for (const position of [...new Set([...now.keys(), ...then.keys()])].sort((a, b) => a - b)) {
    const want = then.get(position);
    if (now.get(position) === want) continue;
    // B, A and plug-in buttons are cleared by giving them "nothing".
    const action = want ? Array.from(unhex(want)) : defaultAction(position) ? null : NOTHING;
    if (action && now.get(position) === hex(action)) continue;
    out.push(change(position, action));
  }
  return out;
}

// ---- profiles ------------------------------------------------------------
export const NAME_LIMIT = 14;                          // what fits in one message

export function cleanName(text) {
  const name = String(text ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!name) throw new DeviceError("Give the profile a name first.");
  if (/[\p{C}\p{Cs}]/u.test(name)) throw new DeviceError("That name has characters the keyboard can't store.");
  if (name.length > NAME_LIMIT) throw new DeviceError(`That name is too long. The limit is ${NAME_LIMIT} characters.`);
  return name;
}

/** 52 70 LENGTH 00 name. A length of zero would delete the profile, so an empty name can never get here. */
function nameMessage(name) {
  const text = cleanName(name);
  const bytes = Array.from({ length: text.length }, (_, i) => [text.charCodeAt(i) >> 8, text.charCodeAt(i) & 0xff]).flat();
  if (!bytes.length || bytes.length > NAME_LIMIT * 2) throw new DeviceError("That name can't be stored on the keyboard.");
  return [OUT, 0x70, bytes.length, 0x00, ...bytes];
}

/** What a saved profile keeps: a name, and [position, raw action] pairs. */
export const profileOf = (state, name = state.profile) => ({ name, ...(state.macros ? { macros: state.macros } : {}), keys: [...snapshot({ ...state, profile: name })].sort((a, b) => a[0] - b[0]) });
export const sameKeys = (a, b) => JSON.stringify(a.keys) === JSON.stringify(b.keys) && mac.sameMacros(a.macros ?? [], b.macros ?? []);

/**
 * Which macros to remove and add to get from the current ones to the wanted ones.
 * wanted can be undefined (saved before macros were supported): then only ones in the way of a key change go.
 */
export function macroChanges(state, wanted, changes = []) {
  if (!state.macros) return { remove: [], add: [] };
  const taken = new Set(changes.filter((c) => c.action && !same(c.action, NOTHING)).map((c) => c.position));
  const want = wanted ?? state.macros.filter((m) => !taken.has(m.position));
  return { remove: state.macros.filter((m) => !want.some((n) => mac.sameMacro(m, n))), add: want.filter((n) => !state.macros.some((m) => mac.sameMacro(m, n))) };
}

/** Changes needed to turn the current keys into the wanted ones, whatever the names are. */
export const changesTo = (state, profile) => diff(new Map(state.mappings.map((m) => [m.position, m.action.raw])), new Map(profile.keys));

// ---- conversation --------------------------------------------------------
/** transport: { write(report), read(ms) -> report or null, drain(), instant? } */
export class RetroKeyboard {
  #io; #planned = []; #timeout; #settle; #retries; #useHello = false; #record; #skipMacros = false;
  history = [];

  constructor(transport, { timeout = 1000 } = {}) {
    this.#io = transport;
    this.#timeout = timeout;
    this.#settle = transport.instant ? 0 : 40;
    this.#retries = transport.instant ? 0 : 1;
  }

  /**
   * Reads quietly, and only says hello if nothing answers: on real hardware the
   * hello message seemed to pause custom keys until the cable was replugged.
   */
  async readState() {
    this.exchanges = [];
    this.#useHello = false;
    const name = [OUT, GET_NAME];
    let profile;
    try {
      profile = await this.#query(name, parseName);
    } catch (error) {
      if (!(error instanceof NoAnswer)) throw error;
      this.#useHello = true;
      profile = await this.#query(name, parseName);
    }
    const listed = profile === null ? [] : await this.#query([OUT, GET_MAPPED], (r) => this.#parseMapped(r));
    const mappings = [];
    for (const [position, page] of listed) {
      let action = null;
      try {
        action = await this.#query([OUT, GET_ACTION, position], (r) => parseAction(r, position, page));
      } catch (error) {
        if (!(error instanceof NoAnswer)) throw error;
      }
      mappings.push({ position, page, action });
    }
    const macros = profile === null ? [] : await this.#readMacros();
    return { profile, mappings, macros, exchanges: this.exchanges, usedHello: this.#useHello,
             complete: mappings.every((m) => m.action) };
  }

  /** Every macro, or null if this keyboard won't say. Then macros are left strictly alone. */
  async #readMacros() {
    if (this.#skipMacros) return null;
    try {
      const listed = await this.#query([OUT, GET_MACROS], mac.parseList);
      if (new Set(listed).size !== listed.length || listed.length > mac.MAX_MACROS || listed.some((p) => !(p in POSITIONS))) throw new DeviceError("The macro list didn't make sense.");
      const out = [];
      for (const position of listed.sort((a, b) => a - b)) {
        const name = await this.#query([OUT, GET_MACRO_NAME, position], (r) => mac.parseMacroName(r, position));
        const body = await this.#query([OUT, GET_MACRO, position], async (r) => {
          const all = [];
          while (!mac.collect(all, r, position)) r = await this.#receive(GET_MACRO);
          return all;
        });
        out.push({ position, name, ...mac.parseSteps(body) });
      }
      return out;
    } catch (error) {
      if (!(error instanceof DeviceError) || error.gone) throw error;
      this.macroProblem = error.message;
      this.#skipMacros = true;
      return null;
    }
  }

  /** Applies changes in order. beforeWrite(state) must finish (a saved backup) or nothing is written. */
  async apply(changes, expected, beforeWrite, macros = undefined) {
    if (!changes.length && !macros) throw new DeviceError("There's nothing to change.");
    const state = await this.readState();
    const have = snapshot(state);
    const seen = snapshot(expected);
    if (state.profile !== expected.profile || !sameMap(have, seen) || !unchanged(state, expected)) {
      throw new DeviceError("The keyboard's settings changed since you looked. Read it again first.");
    }
    for (const c of changes) {
      const raw = have.get(c.position);
      if (raw && !(unhex(raw)[0] in PAGES)) throw new DeviceError("That key may hold a macro, so I've left it alone.");
    }
    const plan = planMacros(state, macros, changes);
    await beforeWrite(state);
    return this.#finish(changes, plan, state);
  }

  /** Old macros go first, then keys, then new macros. Each step is read back and checked. */
  async #finish(changes, { remove, add }, state) {
    for (const m of remove) {
      await this.#session(mac.deleteMessage(m.position), async (send) => {
        const status = await send();
        if (status !== SET) throw new DeviceError(`The keyboard refused to remove a macro (code ${hex([status])}).`);
      });
      state = await this.#checked(state, state.macros.filter((n) => n.position !== m.position));
    }
    state = await this.#applyAll(changes, state);
    for (const m of add) {
      await this.#sendMacro(m);
      state = await this.#checked(state, [...state.macros, m]);
    }
    return state;
  }
  async #checked(before, macros) {
    const state = await this.readState();
    if (state.profile !== before.profile || !sameMap(snapshot(state), snapshot(before)) || !state.macros || !mac.sameMacros(state.macros, macros)) {
      throw new DeviceError("The macro read-back didn't match what I asked for. Read it again, then restore a backup if anything looks wrong.");
    }
    return state;
  }
  async #sendMacro(m) {
    const steps = mac.writeMessages(m);
    await this.#session(null, async () => {
      for (const { message, answered } of steps) {
        this.#log(message);
        await this.#send(message);
        if (answered) {
          const status = (await this.#receive(STATUS))[2];
          if (status !== SET) throw new DeviceError(`The keyboard refused the macro (code ${hex([status])}).`);
        }
        if (this.#settle) await sleep(answered ? this.#settle : 5);
      }
    }, steps.map((x) => x.message));
  }

  /**
   * Puts a whole profile on the keyboard: name first, then whichever keys differ.
   * Works from a fresh read after naming, so it's right even if naming cleared the keys.
   */
  async loadProfile(profile, expected, beforeWrite) {
    const name = cleanName(profile.name);
    let state = await this.readState();
    const keysOf = (s) => new Map(s.mappings.map((m) => [m.position, m.action?.raw]));
    if (state.profile !== expected.profile || !state.complete || !sameMap(keysOf(state), keysOf(expected)) || !unchanged(state, expected)) {
      throw new DeviceError("The keyboard's settings changed since you looked. Read it again first.");
    }
    if ([...keysOf(state).values()].some((raw) => !(unhex(raw)[0] in PAGES))) {
      throw new DeviceError("This keyboard may hold a macro that I can't put back, so I've left it alone.");
    }
    planMacros(state, profile.macros, changesTo(state, profile));      // refuses anything we couldn't set, before writing
    await beforeWrite(state);
    if (state.profile !== name) {
      await this.#session(nameMessage(name), async (send) => {
        const status = await send();
        if (status !== SET) throw new DeviceError(`The keyboard refused the new name (code ${hex([status])}).`);
      });
      state = await this.readState();
      if (state.profile !== name) throw new DeviceError("The keyboard didn't keep the new name. Read it again to see what it has now.");
    }
    const changes = changesTo(state, profile);
    return this.#finish(changes, planMacros(state, profile.macros, changes), state);
  }

  async #applyAll(changes, state) {
    let have = snapshot(state);
    const { profile, macros } = state;
    for (const c of changes) {
      await this.#writeOne(c, have.has(c.position));
      state = await this.readState();
      const got = snapshot(state), wanted = new Map(have);
      const normal = defaultAction(c.position);
      if (c.action) wanted.set(c.position, hex(c.action)); else wanted.delete(c.position);
      if (!c.action && got.get(c.position) === hex(normal)) wanted.set(c.position, hex(normal));
      if (c.action && same(c.action, NOTHING) && !normal && !got.has(c.position)) wanted.delete(c.position);
      if (state.profile !== profile || !sameMap(got, wanted) || !unchanged(state, { macros })) {
        throw new DeviceError("The read-back didn't match what I asked for. Read it again, then restore a backup if anything looks wrong.");
      }
      have = got;
    }
    return state;
  }

  async #writeOne(c, alreadyMapped) {
    if (c.action === null && !alreadyMapped) return;
    await this.#session([...MAP, c.position, ...(c.action ?? defaultAction(c.position))], async (send) => {
      // The first reply can mean "cleared the old one"; then it must be sent again.
      for (let i = 0; i < 3; i++) {
        const status = await send();
        if (status === SET || (status === CLEARED && c.action === null)) return;
        if (status !== CLEARED) throw new DeviceError(`The keyboard refused the change (code ${hex([status])}).`);
      }
      throw new DeviceError("The keyboard kept clearing the key instead of setting it.");
    });
  }

  /** Enters settings mode, allows exactly one kind of write message, and always leaves again. */
  async #session(message, work, messages = [message]) {
    this.#planned = [...messages, FINISH].map(pad);
    try {
      this.#io.drain();
      try {
        await this.#hello();
        await work(async () => {
          this.#log(message);
          await this.#send(message);
          return (await this.#receive(STATUS))[2];
        });
      } finally {
        this.#log(FINISH);                 // always leave settings mode, even after a failure
        await this.#send(FINISH);
      }
      await this.#receive(STATUS);
    } finally {
      this.#planned = [];
    }
  }

  async #query(command, parse) {
    for (let attempt = 0; ; attempt++) {
      try {
        this.#io.drain();
        if (this.#useHello) await this.#hello();
        if (this.#settle) await sleep(this.#settle);
        this.#log(command);
        await this.#send(command);
        return await parse(await this.#receive(command[1]));
      } catch (error) {
        if (!(error instanceof DeviceError) || error.gone || attempt >= this.#retries) throw error;
        await sleep(150);
      }
    }
  }

  async #hello() {
    this.#log(HELLO);
    await this.#send(HELLO);
    const reply = await this.#receive(STATUS);
    if (reply[2] !== 0x08) throw new DeviceError(`The keyboard wasn't ready (code ${hex([reply[2]])}).`);
  }

  #log(command) {
    this.#record = { request: hex(command), responses: [] };
    this.exchanges.push(this.#record);
    this.history.push(this.#record);
  }

  async #send(command) {
    const report = pad(command);
    if (!isReadCommand(report) && !this.#planned.some((p) => same(p, report))) {
      throw new Blocked(`Blocked message: ${hex(command)}`);
    }
    await this.#io.write(report);
  }

  /** Next 54 <kind> report. Other traffic is ignored within one deadline. */
  async #receive(kind) {
    const deadline = performance.now() + this.#timeout;
    for (;;) {
      const report = await this.#io.read(Math.max(0, deadline - performance.now()));
      if (!report) throw new NoAnswer("The keyboard didn't answer in time.");
      if (report.length !== SIZE || report[0] !== IN) continue;
      this.#record.responses.push(hex(report));
      if (report[1] === kind) return report;
      if (report[1] === STATUS) throw new DeviceError(`The keyboard refused the request (code ${hex([report[2]])}).`);
    }
  }

  async #parseMapped(report) {
    const found = [];
    for (let packet = 0; packet < 16; packet++) {
      for (let i = 2; i < 32 && report[i]; i += 2) found.push([report[i], report[i + 1]]);
      if (report[32] !== 0x01) {                       // 01 means another packet follows
        if (new Set(found.map(([p]) => p)).size !== found.length) throw new DeviceError("The keyboard listed the same key twice.");
        return found;
      }
      report = await this.#receive(GET_MAPPED);
    }
    throw new DeviceError("The list of custom keys never ended.");
  }
}

/** Same macros as before. If either side couldn't read them, there's nothing to compare. */
const unchanged = (now, before) => !now.macros || !before.macros || mac.sameMacros(now.macros, before.macros);

/** Works out macro changes and refuses any we couldn't put back later. */
function planMacros(state, wanted, changes) {
  const plan = macroChanges(state, wanted, changes);
  if (wanted?.length && !state.macros) throw new DeviceError("I couldn't read this keyboard's macros, so I won't add any.");
  for (const m of plan.add) mac.check(m);
  for (const m of plan.remove) {
    try { mac.check({ ...m, name: m.name.trim() || "x" }); } catch { throw new DeviceError(`The macro on ${positionName(m.position)} has steps I couldn't put back, so I've left it alone.`); }
  }
  if (plan.add.length && state.macros.length - plan.remove.length + plan.add.length > mac.MAX_MACROS) throw new DeviceError(`The keyboard holds up to ${mac.MAX_MACROS} macros. Remove one first.`);
  return plan;
}

const sameMap = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

function parseName(report) {
  const length = report[2];                            // in bytes; UTF-16 big-endian from byte 4
  if (!length) return null;
  if (length % 2 || 4 + length > SIZE) throw new DeviceError(`Unexpected profile name length (${length}).`);
  return new TextDecoder("utf-16be").decode(report.subarray(4, 4 + length)).replace(/\0+$/, "");
}

function parseAction(report, position, page) {
  if (report[2] !== position) throw new DeviceError("The keyboard answered about a different key.");
  if (report[3] !== page) throw new DeviceError("A key's action type didn't match the list of custom keys.");
  return decodeAction(Array.from(report.subarray(3)));
}

/** Answers from recorded exchanges. A request with no recording gets no answer. */
export class Replay {
  instant = true; sent = []; #answers = new Map(); #queue = [];
  constructor(exchanges) {
    for (const { request, responses } of exchanges) {
      this.#answers.set(hex(pad(unhex(request))), responses.map((r) => pad(unhex(r))));
    }
  }
  async write(report) { this.sent.push(report); this.#queue.push(...(this.#answers.get(hex(report)) ?? [])); }
  async read() { return this.#queue.shift() ?? null; }
  drain() { this.#queue = []; }
}
