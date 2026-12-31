import assert from "node:assert/strict";
import test from "node:test";
import { allTargets, evaluate } from "../lib/growth/cost";
import { infusionPower } from "../lib/growth/effect-power";
import { gradeRates, typeRates } from "../lib/growth/infusion";
import { normalizeMarket } from "../lib/growth/market";
import { optionsOf, rarest } from "../lib/growth/options";
import { bestValue, stagesAhead, stagesTo } from "../lib/growth/route";
import { polishAt, polishEnd, polishItems } from "../lib/growth/polish-stages";
import { polishOdds } from "../lib/growth/polish";
import { candidates, estimate } from "../lib/growth/power";
import { initialRefining } from "../lib/growth/refine";
import { tunedLines } from "../lib/growth/tune";
import { support } from "./support-profile";

const near = (a: number, b: number, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, a + " vs " + b);
const market = { ...normalizeMarket(), prices: { "장신구 마력핵": 300, "보구 마력핵": 800 } };
const priced = (p: ReturnType<typeof support>, id: string, settings = initialRefining) =>
  allTargets(p, market, candidates(p).find(r => r.id === id)!, false, {}, settings);

test("목표마다 확률과 평균 상승은 세 줄의 모든 순서를 직접 센 값과 같다", () => {
  const p = support(), { goals, worth, now, stages } = optionsOf(p, 35)!;
  const lines = typeRates.flatMap((t, kind) => gradeRates.map((g, grade) => ({ chance: t * g, value: worth[kind]?.[grade] ?? 0 })));
  const seen = [...goals.flat(), ...stages].map(goal => ({ goal, chance: 0, sum: 0 }));
  for (const a of lines) for (const b of lines) for (const c of lines) {
    const value = a.value + b.value + c.value, chance = a.chance * b.chance * c.chance;
    for (const x of seen) if (value >= x.goal.least - 1e-6) { x.chance += chance; x.sum += chance * value; }
  }
  for (const { goal, chance, sum } of seen) {
    near(goal.chance, chance, 1e-12);
    near(goal.mean, sum / chance, 1e-6);
    // The average lines are worth what the average roll is.
    near(goal.mix.reduce((n, grades, kind) => n + grades.reduce((m, x, grade) => m + x * worth[kind][grade], 0), 0), goal.mean, 1e-6);
  }
  assert.ok(now > 0);
});

test("단계는 지금보다 좋은 것부터 드문 순이고, 이미 넘은 목표와 너무 드문 목표는 빠진다", () => {
  const { goals, now, stages } = optionsOf(support(), 35)!;
  assert.equal(stages[0].lines, 0);
  stages.slice(1).forEach((x, i) => { assert.ok(x.chance < stages[i].chance); assert.ok(x.mean > stages[i].mean); });
  for (const goal of goals.flat()) {
    if (goal.least <= now) assert.equal(goal.stage, 0);
    if (goal.stage) { assert.equal(stages[goal.stage - 1].chance, goal.chance); assert.ok(goal.chance >= 1 / rarest); }
  }
  assert.equal(goals[3][2].stage, 0);
});

test("옵션의 상승량은 평균 상승과 맞고, 위상과 함께 담으면 오른 위상으로 계산한다", () => {
  const p = support(), { now, stages } = optionsOf(p, 6)!, rows = priced(p, "option-6");
  assert.equal(rows.length, stages.length);
  rows.forEach((r, i) => near(r.gain, stages[i].mean - now, .1));
  const option = rows.at(-1)!, phase = priced(p, "phase-6").at(-1)!;
  // Three lines are worth more at phase 11 than at phase 3.
  assert.ok(estimate(p, [option, phase]).gain > option.gain + phase.gain + 1);
  const gear = p.gear.find(g => g.id === 6)!, power = infusionPower(p, 6)!;
  near(estimate(p, [phase]).gain, power({ phase: 11, effects: gear.effects! }), .02);
});

