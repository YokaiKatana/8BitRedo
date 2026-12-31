import assert from "node:assert/strict";
import test from "node:test";
import { C, W, H, dice, input, middle, sprite, wide } from "../js/arcade/engine.js";
import * as runner from "../js/arcade/runner.js";
import * as blocks from "../js/arcade/blocks.js";
import * as shooter from "../js/arcade/shooter.js";
import * as snake from "../js/arcade/snake.js";
import * as bricks from "../js/arcade/bricks.js";

const GAMES = { runner, blocks, shooter, snake, bricks }, canvas = () => ({ fillStyle: "", bad: 0, n: 0, fillRect(...a) { this.n++; if (a.some((v) => !Number.isFinite(v)) || typeof this.fillStyle !== "string") this.bad++; } });
const play = (make, seed, frames, how = (g) => input(g.bot().held, g.bot().hits)) => { const rand = dice(seed), g = make(rand), c = canvas(); let n = 0; while (!g.over && n < frames) { const { held, hits } = how(g, rand, n); g.update(input(held, hits), () => {}); if (n++ % 20 === 0) g.draw(c); } g.draw(c); assert.equal(c.bad, 0); return { g, n }; };

for (const [name, { create, info }] of Object.entries(GAMES)) test(`${name} can be played well, badly and at random`, () => {
  const good = [1, 2, 3, 4, 5].map((s) => play(create, s, 12000, (g) => g.bot())), idle = [1, 2].map((s) => play(create, s, 30000, () => ({ held: [], hits: [] })));
  console.log(`# ${name}: bot ${good.map((r) => `${r.g.score}/${r.n}`).join(" ")} | idle ${idle.map((r) => `${r.g.score}/${r.n}${r.g.over ? " over" : ""}`).join(" ")}`);
  assert(good.some((r) => r.g.score > Math.max(...idle.map((i) => i.g.score))), "playing beats not playing"); assert(name === "bricks" || idle.every((r) => r.g.over), "doing nothing loses");
  const keys = ["up", "down", "left", "right", "a", "b"]; for (let s = 10; s < 16; s++) play(create, s, 6000, (_, rand) => ({ held: keys.filter(() => rand() < 0.3), hits: keys.filter(() => rand() < 0.1) }));
  assert(info.title && info.help && info.blurb); assert(!/[^A-Za-z0-9 :.!,'?+/-]/.test(info.title));
});
test("same seed, same game", () => { const run = () => play(shooter.create, 7, 3000, (g) => g.bot()).g.score; assert.equal(run(), run()); });
test("the board never leaks and rows really clear", () => { const { g } = play(blocks.create, 3, 6000, (x) => x.bot()); assert(g.rows > 10); assert.equal(g.grid.length, 18); assert(g.grid.every((r) => r.length === 10 && (g.wait || !r.every(Boolean)))); });
test("writing fits and sprites are tidy", () => { assert(wide("A", 1) === 3); middle(canvas(), "Hello!", 5, C.white, 2); assert.equal(sprite("ab cd").h, 2); assert(W / H === 4 / 3); });
