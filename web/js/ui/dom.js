// Tiny element builder. Text always goes in as text, never as HTML.
const build = (el, props, children) => {
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value" || k === "checked" || k === "disabled") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
};
export const h = (tag, props, ...children) => build(document.createElement(tag), props, children);
export const s = (tag, props, ...children) => build(document.createElementNS("http://www.w3.org/2000/svg", tag), props, children);

export const button = (text, onclick, { id, primary, disabled, ...rest } = {}) =>
  h("button", { type: "button", "data-id": id ?? text, class: primary && "primary", disabled, onclick, ...rest }, text);

export function select(label, options, value, onchange, props = {}) {
  const el = h("select", { "aria-label": label, "data-id": label, ...props, onchange: () => onchange(el.value) },
    options.map(([v, text]) => h("option", { value: v }, text)));
  el.value = value;
  return el;
}

export function dialog(content, { onclose, label } = {}) {
  const el = h("dialog", { "aria-label": label }, h("div", {}, content));
  el.addEventListener("close", () => { el.remove(); onclose?.(el.returnValue); });
  document.body.append(el);
  el.showModal();
  return el;
}

export function download(name, text, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function copyButton(text, label = "Copy") {
  const b = button(label, async () => {
    try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { b.textContent = "Select and copy it"; }
    setTimeout(() => { b.textContent = label; }, 2000);
  }, { id: `copy ${text.slice(0, 20)}` });
  return b;
}
