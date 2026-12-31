// What's plugged into the keyboard's four jacks, and which code each button uses.
export const JACKS = ["Y", "X", "B", "A"];                    // left to right, seen from the front
export const CODES = [0x75, 0x74, 0x73, 0x72, 0x71, 0x70, 0x6f, 0x6e];
export const KINDS = {
  dual: { name: "Dual Super Buttons", controls: ["B", "A"], plugs: 1 },
  single: { name: "Super Button", controls: ["press"], plugs: 1 },
  stick: { name: "Super Stick", controls: ["up", "left", "down", "right"], plugs: 2 },
  abxy: { name: "Super ABXY", controls: ["X", "Y", "A", "B"], plugs: 2 },
  home1: { name: "Homemade button", controls: ["press"], plugs: 1, homemade: true },
  home2: { name: "Homemade pair", controls: ["1", "2"], plugs: 1, homemade: true },
};
export const COLOURS = { match: "Match my keyboard", blue: "Blue", red: "Red", green: "Green", yellow: "Yellow" };
export const LABEL_MAX = 14;
const ownColour = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#76b900");
export const cleanLabel = (text) => String(text ?? "").replace(/\p{C}/gu, "").trim().slice(0, LABEL_MAX);
/** What people call it: the name they gave a homemade one, or what 8BitDo calls it. */
export const extraName = (extra) => (KINDS[extra.kind].homemade && extra.label) || KINDS[extra.kind].name;

/** Saved settings, minus anything that doesn't make sense. */
export function load(raw) {
  const out = {}, used = new Set(), codesUsed = new Set();
  for (const jack of JACKS) {
    const item = raw?.[jack], kind = KINDS[item?.kind];
    if (!kind || used.has(jack)) continue;
    const second = kind.plugs === 2 ? item.second : "";
    if (kind.plugs === 2 && (!JACKS.includes(second) || second === jack || used.has(second))) continue;
    used.add(jack);
    if (second) used.add(second);
    const codes = {};
    for (const control of kind.controls) {
      const code = item.codes?.[control];
      if (CODES.includes(code) && !codesUsed.has(code)) { codes[control] = code; codesUsed.add(code); }
    }
    out[jack] = kind.homemade ? { kind: item.kind, colour: ownColour(item.colour), second, codes, label: cleanLabel(item.label) }
      : { kind: item.kind, colour: item.colour in COLOURS ? item.colour : "match", second, codes };
  }
  return out;
}

/** The jack whose extra uses this one: itself, or the first plug of a pair. */
export const owner = (extras, jack) => JACKS.find((j) => extras[j] && (j === jack || extras[j].second === jack)) ?? null;

/** New arrangement with one jack changed. Whatever was in the way is unplugged. */
export function plugIn(extras, jack, kind, colour = "match", second = "", label = "") {
  const old = extras[jack];
  const without = (from, j) => Object.fromEntries(Object.entries(from).filter(([k, e]) => k !== j && e.second !== j));
  let out = without(extras, jack);
  if (!kind) return out;
  if (KINDS[kind].plugs === 2) {
    if (!JACKS.includes(second) || second === jack) {
      const gap = (j) => Math.abs(JACKS.indexOf(j) - JACKS.indexOf(jack)) + (owner(out, j) ? 10 : 0);
      second = JACKS.filter((j) => j !== jack).sort((a, b) => gap(a) - gap(b))[0];
    }
    out = without(out, second);
  } else second = "";
  const keep = old && old.kind === kind && old.second === second;
  out[jack] = { kind, colour, second, codes: keep ? { ...old.codes } : {} };
  if (KINDS[kind].homemade) Object.assign(out[jack], { colour: ownColour(colour), label: cleanLabel(label) });
  else if (!(colour in COLOURS)) out[jack].colour = "match";
  return Object.fromEntries(JACKS.filter((j) => out[j]).map((j) => [j, out[j]]));
}

export const everyControl = (extras) => JACKS.filter((j) => extras[j])
  .flatMap((j) => KINDS[extras[j].kind].controls.map((c) => [j, c]));

export function controlName(jack, extra, control) {
  const where = extra.second ? `jacks ${jack} and ${extra.second}` : `jack ${jack}`;
  if (KINDS[extra.kind].homemade) return `${extraName(extra)}${extra.kind === "home2" ? ` ${control}` : ""} (${where})`;
  if (extra.kind === "dual") return `Super Button ${control} (${where})`;
  if (extra.kind === "single") return `${extra.colour === "match" ? "" : COLOURS[extra.colour] + " "}Super Button (${where})`;
  return `${KINDS[extra.kind].name}: ${control} (${where})`;
}
