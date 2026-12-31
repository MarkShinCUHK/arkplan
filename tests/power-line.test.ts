import { strict as assert } from "node:assert";
import { test } from "node:test";
import { flagTiers, linePlace } from "../lib/growth/power-line";
import { allCuts, entries, rewardSteps } from "../lib/growth/thresholds";

test("첫 화면의 바는 실제 전투력에 비례한다", () => {
  assert.equal(linePlace(0), 0);
  assert.equal(linePlace(20000), 1);
  assert.ok(Math.abs(linePlace(8800) / linePlace(4400) - 2) < 1e-9);
  assert.ok(allCuts.every(t => linePlace(t.cut) < 1));
});

test("좁은 화면에서도 같은 높이의 점수는 서로 겹치지 않는다", () => {
  for (const width of [290, 347, 560]) for (const cuts of [entries, rewardSteps]) {
    const tiers = flagTiers(cuts, width), last = allCuts[allCuts.length - 1];
    const left = (i: number) => linePlace(cuts[i].cut) * width - (cuts[i] === last ? 39 : 0);
    const size = (i: number) => cuts[i].cut < 10000 ? 33 : 39;
    cuts.forEach((_, i) => cuts.forEach((_, j) => {
      if (j > i && tiers[i] <= tiers[j]) assert.ok(left(i) + size(i) <= left(j), cuts[i].cut + "/" + cuts[j].cut);
    }));
  }
});
