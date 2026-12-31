import { C, H, W, clamp, write } from "./engine.js";

const COLS = 10, ROWS = 18, S = 12, X = 100, Y = 12;
const SHAPES = [["1111"], ["11", "11"], ["010", "111"], ["011", "110"], ["110", "011"], ["100", "111"], ["001", "111"]].map((rows) => rows.map((r) => [...r].map(Number)));
const TONES = [[C.sky, C.blue], [C.lime, C.green], [C.lilac, C.violet], [C.rose, C.red], [C.gold, C.orange], [C.white, C.grey], [C.green, C.forest]];
const spin = (m, back) => (back ? m[0].map((_, i) => m.map((r) => r[r.length - 1 - i])) : m[0].map((_, i) => m.map((r) => r[i]).reverse()));

export const info = { id: "blocks", title: "Block Drop", help: "A and B turn. Up drops it. Down speeds up.", blurb: "Stack them, clear the rows" };
export function create(rand) {
  const it = { score: 0, over: false, rows: 0, grid: Array.from({ length: ROWS }, () => Array(COLS).fill(0)), bag: [], flash: [], wait: 0, fall: 0, slide: 0, plan: null };
  const draw7 = () => { if (!it.bag.length) { it.bag = SHAPES.map((_, i) => i); for (let i = 6; i; i--) { const j = Math.floor(rand() * (i + 1)); [it.bag[i], it.bag[j]] = [it.bag[j], it.bag[i]]; } } return it.bag.pop(); };
  const fits = (m, px, py, grid = it.grid) => m.every((r, j) => r.every((on, i) => !on || (px + i >= 0 && px + i < COLS && py + j < ROWS && (py + j < 0 || !grid[py + j][px + i]))));
  const fresh = () => { const kind = it.next ?? draw7(); it.next = draw7(); it.piece = { kind, m: SHAPES[kind], x: 3 + (SHAPES[kind][0].length === 2 ? 1 : 0), y: 0 }; it.plan = null; if (!fits(it.piece.m, it.piece.x, 0)) it.over = true; };
  const turn = (back) => { const m = spin(it.piece.m, back); for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, -1], [2, 0], [-2, 0]]) if (fits(m, it.piece.x + dx, it.piece.y + dy)) { Object.assign(it.piece, { m, x: it.piece.x + dx, y: it.piece.y + dy }); return true; } return false; };
  const floor = (p = it.piece, m = p.m, x = p.x) => { let y = p.y; while (fits(m, x, y + 1)) y++; return y; };
  const settle = (sound) => {
    const p = it.piece;
    p.m.forEach((r, j) => r.forEach((on, i) => { if (on && p.y + j >= 0) it.grid[p.y + j][p.x + i] = p.kind + 1; }));
    it.flash = it.grid.flatMap((r, j) => (r.every(Boolean) ? [j] : []));
    if (it.flash.length) { it.score += [0, 100, 250, 450, 800][it.flash.length] * (it.level() + 1); it.rows += it.flash.length; it.wait = 16; sound("line"); } else { sound("land"); fresh(); if (it.over) sound("over"); }
  };
  it.level = () => Math.floor(it.rows / 8);
  fresh();
  it.update = ({ held, hits }, sound) => {
    if (it.wait) { if (!--it.wait) { it.grid = it.grid.filter((_, j) => !it.flash.includes(j)); while (it.grid.length < ROWS) it.grid.unshift(Array(COLS).fill(0)); it.flash = []; fresh(); if (it.over) sound("over"); } return; }
    if ((hits.has("a") && turn(false)) || (hits.has("b") && turn(true))) sound("turn");
    const way = held.has("left") ? -1 : held.has("right") ? 1 : 0;
    it.slide = way ? it.slide + 1 : 0;
    if ((hits.has("left") || hits.has("right") || (it.slide > 11 && it.slide % 3 === 0)) && way && fits(it.piece.m, it.piece.x + way, it.piece.y)) { it.piece.x += way; sound("move"); }
    if (hits.has("up")) { const y = floor(); it.score += (y - it.piece.y) * 2; it.piece.y = y; it.fall = 0; return settle(sound); }
    it.fall += held.has("down") ? 12 : 1;
    if (it.fall >= Math.max(3, 40 - it.level() * 4)) { it.fall = 0; if (fits(it.piece.m, it.piece.x, it.piece.y + 1)) { it.piece.y++; if (held.has("down")) it.score++; } else settle(sound); }
  };
  const block = (g, x, y, kind, size = S) => { const [light, dark] = TONES[kind]; g.fillStyle = dark; g.fillRect(x, y, size - 1, size - 1); g.fillStyle = light; g.fillRect(x, y, size - 1, 2); g.fillRect(x, y, 2, size - 1); g.fillRect(x + 4, y + 4, size - 8, size - 8); };
  it.draw = (g) => {
    g.fillStyle = C.night; g.fillRect(0, 0, W, H); g.fillStyle = C.dusk;
    for (let y = 0; y < H; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < W; x += 16) g.fillRect(x, y, 4, 4);
    g.fillStyle = C.green; g.fillRect(X - 5, Y - 4, COLS * S + 9, ROWS * S + 8); g.fillStyle = C.ink; g.fillRect(X - 2, Y - 1, COLS * S + 3, ROWS * S + 2);
    it.grid.forEach((r, j) => r.forEach((v, i) => { if (v) block(g, X + i * S, Y + j * S, v - 1); }));
    if (it.wait) { g.fillStyle = it.wait % 6 < 3 ? C.white : C.lime; for (const j of it.flash) g.fillRect(X, Y + j * S, COLS * S - 1, S - 1); }
    else {
      const p = it.piece, ghost = floor(); g.fillStyle = C.steel;
      p.m.forEach((r, j) => r.forEach((on, i) => { if (on) { const x = X + (p.x + i) * S, y = Y + (ghost + j) * S; g.fillRect(x, y, S - 1, 1); g.fillRect(x, y + S - 2, S - 1, 1); g.fillRect(x, y, 1, S - 1); g.fillRect(x + S - 2, y, 1, S - 1); } }));
      p.m.forEach((r, j) => r.forEach((on, i) => { if (on) block(g, X + (p.x + i) * S, Y + (p.y + j) * S, p.kind); }));
    }
    g.fillStyle = C.ink; g.fillRect(240, 40, 62, 52); write(g, "Next", 246, 30, C.lilac, 1);
    SHAPES[it.next].forEach((r, j) => r.forEach((on, i) => { if (on) block(g, 271 - r.length * 6 + i * S, 54 + j * S, it.next); }));
    write(g, "Level", 246, 112, C.lilac); write(g, it.level() + 1, 246, 122, C.white, 2); write(g, "Rows", 246, 146, C.lilac); write(g, it.rows, 246, 156, C.white, 2);
  };
  it.bot = () => {
    if (it.wait) return { held: [], hits: [] };
    if (!it.plan) {
      let best = Infinity, m = it.piece.m;
      for (let t = 0; t < 4; t++) {
        for (let x = 0; x <= COLS - m[0].length; x++) {
          if (!fits(m, x, 0)) continue;
          const y = floor({ y: 0 }, m, x), grid = it.grid.map((r) => [...r]); m.forEach((r, j) => r.forEach((on, i) => { if (on) grid[y + j][x + i] = 1; }));
          const left = grid.filter((r) => !r.every(Boolean)), tall = Array.from({ length: COLS }, (_, i) => { const k = left.findIndex((r) => r[i]); return k < 0 ? 0 : left.length - k; });
          let holes = 0; for (let i = 0; i < COLS; i++) for (let j = left.length - tall[i]; j < left.length; j++) if (tall[i] && !left[j][i]) holes++;
          const cost = tall.reduce((a, b) => a + b, 0) * 0.51 + holes * 3.6 + tall.slice(1).reduce((a, v, i) => a + Math.abs(v - tall[i]), 0) * 0.18 - (ROWS - left.length) * 0.76 * 4;
          if (cost < best) { best = cost; it.plan = { t, x }; }
        }
        m = spin(m, false);
      }
      it.plan ??= { t: 0, x: it.piece.x };
    }
    if (it.plan.t > 0) { it.plan.t--; return { held: [], hits: ["a"] }; }
    const way = clamp(it.plan.x - it.piece.x, -1, 1);
    if (!way || it.piece.x === it.last) { it.last = null; return { held: [], hits: ["up"] }; }
    it.last = it.piece.x;
    return { held: [way < 0 ? "left" : "right"], hits: [way < 0 ? "left" : "right"] };
  };
  return it;
}
