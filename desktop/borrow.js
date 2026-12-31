// Starts and stops padgrab.py, which borrows the controller during a button test.
"use strict";
const { spawn } = require("node:child_process");
const path = require("node:path");

let helper = null, queue = Promise.resolve();
const next = (work) => (queue = queue.then(work, work));

/** onState gets each new reading. Resolves true once the controller is ours. */
exports.hold = (onState, command = ["python3", "-I", path.join(__dirname, "padgrab.py")]) => next(() => {
  if (helper) return true;
  if (process.platform !== "linux") return false;
  return new Promise((done) => {
    const child = helper = spawn(command[0], command.slice(1), { stdio: ["pipe", "pipe", "ignore"] });
    let rest = "";
    child.stdin.on("error", () => {});
    const over = () => { if (helper === child) { helper = null; onState(null); } done(false); };
    child.once("error", over);
    child.once("exit", over);
    child.stdout.setEncoding("utf8").on("data", (text) => {
      const lines = (rest + text).split("\n");
      rest = lines.pop();
      const latest = lines.at(-1);
      if (!latest || helper !== child) return;
      try { onState(JSON.parse(latest)); done(true); } catch { /* half a line */ }
    });
  });
});
exports.release = () => next(() => {
  const child = helper;
  if (!child) return true;
  helper = null;
  return new Promise((done) => { const late = setTimeout(() => child.kill("SIGKILL"), 1000); child.once("exit", () => { clearTimeout(late); done(true); }); child.stdin.end(); });
});
exports.rumble = (side) => { helper?.stdin.write(`${side}\n`); return !!helper; };
