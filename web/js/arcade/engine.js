// Shared by every game: the screen size, colours, pixel font, sprites, random numbers and sound.
export const W = 320, H = 240;
export const C = { ink: "#131019", night: "#1c1530", dusk: "#2d2050", purple: "#513775", violet: "#7a4fb5", lilac: "#b79ae6", white: "#f1eef7", green: "#76b900", lime: "#b9ef6e",
  forest: "#3d6100", red: "#d8353b", rose: "#ff8a82", gold: "#f3b843", orange: "#e0782c", blue: "#2c7fd0", sky: "#7fd6ff", grey: "#8c8b95", steel: "#4a4954" };

/** Repeatable random numbers, so tests can replay a game. */
export function dice(seed = Date.now()) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

// ---- pixel font, 3 by 5. Each digit is one row, read as three bits ----------
const FONT = { 0: "75557", 1: "26227", 2: "71747", 3: "71717", 4: "55711", 5: "74717", 6: "74757", 7: "71122", 8: "75757", 9: "75717", A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644",
  G: "34553", H: "55755", I: "72227", J: "11152", K: "55655", L: "44447", M: "57755", N: "65555", O: "25552", P: "65644", Q: "25563", R: "65655", S: "34216", T: "72222", U: "55557", V: "55552", W: "55775",
  X: "55255", Y: "55222", Z: "71247", ":": "02020", "-": "00700", ".": "00002", "!": "22202", "/": "11244", "+": "02720", "'": "22000", ",": "00024", "?": "71202" };
export const wide = (text, size = 1) => text.length * 4 * size - size;
export function write(g, text, x, y, colour = C.white, size = 1) {
  g.fillStyle = colour;
  for (const c of String(text).toUpperCase()) {
    const rows = FONT[c];
    if (rows) for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++) if (rows[r] & (4 >> b)) g.fillRect(Math.round(x) + b * size, Math.round(y) + r * size, size, size);
    x += 4 * size;
  }
}
export const middle = (g, text, y, colour, size = 1) => write(g, text, (W - wide(String(text), size)) / 2, y, colour, size);

// ---- sprites: one letter a pixel, a dot for nothing -------------------------
const INKS = { k: C.ink, w: C.white, g: C.green, l: C.lime, f: C.forest, p: C.purple, v: C.violet, i: C.lilac, r: C.red, o: C.orange, y: C.gold, b: C.blue, s: C.sky, e: C.grey, d: C.steel, m: C.rose };
export const sprite = (text) => { const rows = text.trim().split(/\s+/); return { rows, w: Math.max(...rows.map((r) => r.length)), h: rows.length }; };
export function stamp(g, { rows }, x, y, { size = 1, flash = "" } = {}) {
  x = Math.round(x); y = Math.round(y);
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ink = row[i] === "." ? null : flash || INKS[row[i]]; if (ink) { g.fillStyle = ink; g.fillRect(x + i * size, y + j * size, size, size); } } });
}
export function sky(g, colours) { const step = Math.ceil(H / colours.length); colours.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * step, W, step); }); }

// ---- sound -------------------------------------------------------------------
const NOTES = { jump: [[330, 60], [520, 80]], move: [[180, 20]], turn: [[260, 25]], land: [[110, 50]], line: [[440, 60], [550, 60], [660, 110]], shot: [[720, 25], [480, 25]], boom: [[140, 50, "sawtooth"], [70, 120, "sawtooth"]], eat: [[520, 40], [780, 60]],
  power: [[440, 50], [660, 50], [880, 90]], bounce: [[300, 25]], brick: [[600, 30]], over: [[330, 130], [260, 130], [196, 260]], pick: [[660, 50], [880, 70]] };
export function speaker(quiet = false) {
  let audio = null;
  return { quiet, play(name) {
    if (this.quiet || !NOTES[name]) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === "suspended") audio.resume();
      let at = audio.currentTime;
      for (const [pitch, ms, kind = "square"] of NOTES[name]) {
        const tone = audio.createOscillator(), level = audio.createGain();
        tone.type = kind; tone.frequency.value = pitch; level.gain.setValueAtTime(0.045, at); level.gain.linearRampToValueAtTime(0, at + ms / 1000);
        tone.connect(level).connect(audio.destination); tone.start(at); tone.stop(at += ms / 1000);
      }
    } catch { this.quiet = true; }
  } };
}
/** What a game sees: held buttons, ones just pressed, and the stick from -1 to 1. */
export const input = (held = [], hits = [], x = 0) => ({ held: new Set(held), hits: new Set(hits), x });