test("옵션 비용은 평균 횟수만큼의 마력핵과 골드이고, 가진 마력핵은 먼저 쓴다", () => {
  const p = support(), { stages } = optionsOf(p, 35)!, [row] = priced(p, "option-35");
  const tries = 1 / stages[0].chance;
  near(row.gold!, tries * (3000 + 10 * 800), 1);
  const held = priced(p, "option-35", { ...initialRefining, stock: { "보구 마력핵": 1e9 } })[0];
  near(held.gold!, tries * 3000, 1);
  near(held.value!, row.value!, 1);
});

test("옵션은 한 번에 고르는 목표라 계획에서 한 걸음이고, 순위에는 비용이 확 달라지는 것만 나온다", () => {
  const p = support(), rows = priced(p, "option-7");
  assert.deepEqual(stagesTo(rows, rows.at(-1)!), [rows.at(-1)]);
  const ahead = stagesAhead(p, [rows], []).map(l => l.row);
  assert.ok(ahead.length > 1 && ahead.length < rows.length);
  assert.equal(ahead[0].to, 1);
  ahead.slice(1).forEach((r, i) => assert.equal(r.from, ahead[i].to));
});

test("고대가 아닌 장비는 5단계 다음에 윗등급 0단계가 이어진다", () => {
  const gear = { id: 7, grade: "영웅", level: 1750, polish: 5 };
  assert.equal(polishEnd(gear), 11);
  const zero = polishAt(gear, 6);
  assert.deepEqual([zero.grade, zero.polish, zero.level], ["전설", 0, 1750]);
  assert.deepEqual(zero.stats, polishAt(gear, 5).stats);
  assert.equal(polishAt(gear, 11).level, 1775);
  assert.ok(polishAt(gear, 7).stats![1] > zero.stats![1] || polishAt(gear, 7).stats![0] > zero.stats![0]);
  assert.deepEqual(polishItems(gear, 8), [{ grade: "전설", fed: 2, worn: 1 }]);
  assert.equal(polishEnd({ ...gear, grade: "고대", level: 1825 }), 5);
  // An item off the usual levels has no such successor.
  assert.equal(polishEnd({ ...gear, level: 1740 }), 5);
});

test("윗등급으로 가는 연마는 능력치 그대로 장비 한 개, 고대부터는 세 배 비용이다", () => {
  const p = support();
  p.gear.find(g => g.id === 5)!.grade = "유물";
  Object.assign(p.gear.find(g => g.id === 5)!, { level: 1795, polish: 4 });
  const rows = priced(p, "polish-5"), at = (to: number) => rows.find(r => r.to === to)!;
  assert.equal(at(6).gain, at(5).gain);
  assert.deepEqual([at(5).gold, at(6).gold, at(7).gold], [1500, 1500, 6000]);
  assert.deepEqual([at(5).items, at(6).items, at(7).items], [1, 2, 3]);
  assert.equal(at(5).efficiency, null);
});

test("연마 옵션은 지금보다 좋아질 때까지의 조율석을 세고, 자동 추천에는 들어가지 않는다", () => {
  const p = support(), gear = p.gear.find(g => g.id === 6)!;
  Object.assign(gear, { grade: "고대", level: 1805, polish: 1, polished: [{ name: "최대 마나", value: 3 }] });
  const [line] = tunedLines(p, 6);
  assert.equal(line.line, 1);
  assert.ok(line.gain > 0);
  // Every value of the three useful effects (5 + 8 + 12%) beats mana. Afterwards the odds are those of one target with that chance.
  near(line.stones, polishOdds(.25, 1, true, false, false, 0).stones, 1e-6);
  // At its best and locked, there is nothing left to change.
  gear.polished = [{ name: "무기 공격력", value: .3 }];
  assert.deepEqual(tunedLines({ ...p }, 6), []);
  gear.polished = [{ name: "최대 마나", value: 3 }];
  const q = { ...p }, row = evaluate(q, market, candidates(q).find(r => r.id === "tune-6")!, false);
  near(row.items!, line.stones);
  assert.equal(row.gold, Math.round(line.stones * 300));
  assert.equal(row.efficiency, null);
  assert.deepEqual(bestValue([{ row, members: [row] }]), []);
});
