import { strict as assert } from "node:assert";
import { test } from "node:test";
import { landAt, landTime, lastCut, rewindAt, runAt, shakeAt, viewAt } from "../lib/growth/power-run";
import { allCuts } from "../lib/growth/thresholds";

test("the run ends at the last score and hits it at speed", () => {
  assert.equal(lastCut, Math.max(...allCuts.map(t => t.cut)));
  for (const curve of [runAt, landAt, rewindAt]) {
    assert.equal(curve(0), 0);
    assert.equal(curve(1), 1);
    for (let i = 0; i < 20; i++) assert.ok(curve((i + 1) / 20) >= curve(i / 20));
  }
  assert.ok(runAt(1) - runAt(.95) > runAt(.55) - runAt(.5), "fastest at the hit");
  assert.ok(landAt(1) - landAt(.95) < .001, "soft at the place of the character");
});

test("the shake starts hard and is gone when its time is up", () => {
  const size = (t: number) => Math.hypot(shakeAt(t, .7).x, shakeAt(t, .7).y);
  const most = (from: number) => Math.max(...Array.from({ length: 10 }, (_, i) => size(from + i * .01)));
  assert.ok(most(0) > 12 && most(0) < 24);
  assert.ok(most(.3) < most(0) / 2);
  assert.equal(size(.7), 0);
  assert.equal(shakeAt(2, .7).back, 0);
});

test("the view keeps the runner in place and never leaves the line", () => {
  assert.equal(viewAt(100, 1000, 5000, .4), 0);
  assert.equal(viewAt(2000, 1000, 5000, .4), 1600);
  assert.equal(viewAt(4900, 1000, 5000, .4), 4000);
  assert.equal(viewAt(300, 1000, 800, .4), 0, "a line shorter than the screen stays");
});

test("a longer way takes longer, within limits", () => {
  assert.equal(landTime(100), 1300);
  assert.ok(landTime(5000) > landTime(2000));
  assert.equal(landTime(16_100), 2400);
});
