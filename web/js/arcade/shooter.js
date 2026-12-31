import { C, H, W, clamp, hit, sprite, stamp, write } from "./engine.js";

const SHIP = sprite(`
gg...............
lgg....ee........
.lgggggeeee......
yolgggggssweee...
oyollggggggggwwww
yolgggggggggeee..
.lgggppppee......
lgg....ee........
gg...............`);
const DART = sprite(`
......rrr
...rrrmm.
.rrrwwrr.
rrrrkwrrr
.rrrwwrr.
...rrrmm.
......rrr`), WAVER = sprite(`
...vvvv...
..viiiiv..
.viwwwwiv.
vviwkkwivv
vviwkkwivv
.viwwwwiv.
..viiiiv..
.v..vv..v.
v...vv...v`), GUNNER = sprite(`
....oooooo..
..ooyyyyooo.
eeeoyyyyyooo
eeeooooooooo
..ooyyyyooo.
....oooooo..`), POD = sprite(`
.gggggg.
glllllwg
glwwwwlg
glwlllwg
glwwwwlg
glwllllg
glwllllg
.gggggg.`);
const BOSS = sprite(`
............eeeeeeee....
.........eeeddddddddee..
......eeedddddppppdddde.
....eedddddppppiiiippdde
..eedddddpppiiiiiiiippde
eeddddddppiirrrrrriippde
rredddddpiirrwwwwrriipde
rredddddpiirwwkkwwriipde
rredddddpiirwwkkwwriipde
rredddddpiirrwwwwrriipde
eeddddddppiirrrrrriippde
..eedddddpppiiiiiiiippde
....eedddddppppiiiippdde
......eeedddddppppdddde.
.........eeeddddddddee..
............eeeeeeee....`);
const KINDS = { dart: { art: DART, hp: 1, points: 50 }, waver: { art: WAVER, hp: 2, points: 80 }, gunner: { art: GUNNER, hp: 3, points: 120 } };
const TOP = 14, SHIP_W = 34, SHIP_H = 18;

