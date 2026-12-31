// Backups: dated, checksummed, and checked by decoding their raw recordings again.
// Same file format as the Linux app, so either can open the other's.
import { DeviceError, Replay, RetroKeyboard, hex, positionName } from "./protocol.js";

const FORMAT = "8bitredo-backup";
export const COVERS = ["Active software profile name", "Which keyboard it came from",
  "Every key and plug-in button set in the active profile", "Macros in the active profile"];
export const NOT_COVERED = ["Changes made with the keyboard's star button", "Profiles that aren't active",
  "Firmware, lighting and wireless pairing"];

const stable = (v) => Array.isArray(v) ? `[${v.map(stable).join(",")}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`
  : JSON.stringify(v);

async function digest({ sha256: _, ...body }) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(stable(body)));
  return hex(new Uint8Array(hash)).replaceAll(" ", "");
}

const localTime = (d) => {
  const two = (n) => String(Math.trunc(Math.abs(n))).padStart(2, "0"), off = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:`
    + `${two(d.getSeconds())}${off < 0 ? "-" : "+"}${two(off / 60)}:${two(off % 60)}`;
};
const byte = (n) => `0x${n.toString(16).toUpperCase().padStart(2, "0")}`;

export async function build(state, device, { sample = false, edition = "", version, when = new Date() }) {
  const body = {
    format: FORMAT, version: 1, app_version: version, created: localTime(when), source: sample ? "sample" : "live",
    complete: state.complete, device: { ...device, edition_chosen_by_user: edition || null }, profile: state.profile,
    mappings: state.mappings.map((m) => ({ position: byte(m.position), key: positionName(m.position),
                                           type_byte: byte(m.page), action: m.action })),
    ...(state.macros ? { macros: state.macros } : {}),
    covers: state.macros ? COVERS : COVERS.slice(0, 3), not_covered: state.macros ? NOT_COVERED : ["Macros", ...NOT_COVERED], exchanges: state.exchanges,
  };
  body.sha256 = await digest(body);
  return body;
}

/** Returns the decoded state, or throws with a plain explanation. */
export async function verify(body) {
  if (!body || typeof body !== "object" || body.format !== FORMAT) throw new DeviceError("This isn't an 8BitRedo backup.");
  if (body.version !== 1) throw new DeviceError("This backup was made by a newer version of the app.");
  if (body.sha256 !== await digest(body)) throw new DeviceError("This backup has been changed or damaged.");
  let state;
  try {
    // The last attempt of each request: a retried read leaves the failed try in the log.
    const last = [...new Map(body.exchanges.map((e) => [e.request, e])).values()];
    state = await new RetroKeyboard(new Replay(last)).readState();
    const core = (list) => JSON.stringify(list.map((m) => [m.position, m.action?.raw ?? null]));
    const saved = body.mappings.map((m) => ({ position: parseInt(m.position, 16), action: m.action }));
    if (state.profile !== body.profile || core(state.mappings) !== core(saved) || stable(state.macros ?? null) !== stable(body.macros ?? null)) throw new Error("mismatch");
  } catch (cause) {
    throw new DeviceError("This backup's recordings don't match its summary.", { cause });
  }
  return state;
}

export const fileName = (body) => `${body.source === "sample" ? "SAMPLE_" : ""}${body.created.slice(0, 19)
  .replace("T", "_").replaceAll(":", "")}_${(body.profile || "no-profile").replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 40)}.json`;
