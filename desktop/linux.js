// Linux: permission to reach the hardware, and the keyboard's version from its USB details.
"use strict";
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const RULE = fs.readFileSync(path.join(__dirname, "70-8bitredo.rules"), "utf8");
const PLACES = ["/etc/udev/rules.d/70-8bitredo.rules", "/usr/lib/udev/rules.d/70-8bitredo.rules"];
const read = (file) => { try { return fs.readFileSync(file, "utf8"); } catch { return null; } };
// A file in /etc replaces the one in /usr/lib, so check it first.
exports.ready = () => (read(PLACES[0]) ?? read(PLACES[1])) === RULE;

// The rule is passed as an argument, so nothing editable is read as root.
const SCRIPT = 'set -e; umask 022; printf "%s" "$1" > "$2.new"; mv -f "$2.new" "$2"; udevadm control --reload; '
  + "udevadm trigger --subsystem-match=hidraw --action=change; udevadm settle -t 5";
exports.allow = () => new Promise((done, fail) => {
  if (process.platform !== "linux") return done(true);
  execFile("pkexec", ["/bin/sh", "-c", SCRIPT, "8bitredo", RULE, PLACES[0]], (error) => {
    if (!error) return done(true);
    if (error.code === "ENOENT") return fail(new Error("This computer doesn't have the password prompt tool I need (pkexec)."));
    fail(new Error(error.code === 126 || error.code === 127 ? "The password prompt was cancelled, so nothing was changed." : "Linux refused the change."));
  });
});

exports.keyboardVersion = (root = "/sys/bus/usb/devices") => {
  let names = [];
  try { names = fs.readdirSync(root); } catch { return ""; }
  for (const name of names) {
    const get = (file) => (read(path.join(root, name, file)) ?? "").trim();
    if (get("idVendor") === "2dc8" && get("idProduct") === "5200" && /^\d{4}$/.test(get("bcdDevice"))) {
      const v = get("bcdDevice");
      return `${Number(v.slice(0, 2))}.${v.slice(2)}`;
    }
  }
  return "";
};

// The controller only answers settings messages while something is listening to its buttons.
// Linux listens while an input file is open, so keep one open (never read from it) during the job.
let held = [], timer = null;
exports.release = () => { clearTimeout(timer); for (const fd of held) try { fs.closeSync(fd); } catch { /* unplugged */ } held = []; return true; };
exports.hold = (sys = "/sys/class/input", dev = "/dev/input") => {
  if (held.length) { clearTimeout(timer); timer = setTimeout(exports.release, 60000); timer.unref(); return held.length; }      // still going
  if (process.platform !== "linux") return 0;
  let names = [];
  try { names = fs.readdirSync(sys).filter((n) => /^js\d+$/.test(n)); } catch { return 0; }
  for (const name of names) {
    let at;
    try { at = fs.realpathSync(path.join(sys, name)); } catch { continue; }
    while (at.length > 1 && read(path.join(at, "idVendor")) === null) at = path.dirname(at);
    if (read(path.join(at, "idVendor"))?.trim() !== "2dc8" || !["310b", "6013"].includes(read(path.join(at, "idProduct"))?.trim())) continue;
    try { held.push(fs.openSync(path.join(dev, name), fs.constants.O_RDONLY | fs.constants.O_NONBLOCK)); } catch { /* the page's own listening may be enough */ }
  }
  timer = setTimeout(exports.release, 60000);
  timer.unref();
  return held.length;
};