export const info = { id: "shooter", title: "Nebula Run", help: "Hold A to fire. B sets off a bomb. Collect green pods.", blurb: "Blast through the cavern" };
export function create(rand) {
  const it = { score: 0, over: false, x: 40, y: 110, lives: 3, power: 1, bombs: 2, safe: 90, tick: 0, far: 0, cool: 0, shots: [], foes: [], bullets: [], pods: [], sparks: [], kills: 0, boss: null, bosses: 0, wave: 60, white: 0 };
  const stars = Array.from({ length: 46 }, () => ({ x: rand() * W, y: TOP + rand() * (H - TOP), z: 1 + Math.floor(rand() * 3) }));
  const roof = (x) => { const n = Math.floor((x + it.far) / 16); return it.far < 700 ? 0 : 6 + Math.round((Math.sin(n * 0.35) + Math.sin(n * 0.13 + 2)) * 5 + 8) * 1; };
  const ground = (x) => { const n = Math.floor((x + it.far) / 16); return it.far < 700 ? 0 : 6 + Math.round((Math.sin(n * 0.29 + 1) + Math.sin(n * 0.17)) * 5 + 8) * 1; };
  const bang = (x, y, many = 10, tone = C.gold) => { for (let i = 0; i < many; i++) it.sparks.push({ x, y, dx: (rand() - 0.5) * 4, dy: (rand() - 0.5) * 4, life: 12 + rand() * 16, tone }); };
  const kill = (foe, sound) => {
    foe.dead = true; it.score += KINDS[foe.kind].points; it.kills++; sound("boom"); bang(foe.x + foe.w / 2, foe.y + foe.h / 2);
    if (it.kills % 7 === 0) it.pods.push({ x: foe.x, y: clamp(foe.y, 40, 190), w: 16, h: 16 });
  };
  const lose = (sound) => {
    if (it.safe) return;
    sound("boom"); bang(it.x + 17, it.y + 9, 26, C.lime); it.lives--; it.power = Math.max(1, it.power - 1); it.safe = 130; it.bullets = [];
    if (!it.lives) { it.over = true; sound("over"); } else Object.assign(it, { x: 40, y: 110 });
  };
  const aim = (from, speed) => { const dx = it.x + 17 - from.x, dy = it.y + 9 - from.y, far = Math.hypot(dx, dy) || 1; it.bullets.push({ x: from.x, y: from.y, dx: (dx / far) * speed, dy: (dy / far) * speed, w: 4, h: 4 }); };
  const wave = () => {
    const kind = it.far < 500 ? "dart" : ["dart", "waver", "gunner"][Math.floor(rand() * 3)], many = kind === "gunner" ? 2 : 4 + Math.min(3, it.bosses), y = 50 + rand() * 120, art = KINDS[kind].art;
    for (let i = 0; i < many; i++) it.foes.push({ kind, x: W + 10 + i * 26, y: kind === "gunner" ? 50 + rand() * 120 : y, home: y, w: art.w * 2, h: art.h * 2, hp: KINDS[kind].hp, age: i * 8 });
    it.wave = Math.max(52, 120 - it.bosses * 12 - it.far / 400);
  };
  it.update = ({ held, hits }, sound) => {
    it.tick++; it.far += 1.4; it.safe = Math.max(0, it.safe - 1); it.white = Math.max(0, it.white - 1);
    it.x = clamp(it.x + (held.has("right") - held.has("left")) * 2.4, 4, W - 90); it.y = clamp(it.y + (held.has("down") - held.has("up")) * 2.4, TOP, H - SHIP_H);
    const me = { x: it.x + 4, y: it.y + 4, w: SHIP_W - 9, h: SHIP_H - 8 };
    it.cool = Math.max(0, it.cool - 1);
    if (held.has("a") && !it.cool) {
      it.cool = 9; sound("shot"); const shot = (dy, sy = 8) => it.shots.push({ x: it.x + 32, y: it.y + sy, dx: 7, dy, w: 9, h: 2 });
      if (it.power === 1) shot(0); else { shot(0, 4); shot(0, 13); }
      if (it.power > 2) { shot(-1.6); shot(1.6); }
    }
    if (hits.has("b") && it.bombs) { it.bombs--; it.white = 8; sound("boom"); it.bullets = []; it.foes.filter((f) => f.x < W).forEach((f) => kill(f, sound)); if (it.boss) it.boss.hp -= 12; }
    for (const s of it.shots) { s.x += s.dx; s.y += s.dy; if (s.y < TOP + roof(s.x) || s.y > H - ground(s.x)) s.dead = true; }
    if (!it.boss && --it.wave <= 0) wave();
    if (!it.boss && it.far > 2400 * (it.bosses + 1)) { it.boss = { x: W + 20, y: 88, w: 72, h: 48, hp: 46 + it.bosses * 22, age: 0 }; it.foes = []; }
    for (const f of it.foes) {
      f.age++; f.x -= f.kind === "gunner" ? 1.1 : f.kind === "waver" ? 1.7 : 2.5;
      if (f.kind === "waver") f.y = f.home + Math.sin(f.age / 16) * 32;
      if (f.kind === "gunner" && f.age % 80 === 40 && f.x < W && f.x > it.x) aim({ x: f.x, y: f.y + 6 }, 2.1 + it.bosses * 0.25);
      for (const s of it.shots) if (!s.dead && !f.dead && hit(s, f)) { s.dead = true; if (--f.hp <= 0) kill(f, sound); else { f.hurt = 3; sound("bounce"); } }
      if (f.hurt) f.hurt--;
      if (!f.dead && hit(me, { x: f.x + 3, y: f.y + 3, w: f.w - 6, h: f.h - 6 })) { if (!it.safe) f.dead = true; lose(sound); }
    }
    const b = it.boss;
    if (b) {
      b.age++; b.x = Math.max(W - 84, b.x - 1.2); b.y = 96 + Math.sin(b.age / 46) * 52; if (b.hurt) b.hurt--;
      if (b.x <= W - 84 && b.age % 46 === 0) aim({ x: b.x, y: b.y + 24 }, 2.4);
      if (b.age % 130 === 0) for (const dy of [-1.3, -0.6, 0.6, 1.3]) it.bullets.push({ x: b.x, y: b.y + 24, dx: -2, dy, w: 4, h: 4 });
      const eye = { x: b.x + 24, y: b.y + 14, w: 44, h: 20 };
      for (const s of it.shots) if (!s.dead && hit(s, b)) { if (hit({ ...s, w: 14 }, eye) || s.x > b.x + 10) { b.hp--; b.hurt = 3; } s.dead = true; }
      if (hit(me, b)) lose(sound);
      if (b.hp <= 0) { it.score += 1500 + it.bosses * 500; it.bosses++; it.boss = null; it.bullets = []; it.white = 10; it.wave = 90; for (let i = 0; i < 4; i++) bang(b.x + rand() * 70, b.y + rand() * 46, 16, C.orange); it.pods.push({ x: b.x, y: b.y + 16, w: 16, h: 16 }); sound("power"); }
    }
    for (const s of it.bullets) { s.x += s.dx; s.y += s.dy; if (hit(me, s)) { s.dead = true; lose(sound); } }
    for (const p of it.pods) { p.x -= 1; if (hit(me, p)) { p.dead = true; sound("power"); it.score += 100; if (it.power < 3) it.power++; else if (it.bombs < 5) it.bombs++; } }
    if (it.y < TOP + roof(it.x + 17) - 3 || it.y + SHIP_H > H - ground(it.x + 17) + 3) lose(sound);
    for (const s of it.sparks) { s.x += s.dx; s.y += s.dy; s.life--; }
    const on = (o) => !o.dead && o.x > -60 && o.x < W + 260 && o.y > -30 && o.y < H + 30;
    it.shots = it.shots.filter((s) => on(s) && s.x < W); it.foes = it.foes.filter(on); it.bullets = it.bullets.filter(on); it.pods = it.pods.filter(on); it.sparks = it.sparks.filter((s) => s.life > 0);
  };
  it.draw = (g) => {
    g.fillStyle = it.white > 4 ? C.lilac : C.ink; g.fillRect(0, 0, W, H);
    for (const s of stars) { g.fillStyle = [C.purple, C.lilac, C.white][s.z - 1]; g.fillRect(Math.round((((s.x - it.far * s.z * 0.4) % W) + W) % W), Math.round(s.y), s.z > 2 ? 2 : 1, s.z > 2 ? 2 : 1); }
    if (it.far >= 640) for (let x = -Math.round(it.far % 16); x < W; x += 16) { const up = roof(x + 1), down = ground(x + 1); g.fillStyle = C.purple; g.fillRect(x, TOP, 16, up); g.fillRect(x, H - down, 16, down); g.fillStyle = C.violet; g.fillRect(x, TOP + up - 3, 16, 3); g.fillRect(x, H - down, 16, 3); g.fillStyle = C.dusk; g.fillRect(x + 4, TOP + 2, 6, 3); g.fillRect(x + 8, H - 6, 5, 3); }
    for (const p of it.pods) stamp(g, POD, p.x, p.y, { size: 2 });
    for (const f of it.foes) stamp(g, KINDS[f.kind].art, f.x, f.y, { size: 2, flash: f.hurt ? C.white : "" });
    if (it.boss) { stamp(g, BOSS, it.boss.x, it.boss.y, { size: 3, flash: it.boss.hurt === 2 ? C.white : "" }); g.fillStyle = C.steel; g.fillRect(110, 18, 100, 4); g.fillStyle = C.red; g.fillRect(110, 18, Math.max(0, Math.round((it.boss.hp / (46 + it.bosses * 22)) * 100)), 4); }
    g.fillStyle = C.lime; for (const s of it.shots) g.fillRect(Math.round(s.x), Math.round(s.y), s.w, s.h);
    for (const s of it.bullets) { g.fillStyle = it.tick % 8 < 4 ? C.rose : C.gold; g.fillRect(Math.round(s.x), Math.round(s.y), 4, 4); }
    for (const s of it.sparks) { g.fillStyle = s.life > 10 ? C.white : s.tone; g.fillRect(Math.round(s.x), Math.round(s.y), 3, 3); }
    if (!it.over && it.safe % 8 < 5) { stamp(g, SHIP, it.x, it.y, { size: 2 }); g.fillStyle = it.tick % 4 < 2 ? C.gold : C.orange; g.fillRect(Math.round(it.x) - 6, Math.round(it.y) + 7, 6, 4); }
    g.fillStyle = C.ink; g.fillRect(0, 0, W, TOP); for (let i = 0; i < it.lives; i++) { g.fillStyle = C.green; g.fillRect(218 + i * 9, 5, 6, 4); g.fillRect(222 + i * 9, 6, 4, 2); } write(g, `Bombs ${it.bombs}`, 258, 5, C.gold);
  };
  it.bot = () => {
    const held = ["a"], me = { x: it.x + 17, y: it.y + 9 }, near = [...it.bullets, ...it.foes].filter((o) => o.x > it.x - 10 && o.x < it.x + 90 && Math.abs(o.y + o.h / 2 - me.y) < 22 + o.h / 2), top = TOP + roof(it.x + 34) + 12, low = H - ground(it.x + 34) - 12;
    let want = me.y;
    if (near.length) { const o = near.sort((a, b) => a.x - b.x)[0]; want = o.y + o.h / 2 > me.y ? me.y - 30 : me.y + 30; if (want < top + 9) want = me.y + 40; if (want > low - 9) want = me.y - 40; }
    else { const goal = it.pods[0] ?? it.boss ?? it.foes.filter((f) => f.x > it.x + 60).sort((a, b) => a.x - b.x)[0]; want = goal ? goal.y + goal.h / 2 : 120; }
    want = clamp(want, top + 9, low - 9);
    if (want < me.y - 3) held.push("up"); if (want > me.y + 3) held.push("down");
    return { held, hits: near.length > 3 ? ["b"] : [] };
  };
  return it;
}
