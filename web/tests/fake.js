// Behaves like the real keyboard as recorded from a real one, including clear-then-set.
export const NEXT = [0x0c, 0xb5, 0], PLAY = [0x0c, 0xcd, 0], VOL = [0x0c, 0xe9, 0];
export class FakeKeyboard {
  instant = true; maps = new Map([[0x6c, NEXT], [0x6d, PLAY]]); queue = []; sent = []; busy = false;
  name = "GOGO"; wipeOnRename = false; refuse = false; meddle = false; deaf = false; asleep = false; macros = new Map(); pending = null; noMacros = false; badMacro = false;
  answer(r) {
    this.sent.push(r);
    const out = [], say = (...b) => { const p = new Uint8Array(33); p.set(b.flat()); out.push(p); };
    const ok = () => say(0x54, 0xe4, 8), pos = r[8], act = [r[9], r[10], r[11]];
    const normal = pos < 0x53 || (pos >= 0x64 && pos <= 0x6a);
    if (this.pending && r[1] !== 0x74 && r[1] !== 0x76) throw new Error("macro left unfinished");
    if (r[1] === 0x76 && r[2] < 0x76) {
      if (!this.busy) throw new Error("macro written outside settings mode");
      const at = r[4] | (r[5] << 8), size = r[6], more = r[3];
      this.pending ??= { key: r[2], body: [] };
      if (this.pending.key !== r[2] || at !== this.pending.body.length || size > 26) { this.pending = null; say(0x54, 0xe4, 9); return out; }
      this.pending.body.push(...r.slice(7, 7 + size));
      if (more) return out;
      const count = this.pending.body[3]; const body = this.pending.body.slice(0, 4 + 3 * count);
      if (body.length < 4 + 3 * count) throw new Error("macro cut short");
      if (this.badMacro) body[5] ^= 1;
      this.macros.set(r[2], { name: this.names?.[r[2]] ?? [], body }); this.pending = null; ok(); return out;
    }
    if (r[1] === 0x76) { if (this.pending) throw new Error("finished mid-macro"); this.busy = r[2] === 0xff; this.asleep = false; ok(); }
    else if (this.asleep) return out;
    else if (r[1] === 0x80) say(0x54, 0x80, this.name.length * 2, 0, [...this.name].flatMap((c) => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 255]));
    else if (r[1] === 0x81) say(0x54, 0x81, [...this.maps].sort((a, b) => a[0] - b[0]).flatMap(([k, v]) => [k, v[0]]));
    else if ([0x82, 0x84, 0x86].includes(r[1]) && this.noMacros) say(0x54, 0xe4, 0x0a);
    else if (r[1] === 0x82) say(0x54, 0x82, [...this.macros.keys()].flatMap((k) => [k, 1, 9, 9]));
    else if (r[1] === 0x84) say(0x54, 0x84, r[2], this.macros.get(r[2]).name.length, 0, this.macros.get(r[2]).name);
    else if (r[1] === 0x86) { const { body } = this.macros.get(r[2]); for (let at = 0; at < body.length; at += 24) say(0x54, 0x86, r[2], at + 24 < body.length ? 1 : 0, at & 255, at >> 8, Math.min(24, body.length - at), body.slice(at, at + 24)); }
    else if (r[1] === 0x74 && this.busy) { (this.names ??= {})[r[2]] = [...r.slice(5, 5 + r[3])]; ok(); }
    else if (r[1] === 0x77 && this.busy) { if (r[3] !== 0xc8) throw new Error("odd delete"); this.macros.delete(r[2]); ok(); }
    else if (r[1] === 0x83) say(0x54, 0x83, r[2], this.maps.get(r[2]));
    else if (r[1] === 0x70 && this.busy) {
      if (!r[2]) throw new Error("PROFILE DELETED");
      if (this.refuse) { say(0x54, 0xe4, 0x0a); return out; }
      this.name = new TextDecoder("utf-16be").decode(r.slice(4, 4 + r[2]));
      if (this.wipeOnRename) this.maps.clear();
      ok();
    }
    else if (r[1] === 0xfa && this.busy) {
      if (this.deaf) return out;
      if (this.refuse) { say(0x54, 0xe4, 0x0a); return out; }
      if (this.meddle) this.maps.set(0x6d, NEXT);
      if (!normal && act.join() === "7,0,0") { this.maps.delete(pos); ok(); }
      else if (this.maps.has(pos)) { this.maps.delete(pos); say(0x54, 0xe4, 7); }
      else { if (!(normal && act.join() === `7,0,${pos}`)) this.maps.set(pos, act); ok(); }
    } else throw new Error("Unexpected message " + Array.from(r.slice(0, 12)));
    return out;
  }
  async write(r) { this.queue.push(...this.answer(r)); }
  async read() { return this.queue.shift() ?? null; }
  drain() { this.queue = []; }
}
