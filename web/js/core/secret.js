const CODE = "Up Up Down Down Left Right Left Right B A".split(" "), PAUSE = 2500;
/** Feed it presses. Returns true on the last one of the code, unless there was a long pause. */
export function secret() {
  let recent = [], last = -Infinity;
  return (name, now = performance.now()) => {
    recent = [...(now - last > PAUSE ? [] : recent), name].slice(-CODE.length);
    last = now;
    if (recent.join() !== CODE.join()) return false;
    recent = [];
    return true;
  };
}
