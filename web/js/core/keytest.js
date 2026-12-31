// Works out which key on the picture a key press came from.
import { encodeAction, hex } from "./protocol.js";

const NAMED = { Enter: 0x28, Escape: 0x29, Backspace: 0x2a, Tab: 0x2b, Space: 0x2c, Minus: 0x2d, Equal: 0x2e, BracketLeft: 0x2f, BracketRight: 0x30,
  Backslash: 0x31, IntlHash: 0x32, Semicolon: 0x33, Quote: 0x34, Backquote: 0x35, Comma: 0x36, Period: 0x37, Slash: 0x38, CapsLock: 0x39,
  PrintScreen: 0x46, ScrollLock: 0x47, Pause: 0x48, Insert: 0x49, Home: 0x4a, PageUp: 0x4b, Delete: 0x4c, End: 0x4d, PageDown: 0x4e,
  ArrowRight: 0x4f, ArrowLeft: 0x50, ArrowDown: 0x51, ArrowUp: 0x52, ContextMenu: 0x65,
  ControlLeft: 0xe0, ShiftLeft: 0xe1, AltLeft: 0xe2, MetaLeft: 0xe3, ControlRight: 0xe4, ShiftRight: 0xe5, AltRight: 0xe6, MetaRight: 0xe7 };
const MEDIA = { AudioVolumeUp: 0xe9, AudioVolumeDown: 0xea, AudioVolumeMute: 0xe2, MediaTrackNext: 0xb5, MediaTrackPrevious: 0xb6, MediaPlayPause: 0xcd, MediaStop: 0xb7,
  LaunchMail: 0x18a, LaunchApp2: 0x192 };
/** The keyboard numbers its own modifier keys from 0x64, where F13 onwards would normally be. */
const PLACE = { 0xe0: 0x64, 0xe1: 0x65, 0xe2: 0x66, 0xe3: 0x67, 0xe4: 0x68, 0xe5: 0x69, 0xe6: 0x6a };

export function usageOf(code) {
  if (/^Key[A-Z]$/.test(code)) return 0x04 + code.charCodeAt(3) - 65;
  if (/^Digit\d$/.test(code)) return code === "Digit0" ? 0x27 : 0x1e + Number(code[5]) - 1;
  const f = /^F(\d+)$/.exec(code);
  if (f && f[1] >= 1 && f[1] <= 24) return f[1] <= 12 ? 0x39 + Number(f[1]) : 0x68 + Number(f[1]) - 13;
  return NAMED[code] ?? null;
}
/** keys: positions drawn as ordinary keys. custom: Map of position -> raw action. Returns the positions to light. */
export function lit(code, keys, custom) {
  const usage = usageOf(code), own = usage === null ? null : PLACE[usage] ?? (usage >= 0x64 ? null : usage);
  if (own !== null && keys.has(own) && !custom.has(own)) return [own];
  const raw = usage !== null ? hex(encodeAction(0x07, usage)) : code in MEDIA ? hex(encodeAction(0x0c, MEDIA[code])) : null;
  return raw === null ? [] : [...custom].filter(([, r]) => r === raw).map(([position]) => position);
}
