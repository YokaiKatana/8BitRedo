// Compares versions like 1.2.0 and 1.2.0-beta.3.
"use strict";
const parse = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-(?:[a-z]+)\.?(\d+)?)?$/i.exec(v ?? "");
  return m && [Number(m[1]), Number(m[2]), Number(m[3]), v.includes("-") ? Number(m[4] ?? 0) : Infinity];
};
exports.newer = (a, b) => {
  const x = parse(a), y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};
