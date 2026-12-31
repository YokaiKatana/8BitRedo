"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), test = require("node:test");
const { newer } = require("./version.js"), firmware = require("./firmware.js");
fs.copyFileSync(path.join(__dirname, "../packaging/linux/70-8bitredo.rules"), path.join(__dirname, "70-8bitredo.rules"));
const linux = require("./linux.js");
test("versions compare properly", () => {
  for (const [a, b] of [["1.0.1", "1.0.0"], ["1.0.0", "1.0.0-beta.9"], ["1.0.0-beta.10", "1.0.0-beta.2"], ["1.10.0", "1.9.9"]]) { assert(newer(a, b)); assert(!newer(b, a)); }
  assert(!newer("junk", "1.0.0")); assert(!newer("1.0.0", "1.0.0"));
});
test("firmware list is read carefully", async () => {
  const item = { fileName: "Retro Keyboard", version: 1.0499999523162842, date: "2024-01-01", readme_en: "Fix\u0007es", beta: null };
  const list = JSON.stringify({ list: [item, { ...item, version: 1.02 }, { ...item, version: 9, beta: "1" }, { ...item, fileName: "Pro 2" }, null] });
  assert.deepEqual(firmware.parse(list).map((r) => [r.product, r.version, r.notes]), [["Retro Keyboard", "1.05", "Fixes"]]);
  assert.throws(() => firmware.parse("<html>")); await assert.rejects(firmware.latest(async () => { throw new Error(); }), /couldn't reach/);
});
test("reads the keyboard's version", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sys")), dev = path.join(root, "1-2"); fs.mkdirSync(dev);
  for (const [k, v] of Object.entries({ idVendor: "2dc8", idProduct: "5200", bcdDevice: "0177" })) fs.writeFileSync(path.join(dev, k), v + "\n");
  assert.equal(linux.keyboardVersion(root), "1.77"); assert.equal(linux.keyboardVersion("/nope"), "");
});

test("only this controller's input file is held open, and it's let go", () => {
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), linux = require("./linux.js");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "8br-")), sys = path.join(root, "class"), dev = path.join(root, "dev");
  fs.mkdirSync(sys); fs.mkdirSync(dev);
  [["js0", "2dc8", "310b"], ["js1", "045e", "028e"], ["event3", "2dc8", "310b"]].forEach(([n, v, p]) => {
    const usb = path.join(root, `usb-${n}`), at = path.join(usb, "if0/input", n);
    fs.mkdirSync(at, { recursive: true }); fs.writeFileSync(path.join(usb, "idVendor"), `${v}\n`); fs.writeFileSync(path.join(usb, "idProduct"), `${p}\n`);
    fs.symlinkSync(at, path.join(sys, n)); fs.writeFileSync(path.join(dev, n), "");
  });
  const open = () => fs.readdirSync("/proc/self/fd").map((f) => { try { return fs.readlinkSync(`/proc/self/fd/${f}`); } catch { return ""; } }).filter((f) => f.startsWith(dev));
  assert.equal(linux.hold(sys, dev), 1); assert.deepEqual(open(), [path.join(dev, "js0")]);
  linux.release(); assert.deepEqual(open(), []);
});

test("KDE shortcuts are paused for a test and always come back, even after a crash", async () => {
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { spawn } = require("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "8br-")), log = path.join(dir, "log"), kde = { ...process.env, PATH: `${dir}:${process.env.PATH}`, XDG_CURRENT_DESKTOP: "KDE" };
  fs.writeFileSync(path.join(dir, "dbus-send"), `#!/bin/sh\nfor a; do last=$a; done; echo "$last" >> ${log}\n`, { mode: 0o755 });
  const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n") : []), pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = require("./shortcuts.js");
  assert.equal(await s.hold({ ...kde, XDG_CURRENT_DESKTOP: "GNOME" }), false); assert.deepEqual(calls(), []);
  assert.equal(await s.hold(kde), true); assert.equal(await s.hold(kde), true); assert.deepEqual(calls(), ["boolean:true"]);
  await s.release(); await s.release(); assert.deepEqual(calls(), ["boolean:true", "boolean:false"]);
  s.hold(kde); s.release(); s.hold(kde); await s.release(); assert.equal(calls().at(-1), "boolean:false"); assert.equal(calls().length, 6);
  const app = spawn(process.execPath, ["-e", `require(${JSON.stringify(path.join(__dirname, "shortcuts.js"))}).hold().then(console.log); setInterval(()=>{},1e3)`], { env: kde });
  await new Promise((r) => app.stdout.once("data", r)); assert.equal(calls().at(-1), "boolean:true");
  app.kill("SIGKILL"); await pause(400); assert.equal(calls().at(-1), "boolean:false");
});

test("the controller is borrowed, read and always given back", async () => {
  const borrow = require("./borrow.js"), seen = [];
  const fake = [process.execPath, "-e", `console.log('{"down":["Home"]}'); process.stdin.on("data", (d) => console.log(JSON.stringify({ heard: String(d).trim() }))).on("end", () => process.exit())`];
  assert.equal(await borrow.hold((s) => seen.push(s), fake), true); assert.deepEqual(seen[0], { down: ["Home"] });
  assert.equal(borrow.rumble("left"), true); await new Promise((r) => setTimeout(r, 100)); assert.deepEqual(seen.at(-1), { heard: "left" });
  await borrow.release(); assert.equal(borrow.rumble("left"), false);
  assert.equal(await borrow.hold((s) => seen.push(s), ["/no/such/thing"]), false); assert.equal(seen.at(-1), null);
  assert.equal(await borrow.hold(() => {}), false, "no controller here, so it says so");
});
