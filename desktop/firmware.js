// Looks up which firmware versions 8BitDo lists. Never downloads or flashes.
// Their list is unencrypted, so it's only a hint: links always go to fixed official pages.
"use strict";
const URL_ = "http://dl.8bitdo.com:8080/firmware/select";
const clean = (v, limit) => String(v ?? "").replace(/[^\P{C}\n]/gu, "").slice(0, limit).trim();

exports.parse = (text) => {
  let list;
  try { ({ list } = JSON.parse(text)); } catch { /* handled below */ }
  if (!Array.isArray(list)) throw new Error("8BitDo's list came back in a form I don't recognise.");
  const newest = new Map();
  for (const item of list) {
    const product = clean(item?.fileName, 80), number = Math.round(Number(item?.version) * 100) / 100;
    if (!/keyboard/i.test(product) || !["0", "false"].includes(String(item.beta || "0")) || !(number > 0 && number < 1000)) continue;
    if (!newest.has(product) || number > newest.get(product).number) {
      newest.set(product, { product, number, version: number.toFixed(2), date: clean(item.date, 20), notes: clean(item.readme_en, 600) });
    }
  }
  return [...newest.values()].sort((a, b) => a.product.localeCompare(b.product));
};
exports.latest = async (fetch) => {
  let text;
  try {
    // Type 0 reportedly returns every product.
    const reply = await fetch(URL_, { method: "POST", headers: { Type: "0" }, redirect: "error", signal: AbortSignal.timeout(10000) });
    text = await reply.text();
  } catch { throw new Error("I couldn't reach 8BitDo's firmware list. Their website links still work."); }
  if (text.length > 4e6) throw new Error("8BitDo's list was unexpectedly large, so I ignored it.");
  return exports.parse(text);
};
