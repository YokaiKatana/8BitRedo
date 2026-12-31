/** Something went wrong in a way we can explain. The message is shown to the user. */
export class DeviceError extends Error {}
export class NoAnswer extends DeviceError {}
/** A message outside the allowed list was stopped before reaching the device. */
export class Blocked extends Error {}

export const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");
