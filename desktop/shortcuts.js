// Pauses KDE's own shortcuts (F12, Print Screen and so on) during a key or button test.
// A small helper does it and waits on a pipe. When the pipe closes, for any reason including this app
// crashing, the helper switches the shortcuts back on. Nothing about your shortcuts is changed or saved.
"use strict";
const { spawn } = require("node:child_process");

const SCRIPT = `trap "" HUP INT TERM
say() { dbus-send --session --type=method_call --print-reply --reply-timeout=3000 --dest=org.kde.kglobalaccel /kglobalaccel org.kde.KGlobalAccel.blockGlobalShortcuts "boolean:$1" >/dev/null 2>&1; }
if say true; then echo held; else echo no; fi
cat >/dev/null
say false || { sleep 1; say false; }`;

let helper = null, queue = Promise.resolve();
const next = (work) => (queue = queue.then(work, work));

exports.hold = (env = process.env) => next(() => {
  if (helper) return true;
  if (process.platform !== "linux" || !/kde/i.test(env.XDG_CURRENT_DESKTOP ?? "")) return false;
  return new Promise((done) => {
    const child = spawn("/bin/sh", ["-c", SCRIPT], { detached: true, stdio: ["pipe", "pipe", "ignore"], env });
    child.stdin.on("error", () => {});
    child.once("error", () => { helper = null; done(false); });
    child.once("exit", () => { if (helper === child) helper = null; done(false); });
    child.stdout.once("data", (text) => done(String(text).startsWith("held")));
    helper = child;
  });
});
exports.release = () => next(() => {
  const child = helper;
  if (!child) return true;
  helper = null;
  return new Promise((done) => { child.once("exit", () => done(true)); child.stdin.end(); });
});
