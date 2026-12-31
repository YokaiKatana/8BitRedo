import { C, H, W, sprite, stamp } from "./engine.js";

const S = 16, COLS = 20, ROWS = 14, TOP = 16;
const PLUG = sprite(`
..y..y..
..y..y..
.rrrrrr.
.rmrrrr.
.rmrrrr.
..rrrr..
...ee...
...ee...`), BOLT = sprite(`
...yyy..
..yyy...
.yyy....
.yyyyyy.
...yyy..
..yyy...
.yy.....
.y......`);
const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export const info = { id: "snake", title: "Cable Snake", help: "Steer with the D-pad. Don't bite the cable.", blurb: "Eat plugs, grow a longer cable" };
export function create(rand) {
  const it = { score: 0, over: false, body: [[6, 7], [5, 7], [4, 7]], way: [1, 0], turns: [], grow: 0, tick: 0, bolt: null };
  const taken = (x, y) => it.body.some(([a, b]) => a === x && b === y);
  const place = () => { const free = []; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!taken(x, y) && !(it.food && it.food[0] === x && it.food[1] === y)) free.push([x, y]); return free[Math.floor(rand() * free.length)] ?? null; };
  it.food = place();
  it.update = ({ hits }, sound) => {
    for (const [name, way] of Object.entries(WAYS)) if (hits.has(name)) { const last = it.turns.at(-1) ?? it.way; if (it.turns.length < 3 && last[0] !== -way[0] && last[1] !== -way[1]) it.turns.push(way); else if (it.turns.length < 3 && (last[0] === 0) !== (way[0] === 0)) it.turns.push(way); }
    if (it.bolt && !--it.bolt.life) it.bolt = null;
    if (++it.tick % Math.max(4, 9 - Math.floor(it.body.length / 9))) return;
    it.way = it.turns.shift() ?? it.way;
    const x = it.body[0][0] + it.way[0], y = it.body[0][1] + it.way[1];
    if (!it.grow) it.body.pop(); else it.grow--;
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS || taken(x, y)) { it.over = true; it.body.unshift([x, y]); return sound("over"); }
    it.body.unshift([x, y]);
    if (it.food?.[0] === x && it.food[1] === y) { it.score += 10; it.grow += 2; sound("eat"); it.food = place(); if (!it.food) it.over = true; else if (it.score % 50 === 0) { const at = place(); if (at) it.bolt = { x: at[0], y: at[1], life: 420 }; } }
    if (it.bolt?.x === x && it.bolt.y === y) { it.score += 50; it.bolt = null; sound("power"); }
  };
  it.draw = (g) => {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { g.fillStyle = (x + y) % 2 ? C.night : C.dusk; g.fillRect(x * S, TOP + y * S, S, S); }
    g.fillStyle = C.ink; g.fillRect(0, 0, W, TOP); g.fillRect(0, TOP + ROWS * S, W, H);
    if (it.food) stamp(g, PLUG, it.food[0] * S, TOP + it.food[1] * S, { size: 2 });
    if (it.bolt && (it.bolt.life > 120 || it.bolt.life % 12 < 7)) stamp(g, BOLT, it.bolt.x * S, TOP + it.bolt.y * S, { size: 2 });
    it.body.forEach(([x, y], i) => {
      const px = x * S, py = TOP + y * S; g.fillStyle = C.forest; g.fillRect(px + 1, py + 1, 14, 14); g.fillStyle = i % 3 ? C.green : C.lime; g.fillRect(px + 3, py + 3, 10, 10);
      const next = it.body[i - 1]; if (next) { const dx = next[0] - x, dy = next[1] - y; g.fillStyle = C.green; g.fillRect(px + 5 + dx * 7, py + 5 + dy * 7, 6, 6); }
      if (!i) { const [dx, dy] = it.way; g.fillStyle = C.white; g.fillRect(px + 6 + dx * 3 - dy * 3, py + 6 + dy * 3 - dx * 3, 4, 4); g.fillRect(px + 6 + dx * 3 + dy * 3, py + 6 + dy * 3 + dx * 3, 4, 4); g.fillStyle = C.ink; g.fillRect(px + 7 + dx * 4 - dy * 3, py + 7 + dy * 4 - dx * 3, 2, 2); g.fillRect(px + 7 + dx * 4 + dy * 3, py + 7 + dy * 4 + dx * 3, 2, 2); }
    });
  };
  it.bot = () => {
    if (it.turns.length) return { held: [], hits: [] };
    const [x, y] = it.body[0], goal = it.bolt ? [it.bolt.x, it.bolt.y] : it.food ?? [0, 0], ok = (a, b) => a >= 0 && b >= 0 && a < COLS && b < ROWS && !taken(a, b);
    const room = (a, b) => { const seen = new Set([a + b * COLS]), list = [[a, b]]; while (list.length && seen.size < it.body.length + 12) { const [p, q] = list.pop(); for (const [dx, dy] of Object.values(WAYS)) { const k = p + dx + (q + dy) * COLS; if (ok(p + dx, q + dy) && !seen.has(k)) { seen.add(k); list.push([p + dx, q + dy]); } } } return seen.size; };
    const best = Object.entries(WAYS).filter(([, [dx, dy]]) => ok(x + dx, y + dy) && !(dx === -it.way[0] && dy === -it.way[1])).map(([name, [dx, dy]]) => [name, Math.abs(goal[0] - x - dx) + Math.abs(goal[1] - y - dy) - Math.min(room(x + dx, y + dy), it.body.length + 12) * 5]).sort((a, b) => a[1] - b[1])[0];
    return { held: [], hits: best && WAYS[best[0]] !== it.way ? [best[0]] : [] };
  };
  return it;
}
