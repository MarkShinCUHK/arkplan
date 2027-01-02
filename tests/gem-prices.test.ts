import { strict as assert } from "node:assert";
import { test } from "node:test";
import { solveGems } from "../lib/growth/gem-prices";

test("a gem is combined only when the material costs less", () => {
  const solved = solveGems({ 7: 10, 8: 40, 9: 80 }, false);
  assert.deepEqual(solved[8].best, { cost: 30, method: "craft", parts: { 7: 3 }, direct: 40 });
  // Three level 8s made from nine level 7s cost 90, more than the level 9 itself.
  assert.equal(solved[9].best.method, "buy");
  assert.equal(solved[9].craftOnly, 90);
});

test("level 12 takes two of the level below, and a missing price is no free material", () => {
  assert.equal(solveGems({ 11: 100, 12: 250 }, false)[12].best.cost, 200);
  const none = solveGems({ 9: 50 }, false);
  assert.equal(none[9].craftOnly, null);
  assert.equal(Number.isFinite(none[8].best.cost), false);
});
