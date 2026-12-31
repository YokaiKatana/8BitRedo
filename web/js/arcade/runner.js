import { C, H, W, hit, sky, sprite, stamp } from "./engine.js";

const GROUND = 196;
const BODY = `....g.......
....g.......
..eeeeeee...
.ewwwwwwwe..
.ewkwwwkwe..
.ewkwwwkwe..
.ewwwwwwwe..
.ewllllwwe..
..eeeeeee...
...edde.....
.ggggggggg..
g.gyggggg.g.
g.ggggggg.g.
e.ggggggg.e.
..eeeeeee...`;
const RUN = [sprite(`${BODY}
..dd..dd....
..dd...dd...
.ddd...ddd..`), sprite(`${BODY}
...dd.dd....
...dddd.....
...ddddd....`)];
const JUMP = sprite(`${BODY}
..dd...dd...
.dd.....dd..
............`);
const DUCK = [sprite(`
....g...........
..eeeeeee.......
.ewwwwwwwegggg..
.ewkwwwkweggyggg
.ewwwwwwweggggg.
..eeeeeeeeeeee..
...dd...dd......`), sprite(`
....g...........
..eeeeeee.......
.ewwwwwwwegggg..
.ewkwwwkweggyggg
.ewwwwwwweggggg.
..eeeeeeeeeeee..
.....dd...dd....`)];
const LOW = [sprite(`
..rrrr..
.rrmrrr.
.rrrrrr.
eeeeeeee
edddddde
eeeeeeee`), sprite(`
.vvvvvvvvvvvv.
vviivvvvvviivv
vviivvyyvviivv
vvvvvvyyvvvvvv
vvkkvvvvvvkkvv
vkkkkvvvvkkkkv
vkkkkvvvvkkkkv
vvkkvvvvvvkkvv
vvvvvvvvvvvvvv
.vvv......vvv.`), sprite(`
..ee..
..ee..
bbbbbb
bsbbbb
bsbbbb
bbbbbb
bbbbbb
bsbbbb
bsbbbb
bbbbbb
eeeeee`)];
const FLY = [sprite(`
eeeee....eeeee
..e........e..
.oooooooooooo.
oowwkkoowwkkoo
.oooooooooooo.
...yy....yy...`), sprite(`
.eee......eee.
..e........e..
.oooooooooooo.
oowwkkoowwkkoo
.oooooooooooo.
...yy....yy...`)];

export const info = { id: "runner", title: "Robo Dash", help: "Jump with A or up. Duck with down.", blurb: "Leap the junk, duck the drones" };
export function create(rand) {
  const it = { score: 0, over: false, y: GROUND, vy: 0, duck: false, speed: 3, far: 0, gap: 160, things: [], tick: 0 };
  const box = () => (it.duck ? { x: 45, y: it.y - 12, w: 26, h: 12 } : { x: 47, y: it.y - 33, w: 15, h: 33 });
  const add = () => {
    const fly = it.far > 1500 && rand() < 0.28;
    if (fly) it.things.push({ fly, art: 0, x: W + 10, y: GROUND - 34, w: 28, h: 12 });
    else {
      const art = Math.floor(rand() * LOW.length), many = art === 0 && it.speed > 4 && rand() < 0.5 ? 2 : 1, size = 2;
      for (let i = 0; i < many; i++) it.things.push({ fly, art, x: W + 10 + i * LOW[art].w * size, y: GROUND - LOW[art].h * size, w: LOW[art].w * size, h: LOW[art].h * size });
    }
    it.gap = it.speed * (54 + rand() * 45) + 40;
  };
  it.update = ({ held, hits }, sound) => {
    it.tick++;
    const air = it.y < GROUND, up = hits.has("a") || hits.has("up");
    if (up && !air) { it.vy = -6.6; sound("jump"); }
    it.duck = held.has("down") && !air && it.vy >= 0;
    it.vy += held.has("down") ? 0.9 : held.has("a") || held.has("up") ? 0.32 : 0.5;
    it.y = Math.min(GROUND, it.y + it.vy);
    if (it.y === GROUND) it.vy = 0;
    it.far += it.speed;
    it.speed = Math.min(7.5, 3 + it.far / 9000);
    it.score = Math.floor(it.far / 10);
    if (it.score && it.score % 500 === 0 && it.score !== it.cheer) { it.cheer = it.score; sound("power"); }
    it.gap -= it.speed;
    if (it.gap <= 0) add();
    for (const t of it.things) t.x -= it.speed + (t.fly ? 0.6 : 0);
    it.things = it.things.filter((t) => t.x > -60);
    const me = box();
    if (it.things.some((t) => hit(me, { x: t.x + 3, y: t.y + 3, w: t.w - 6, h: t.h - 4 }))) { it.over = true; sound("boom"); }
  };
  it.draw = (g) => {
    const night = Math.floor(it.score / 700) % 2;
    sky(g, night ? [C.ink, C.ink, C.night, C.dusk, C.purple] : [C.night, C.dusk, C.purple, C.violet, C.lilac]);
    g.fillStyle = night ? C.white : C.gold; g.fillRect(236, 34, 24, 24); g.fillRect(232, 38, 32, 16); g.fillRect(240, 30, 16, 32);
    for (const [slow, colour, high, step] of [[0.15, C.dusk, 74, 46], [0.4, C.night, 44, 34]]) {
      const from = Math.floor((it.far * slow) / step);
      for (let i = 0; i < W / step + 2; i++) { const n = from + i, tall = high + ((n * 37) % 5) * 9, x = Math.round(n * step - it.far * slow); g.fillStyle = colour; g.fillRect(x, GROUND - tall, step - 4, tall); g.fillStyle = C.gold; for (let k = 0; k < 6; k++) if ((n * 13 + k * 7) % 4 === 0) g.fillRect(x + 6 + (k % 2) * 14, GROUND - tall + 8 + Math.floor(k / 2) * 14, 4, 4); }
    }
    g.fillStyle = C.ink; g.fillRect(0, GROUND, W, H - GROUND); g.fillStyle = C.green; g.fillRect(0, GROUND, W, 3); g.fillStyle = C.forest;
    for (let x = -(it.far % 32); x < W; x += 32) { g.fillRect(Math.round(x), GROUND + 9, 14, 2); g.fillRect(Math.round(x) + 18, GROUND + 20, 8, 2); }
    for (const t of it.things) stamp(g, t.fly ? FLY[(it.tick >> 2) & 1] : LOW[t.art], t.x, t.y, { size: 2 });
    const step = (it.tick >> 2) & 1, art = it.duck ? DUCK[step] : it.y < GROUND ? JUMP : RUN[step];
    stamp(g, art, 42, it.y - art.h * 2, { size: 2 });
  };
  it.bot = () => {
    const next = it.things.find((t) => t.x + t.w > 44);
    if (!next) return { held: [], hits: [] };
    const near = next.x - 62;
    if (next.fly) return near < it.speed * 6 ? { held: ["down"], hits: [] } : { held: [], hits: [] };
    return { held: it.vy < 0 && near > -20 ? ["a"] : [], hits: near < it.speed * 9 + 4 && it.y >= GROUND ? ["a"] : [] };
  };
  return it;
}
