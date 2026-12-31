// Behaves as the Ultimate 2 Wireless is documented to.
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
export class FakePad {
  instant = true; queue = []; sent = []; theme = 2; reports = true; asleep = false; lossy = 0; stubborn = false; stall = false; commits = 0;
  constructor() { this.saved = new Uint8Array(1592).fill(0xff); this.saved.set([3, 0, 3, 0], 16); this.ram = this.saved.slice(); }
  answer(r) {
    this.sent.push(r);
    if (this.asleep || (this.lossy && this.sent.length % this.lossy === 0)) return [];
    const v = view(r), cmd = v.getUint16(2, true), sub = v.getUint16(4, true), length = v.getUint16(6, true), at = v.getUint32(14, true);
    const out = new Uint8Array(64), o = view(out);
    out.set([2, 4, 4, 0]); o.setUint16(4, cmd, true); o.setUint32(14, at, true);
    const data = (bytes) => { o.setUint16(6, bytes.length, true); out.set(bytes, 18); };
    if (cmd === 0x100) data([110, 0, 0, 0, 0x12, 0x60]);
    else if (cmd === 2) data(this.ram.subarray(at, at + length));
    else if (cmd === 1) { if (this.stall && at > 400) return []; if (this.reports) throw new Error("wrote with reports on"); this.ram.set(r.subarray(18, 18 + length), at); if (this.stubborn) this.ram[230] = 0x55; o.setUint16(6, length, true); }
    else if (cmd === 6) { if (sub !== 0x123) throw new Error("bad commit"); this.saved = this.ram.slice(); this.commits++; }
    else if (cmd === 7) this.reports = sub === 1;
    else if (cmd === 0x40) this.theme = sub;
    else if (cmd === 0x41) data([this.theme]);
    else throw new Error(`FORBIDDEN ${cmd.toString(16)}`);
    return [out];
  }
  async write(r) { this.queue.push(...this.answer(r)); }
  async read() { return this.queue.shift() ?? null; }
  drain() { this.queue = []; }
}
