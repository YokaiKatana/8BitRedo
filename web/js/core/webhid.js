// Finds and talks to 8BitDo devices through the browser (WebHID).
import { PRODUCTS } from "../data/catalog.js";
import { DeviceError } from "./protocol.js";

export const VENDOR = 0x2dc8;
export const KEYBOARD_FILTER = { vendorId: VENDOR, productId: 0x5200, usagePage: 0x8c, usage: 0x01 };
export const supported = () => "hid" in navigator;

/** The settings connection only. The keyboard's typing connections never match. */
export const isKeyboard = (d) => d.vendorId === VENDOR && d.productId === 0x5200
  && d.collections.some((c) => c.usagePage === 0x8c && c.usage === 0x01);

/** The Ultimate 2 Wireless settings connection, by cable (310b) or through its receiver (6013). */
export const isController = (d) => d.vendorId === VENDOR && [0x310b, 0x6013].includes(d.productId)
  && d.collections.some((c) => c.usagePage === 0xff7a || c.usagePage === 0xffa0);

export const usbId = (d) => [d.vendorId, d.productId].map((n) => n.toString(16).padStart(4, "0")).join(":");
export const describe = (d) => {
  const [key, connection, name] = PRODUCTS[d.productId] ?? [null, "USB", d.productName || "8BitDo device"];
  return { key: key ?? `usb:${usbId(d)}`, connection, name, product: d.productName, id: usbId(d) };
};

/** How a device presents itself, for adding support. Nothing is sent to it. */
export const report = (devices) => ({
  browser: navigator.userAgent,
  devices: devices.map((d) => ({
    usb_id: usbId(d), product: d.productName,
    collections: d.collections.map((c) => ({
      usage: `${c.usagePage.toString(16)}:${c.usage.toString(16)}`,
      ...Object.fromEntries(["inputReports", "outputReports", "featureReports"].map((k) => [k, (c[k] ?? []).map((r) => ({
        id: r.reportId, bits: r.items.reduce((n, i) => n + i.reportSize * i.reportCount, 0) }))])),
    })),
  })),
});

class Transport {
  #device; #size; #name; #queue = []; #waiting = null; #gone = false;
  #onReport = (e) => {
    const out = new Uint8Array(1 + e.data.byteLength);
    out[0] = e.reportId;
    out.set(new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength), 1);
    if (this.#waiting) this.#waiting(out); else this.#queue.push(out);
  };
  #onGone = (e) => { if (e.device === this.#device) { this.#gone = true; this.#waiting?.(null); } };

  constructor(device, size, name) {
    this.#device = device;
    this.#size = size;
    this.#name = name;
    device.addEventListener("inputreport", this.#onReport);
    navigator.hid.addEventListener("disconnect", this.#onGone);
  }
  #check() {
    if (this.#gone) throw Object.assign(new DeviceError(`The ${this.#name} was unplugged.`), { gone: true });
  }
  async write(full) {
    if (full.length !== this.#size) throw new DeviceError("That message is the wrong size.");
    this.#check();
    try {
      await this.#device.sendReport(full[0], full.slice(1));
    } catch {
      this.#check();
      throw new DeviceError(`I couldn't send a message to the ${this.#name}.`);
    }
  }
  async read(ms) {
    if (this.#queue.length) return this.#queue.shift();
    this.#check();
    const report = await new Promise((done) => {
      const timer = setTimeout(() => done(null), ms);
      this.#waiting = (r) => { clearTimeout(timer); done(r); };
    });
    this.#waiting = null;
    this.#check();
    return report;
  }
  drain() { this.#queue = []; }
  close() {
    this.#device.removeEventListener("inputreport", this.#onReport);
    navigator.hid.removeEventListener("disconnect", this.#onGone);
  }
}

/** Opens a device, runs work(transport), and always lets go afterwards. */
async function withDevice(device, name, size, work) {
  const run = async (lock) => {
    if (!lock) throw new DeviceError(`8BitRedo is using the ${name} in another tab. Close that tab first.`);
    try {
      if (!device.opened) await device.open();
    } catch (cause) {
      throw Object.assign(new DeviceError(`I wasn't allowed to open the ${name}.`), { denied: true, cause });
    }
    const transport = new Transport(device, size, name);
    try {
      return await work(transport);
    } finally {
      transport.close();
      await device.close().catch(() => {});
    }
  };
  return navigator.locks ? navigator.locks.request(`8bitredo-${name}`, { ifAvailable: true }, run) : run(true);
}

export async function withKeyboard(device, work) {
  if (!isKeyboard(device)) throw new DeviceError("That isn't the keyboard's settings connection.");
  return withDevice(device, "keyboard", 33, work);
}
export async function withController(device, work) {
  if (!isController(device)) throw new DeviceError("That isn't the controller's settings connection.");
  return withDevice(device, "controller", 64, work);
}
