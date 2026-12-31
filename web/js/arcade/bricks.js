import { C, H, W, clamp, write } from "./engine.js";

const TOP = 16, BW = 32, BH = 12, BAT_Y = 220;
const TONES = [[C.rose, C.red], [C.gold, C.orange], [C.lime, C.green], [C.sky, C.blue], [C.lilac, C.violet], [C.white, C.grey]];
const WALLS = [["1111111111", "2222222222", "3333333333", "4444444444", "5555555555"], ["..111111..", ".12222221.", "1233333321", ".12222221.", "..111111.."], ["1.2.3.4.5.", ".1.2.3.4.5", "1.2.3.4.5.", ".1.2.3.4.5", "6666..6666"], ["6.111111.6", "6.1....1.6", "6.1.33.1.6", "6.1.33.1.6", "6.111111.6"]];

export const info = { id: "bricks", title: "Brick Buster", help: "Move with the D-pad or stick. A launches the ball.", blurb: "Bounce, smash, repeat" };
export function create(rand) {
  const it = { score: 0, over: false, x: 136, w: 48, lives: 3, wall: 0, balls: [], drops: [], bits: [], stretch: 0, tick: 0 };
  const build = () => { it.bricks = WALLS[it.wall % WALLS.length].flatMap((row, j) => [...row].flatMap((c, i) => (c === "." ? [] : [{ x: i * BW, y: TOP + 18 + j * BH, kind: c - 1, hp: c === "6" ? 2 : 1 }]))); };
  const serve = () => { it.balls = [{ x: 0, y: 0, dx: 0, dy: 0, stuck: true }]; it.stretch = 0; };
  build(); serve();
  const fast = () => Math.min(5, 2.7 + it.wall * 0.25 + it.tick / 9000);
  it.update = ({ held, hits, x }, sound) => {
    it.tick++; it.w = it.stretch ? 72 : 48; if (it.stretch) it.stretch--;
    it.x = clamp(it.x + (Math.abs(x) > 0.15 ? x * 5.5 : (held.has("right") - held.has("left")) * 4.6), 0, W - it.w);
    for (const b of it.balls) {
      if (b.stuck) { b.x = it.x + it.w / 2 - 3; b.y = BAT_Y - 7; if (hits.has("a") || hits.has("up")) { b.stuck = false; const a = (rand() - 0.5) * 0.9; b.dx = Math.sin(a) * fast(); b.dy = -Math.cos(a) * fast(); sound("jump"); } continue; }
      for (const [axis, d] of [["x", "dx"], ["y", "dy"]]) {
        b[axis] += b[d];
        const i = it.bricks.findIndex((k) => b.x < k.x + BW && b.x + 6 > k.x && b.y < k.y + BH && b.y + 6 > k.y);
        if (i >= 0) {
          const k = it.bricks[i]; b[axis] -= b[d]; b[d] *= -1; k.hurt = 4;
          if (--k.hp <= 0) { it.bricks.splice(i, 1); it.score += 10 + k.kind * 5; sound("brick"); for (let n = 0; n < 6; n++) it.bits.push({ x: k.x + 16, y: k.y + 6, dx: (rand() - 0.5) * 3, dy: -rand() * 2, life: 24, tone: TONES[k.kind][0] }); if (rand() < 0.11) it.drops.push({ x: k.x + 10, y: k.y, kind: rand() < 0.5 ? "wide" : "more" }); } else sound("bounce");
        }
      }
      if (b.x < 0 || b.x > W - 6) { b.x = clamp(b.x, 0, W - 6); b.dx *= -1; sound("bounce"); }
      if (b.y < TOP) { b.y = TOP; b.dy = Math.abs(b.dy); sound("bounce"); }
      if (b.dy > 0 && b.y + 6 >= BAT_Y && b.y < BAT_Y + 8 && b.x + 6 > it.x && b.x < it.x + it.w) { const a = clamp(((b.x + 3 - it.x) / it.w) * 2 - 1, -1, 1) * 1.05; b.dx = Math.sin(a) * fast(); b.dy = -Math.cos(a) * fast(); b.y = BAT_Y - 7; sound("bounce"); }
      if (!b.stuck && Math.abs(b.dy) < 0.5) b.dy = b.dy < 0 ? -0.6 : 0.6;
    }
    it.balls = it.balls.filter((b) => b.y < H);
    for (const d of it.drops) { d.y += 1.5; if (d.y > BAT_Y - 10 && d.y < BAT_Y + 8 && d.x + 14 > it.x && d.x < it.x + it.w) { d.gone = true; it.score += 25; sound("power"); if (d.kind === "wide") it.stretch = 900; else { const b = it.balls.find((o) => !o.stuck); if (b && it.balls.length < 5) it.balls.push({ ...b, dx: -b.dx || 1 }, { ...b, dy: -Math.abs(b.dy), dx: b.dx * 0.5 }); } } }
    it.drops = it.drops.filter((d) => !d.gone && d.y < H);
    for (const b of it.bits) { b.x += b.dx; b.y += b.dy += 0.14; b.life--; }
    it.bits = it.bits.filter((b) => b.life > 0);
    if (!it.bricks.length) { it.wall++; it.score += 250; it.drops = []; sound("line"); build(); serve(); }
    else if (!it.balls.length) { it.lives--; it.drops = []; sound(it.lives ? "boom" : "over"); if (it.lives) serve(); else it.over = true; }
  };
  it.draw = (g) => {
    g.fillStyle = C.night; g.fillRect(0, 0, W, H); g.fillStyle = C.dusk; for (let y = TOP; y < H; y += 24) for (let x = (y / 8) % 2 ? 0 : 12; x < W; x += 24) g.fillRect(x, y, 2, 2);
    g.fillStyle = C.ink; g.fillRect(0, 0, W, TOP);
    for (const k of it.bricks) { const [light, dark] = TONES[k.kind]; if (k.hurt) k.hurt--; g.fillStyle = k.hurt ? C.white : dark; g.fillRect(k.x, k.y, BW - 1, BH - 1); g.fillStyle = light; g.fillRect(k.x, k.y, BW - 1, 2); g.fillRect(k.x, k.y, 2, BH - 1); if (k.kind === 5 && k.hp < 2) { g.fillStyle = C.ink; g.fillRect(k.x + 12, k.y + 3, 2, 4); g.fillRect(k.x + 14, k.y + 6, 5, 2); } }
    for (const d of it.drops) { g.fillStyle = C.white; g.fillRect(d.x, Math.round(d.y), 14, 10); g.fillStyle = d.kind === "wide" ? C.blue : C.red; g.fillRect(d.x + 1, Math.round(d.y) + 1, 12, 8); write(g, d.kind === "wide" ? "W" : "+", d.x + 6, d.y + 3); }
    for (const b of it.bits) { g.fillStyle = b.tone; g.fillRect(Math.round(b.x), Math.round(b.y), 3, 3); }
    const x = Math.round(it.x); g.fillStyle = C.grey; g.fillRect(x, BAT_Y, it.w, 8); g.fillStyle = C.white; g.fillRect(x + 6, BAT_Y, it.w - 12, 2); g.fillStyle = C.green; g.fillRect(x, BAT_Y, 6, 8); g.fillRect(x + it.w - 6, BAT_Y, 6, 8);
    for (const b of it.balls) { g.fillStyle = C.white; g.fillRect(Math.round(b.x) + 1, Math.round(b.y), 4, 6); g.fillRect(Math.round(b.x), Math.round(b.y) + 1, 6, 4); }
    for (let i = 0; i < it.lives; i++) { g.fillStyle = C.green; g.fillRect(294 - i * 12, 6, 9, 4); }
  };
  it.bot = () => { const b = [...it.balls].sort((p, q) => q.y - p.y)[0]; if (!b) return { held: [], hits: [] }; const off = b.x + 3 - it.x - it.w / 2 + Math.sin(it.tick / 50) * 14; return { held: off > 5 ? ["right"] : off < -5 ? ["left"] : [], hits: b.stuck ? ["a"] : [] }; };
  return it;
}
