import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as p from "../js/core/protocol.js";
import * as ex from "../js/core/extras.js";
import { build, fileName, verify } from "../js/core/backup.js";
import { MODELS, NEXT as NEXT_UP, PRODUCTS } from "../js/data/catalog.js";
import { KANA, LAYOUT, POSITIONS } from "../js/data/keys.js";
import { LOOKS } from "../js/data/looks.js";
import { FakeKeyboard, NEXT, PLAY, VOL } from "./fake.js";

const file = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const sample = JSON.parse(file("../data/gogo.json"));
const read = (t) => new p.RetroKeyboard(t, { timeout: 20 }).readState();
const run = async (kb, changes, before = async () => {}) => new p.RetroKeyboard(kb, { timeout: 20 }).apply(changes, await read(kb), before);
const reads = (kb) => kb.sent.every(p.isReadCommand);

test("real recording decodes", async () => {
  const s = await read(new p.Replay(sample.exchanges));
  assert.equal(s.profile, "GOGO");
  assert.deepEqual(s.mappings.map((m) => [m.position, m.action.name]), [[0x6c, "Next track"], [0x6d, "Play / Pause"]]);
});
test("missing answers aren't guessed", async () => {
  const s = await read(new p.Replay(sample.exchanges.slice(0, 3)));
  assert.equal(s.complete, false); assert.match(p.mappingLabel(s.mappings[0]), /not read/);
});
test("long lists span packets", async () => {
  const kb = new FakeKeyboard(); const plain = kb.answer.bind(kb);
  for (let i = 4; i < 20; i++) kb.maps.set(i, NEXT);
  kb.maps.delete(0x6c); kb.maps.delete(0x6d);
  kb.answer = (r) => { if (r[1] !== 0x81) return plain(r); kb.sent.push(r);
    const all = [...kb.maps].flatMap(([k, v]) => [k, v[0]]); const a = p.pad([0x54, 0x81, ...all.slice(0, 30)]); a[32] = 1;
    return [a, p.pad([0x54, 0x81, ...all.slice(30)])]; };
  assert.equal((await read(kb)).mappings.length, 16);
});
test("only the read messages are allowed", () => {
  const ok = (t) => p.isReadCommand(p.pad(p.unhex(t)));
  for (const t of ["52 76 ff", "52 80", "52 81", "52 83 6c", "52 82", "52 84 6c", "52 86 6c"]) assert(ok(t), t);
  for (const t of ["52 70", "52 70 10 00", "52 fa 03 0c 00 aa 09 71 6c 07", "52 76 a5", "52 74 6c", "52 80 01", "52 83", "52 82 01", "52 84", "52 86", "52 86 6c 01", "52 77 6c c8", "52 76 6c", "52 85 6c", "51 80"]) assert(!ok(t), t);
});
test("reads quietly, and says hello only if needed", async () => {
  const kb = new FakeKeyboard(); assert.equal((await read(kb)).usedHello, false); assert(!kb.sent.some((r) => r[1] === 0x76));
  kb.asleep = true; assert.equal((await read(kb)).usedHello, true);
});
test("sets, replaces and resets keys", async () => {
  const kb = new FakeKeyboard();
  await run(kb, [p.change(0x6f, VOL), p.change(0x6c, PLAY), p.change(0x47, NEXT)]);
  assert.deepEqual([kb.maps.get(0x6f), kb.maps.get(0x6c), kb.maps.get(0x47), kb.busy], [VOL, PLAY, NEXT, false]);
  await run(kb, [p.change(0x47, null), p.change(0x6f, p.NOTHING)]);
  assert(!kb.maps.has(0x47) && !kb.maps.has(0x6f));
});
test("no backup means no write", async () => {
  const kb = new FakeKeyboard();
  await assert.rejects(run(kb, [p.change(0x6f, VOL)], async () => { throw new Error("full"); })); assert(reads(kb));
});
test("failures are reported and leave settings mode", async () => {
  for (const flag of ["refuse", "deaf"]) {
    const kb = new FakeKeyboard(); kb[flag] = true;
    await assert.rejects(run(kb, [p.change(0x6f, VOL)]), p.DeviceError); assert(!kb.busy && !kb.maps.has(0x6f));
  }
  const kb = new FakeKeyboard(); kb.meddle = true; await assert.rejects(run(kb, [p.change(0x6f, VOL)]), /read-back/);
});
test("a stale preview or a possible macro is refused", async () => {
  const kb = new FakeKeyboard(), old = await read(kb); kb.maps.set(4, NEXT);
  await assert.rejects(new p.RetroKeyboard(kb).apply([p.change(0x6f, VOL)], old, async () => {}), /changed since/);
  kb.maps.set(4, [0x0f, 1, 0]); await assert.rejects(run(kb, [p.change(4, NEXT)]), /macro/); assert(reads(kb));
});
test("bad requests are refused", () => {
  assert.throws(() => p.change(0x99, NEXT)); assert.throws(() => p.change(0x75, [1, 0xff, 0])); assert.throws(() => p.change(0x75, null));
});
test("every choice has its own name", () => {
  const names = Object.values(p.CHOICES).flat().map((a) => p.decodeAction(a));
  assert(names.every((n) => n.recognised)); assert.equal(new Set(names.map((n) => n.name)).size, names.length);
});
test("backups round trip, and tampering shows", async () => {
  const s = await read(new FakeKeyboard()), body = await build(s, { usb_id: "2dc8:5200" }, { version: "t" });
  assert.equal((await verify(JSON.parse(JSON.stringify(body)))).profile, "GOGO"); assert.match(fileName(body), /^\d{4}-\d\d-\d\d_\d{6}_GOGO\.json$/);
  await assert.rejects(verify({ ...body, profile: "NO" }), /changed or damaged/); await assert.rejects(verify([]));
});
test("opens backups made by the Linux app", async () => {
  const s = await verify(JSON.parse(file("linux-backup.json"))); assert.equal(s.mappings.length, 2);
});
test("restore plan puts things back", async () => {
  const kb = new FakeKeyboard(), saved = await read(kb), start = new Map(kb.maps);
  const now = await run(kb, [p.change(0x6c, PLAY), p.change(0x47, NEXT), p.change(0x6f, VOL)]);
  await run(kb, p.changesToRestore(now, saved)); assert.deepEqual([...kb.maps].sort(), [...start].sort());
  assert.deepEqual(p.changesToRestore(await read(kb), saved), []);
});
const load = async (kb, profile, before = async () => {}) => new p.RetroKeyboard(kb, { timeout: 20 }).loadProfile(profile, await read(kb), before);
test("renames without touching keys", async () => {
  const kb = new FakeKeyboard(), keys = p.profileOf(await read(kb)).keys;
  const s = await load(kb, { name: "  Work  mode ", keys }); assert.equal(s.profile, "Work mode"); assert.equal(kb.maps.size, 2);
  const sent = kb.sent.filter((r) => r[1] === 0x70); assert.equal(sent.length, 1); assert.equal(sent[0][2], 18);
  assert.equal((await load(kb, { name: "日本語 F1", keys })).profile, "日本語 F1");
});
test("still right if naming wipes the keys", async () => {
  const kb = new FakeKeyboard(), before = new Map(kb.maps), keys = p.profileOf(await read(kb)).keys; kb.wipeOnRename = true;
  await load(kb, { name: "New", keys }); assert.deepEqual([...kb.maps].sort(), [...before].sort());
});
test("swaps whole profiles", async () => {
  const kb = new FakeKeyboard(), first = p.profileOf(await read(kb));
  await load(kb, { name: "Games", keys: [[0x47, "0c e2 00"], [0x6c, "0c e9 00"]] });
  assert.deepEqual([kb.name, [...kb.maps.keys()].sort((a, b) => a - b)], ["Games", [0x47, 0x6c]]);
  await load(kb, { name: "Blank", keys: [] }); assert.equal(kb.maps.size, 0);
  await load(kb, first); assert(p.sameKeys(p.profileOf(await read(kb)), first)); assert.equal(kb.name, "GOGO");
});
test("makes a first profile on an empty keyboard", async () => {
  const kb = new FakeKeyboard(); kb.name = ""; kb.maps.clear();
  assert.equal((await load(kb, { name: "First", keys: [[0x6c, "0c b5 00"]] })).profile, "First");
});
test("a name can never delete a profile", async () => {
  for (const name of ["", "   ", "\0", "a\nb".replace("\n", "\u0007"), "x".repeat(15), null]) {
    const kb = new FakeKeyboard(); await assert.rejects(load(kb, { name, keys: [] })); assert(reads(kb));
  }
  const kb = new FakeKeyboard(); await assert.rejects(load(kb, { name: "Bad", keys: [[0x6c, "0f 01 00"]] })); assert(reads(kb));
  await assert.rejects(load(kb, { name: "Ok", keys: [] }, async () => { throw new Error("full"); })); assert(reads(kb));
  kb.refuse = true; await assert.rejects(load(kb, { name: "No", keys: [] }), /refused/); assert(!kb.busy);
});
test("plugging in extras", () => {
  let e = ex.plugIn({}, "X", "dual"); e.X.codes = { B: 0x71, A: 0x70 };
  e = ex.plugIn(e, "B", "stick"); assert.equal(e.B.second, "A"); assert.equal(ex.owner(e, "A"), "B");
  assert.deepEqual(ex.plugIn(e, "X", "dual", "blue").X.codes, { B: 0x71, A: 0x70 }); assert.deepEqual(ex.plugIn(e, "X", "single").X.codes, {});
  assert.deepEqual(Object.keys(ex.plugIn(e, "A", "single")), ["X", "A"]);
  assert.deepEqual(ex.load(JSON.parse(JSON.stringify(e))), e); assert.deepEqual(ex.load("junk"), {}); assert.deepEqual(ex.load({ X: { kind: "stick", second: "X" } }), {});
  assert.equal(ex.everyControl(ex.plugIn(ex.plugIn({}, "Y", "abxy"), "B", "stick")).length, 8);
});
test("data is consistent", () => {
  const keys = new Set(MODELS.map((m) => m.key)); assert.equal(keys.size, MODELS.length); assert(keys.has(NEXT_UP));
  assert(Object.values(PRODUCTS).every(([k]) => k === null || keys.has(k)));
  assert.equal(LAYOUT.length, 87); assert(LAYOUT.every((k) => k[3] in POSITIONS)); assert.equal(Object.keys(KANA).length, 47);
  assert.equal(Object.keys(LOOKS).length, 7);
  const rule = file("../../packaging/linux/70-8bitredo.rules"); assert(file("../linux/8bitredo-setup.sh").includes(rule));
});
test("homemade buttons keep their name and colour", () => {
  const e = ex.plugIn({}, "Y", "home2", "#ff8800", "", "  Big Red and more words "); assert.deepEqual(e.Y, { kind: "home2", colour: "#ff8800", second: "", codes: {}, label: "Big Red and mo" });
  assert.deepEqual(ex.load(JSON.parse(JSON.stringify(e))), e); assert.equal(ex.controlName("Y", e.Y, "2"), "Big Red and mo 2 (jack Y)");
  assert.equal(ex.load({ Y: { kind: "home1", colour: "url(x)" } }).Y.colour, "#76b900"); assert.equal(ex.plugIn(e, "Y", "dual", "#ff8800").Y.colour, "match");
});
test("the list of tested devices names every device", () => { const list = file("../../docs/devices.md"); for (const m of MODELS) assert(list.includes(m.name), m.name); });
