import assert from "node:assert/strict";
import test from "node:test";
import { allTargets, evaluate } from "../lib/growth/cost";
import { infusionPower } from "../lib/growth/effect-power";
import { gradeRates, infusionTime, jointTries, optionChance, pressFee, typeRates } from "../lib/growth/infusion";
import { normalizeMarket } from "../lib/growth/market";
import { gradedText, optionsOf, rarest, shortLines, wantedLines } from "../lib/growth/options";
import { bestValue, stagesAhead, stagesTo } from "../lib/growth/route";
import { polishAt, polishEnd, polishItems } from "../lib/growth/polish-stages";
import { polishOdds } from "../lib/growth/polish";
import { candidates } from "../lib/growth/power";
import { initialRefining } from "../lib/growth/refine";
import { infusionStage, infusionTo, leadsTo } from "../lib/growth/stages";
import { tunedLines } from "../lib/growth/tune";
import { support } from "./support-profile";

const near = (a: number, b: number, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, a + " vs " + b);
const market = { ...normalizeMarket(), prices: { "장신구 마력핵": 300, "보구 마력핵": 800 } };
const priced = (p: ReturnType<typeof support>, id: string, settings = initialRefining) =>
  allTargets(p, market, candidates(p).find(r => r.id === id)!, false, {}, settings);

const each = typeRates.flatMap((t, kind) => gradeRates.map((g, grade) => ({ kind, grade, chance: t * g })));
const line = (kind: number, grade: number) => ({ kind, grade });
const rowsOf = (p: ReturnType<typeof support>, id: number, tos: number[], settings = initialRefining) => {
  const base = candidates(p).find(r => r.id === "phase-" + id)!;
  return tos.map(to => evaluate(p, market, { ...base, to }, false, undefined, settings));
};

test("고른 줄마다 확률과 평균은 세 줄의 모든 순서를 직접 센 값과 같다", () => {
  const p = support(), { goalOf, rankOf, worth } = optionsOf(p, 26)!;
  const value = (x: { kind: number; grade: number }) => worth[x.kind]?.[x.grade] ?? 0;
  // 위력 상 + 피해 최상, 피해 상 2줄 + 힘민지 하, 위력 최상 3줄
  const wanted = [[line(0, 3), line(1, 4)], [line(1, 3), line(1, 3), line(3, 1)], [line(0, 4), line(0, 4), line(0, 4)]];
  const seen = wanted.map(lines => ({ goal: goalOf(rankOf(lines)), least: lines.reduce((n, x) => n + value(x), 0), chance: 0, sum: 0 }));
  for (const a of each) for (const b of each) for (const c of each) {
    const sum = value(a) + value(b) + value(c), chance = a.chance * b.chance * c.chance;
    for (const x of seen) if (sum >= x.least - 1e-6) { x.chance += chance; x.sum += chance * sum; }
  }
  seen.forEach(({ goal, least, chance, sum }, i) => {
    assert.deepEqual([...goal.lines].sort((a, b) => a.kind - b.kind), wanted[i]);
    near(goal.least, least, 1e-6);
    near(goal.chance, chance, 1e-12);
    near(goal.mean, sum / chance, 1e-6);
    // The average lines are worth what the average roll is.
    near(goal.mix.reduce((n, grades, kind) => n + grades.reduce((m, x, grade) => m + x * worth[kind][grade], 0), 0), goal.mean, 1e-6);
  });
});

test("줄을 누른 순서는 상관없고, 지금 옵션보다 좋지 않으면 목표가 되지 않는다", () => {
  const p = support(), { rankOf, now, worth, goalOf } = optionsOf(p, 35)!;
  assert.equal(rankOf([line(0, 4), line(1, 3), line(2, 1)]), rankOf([line(2, 1), line(0, 4), line(1, 3)]));
  assert.ok(rankOf([line(0, 4), line(1, 3), line(2, 1)]) > 0);
  assert.ok(worth[1][1] < now);
  assert.equal(rankOf([line(1, 1)]), 0);
  assert.equal(rankOf(p.gear.find(g => g.id === 35)!.effects!), 0);
  assert.equal(rankOf([]), 0);
  // A higher number never asks for less.
  const ranks = [[line(0, 4)], [line(0, 4), line(1, 3)], [line(0, 4), line(0, 4)]].map(rankOf).filter(Boolean);
  ranks.slice(1).forEach((r, i) => { assert.ok(r > ranks[i]); assert.ok(goalOf(r).chance < goalOf(ranks[i]).chance); });
});

test("고른 옵션 이상이 나올 확률은 지금 옵션과 상관없고, 비용은 1회 비용에 횟수를 곱한 값이다", () => {
  const p = support(), { rankForComparison, rankOf, goalOf, worth, now } = optionsOf(p, 35)!;
  const value = (x: { kind: number; grade: number }) => worth[x.kind]?.[x.grade] ?? 0;
  // The first is worse than what is worn.
  for (const lines of [[line(0, 0)], [line(0, 3)], [line(1, 1), line(0, 3)], [line(1, 2), line(1, 0)]]) {
    const rank = rankForComparison(lines), goal = goalOf(rank), least = lines.reduce((n, x) => n + value(x), 0);
    let chance = 0, sum = 0;
    for (const a of each) for (const b of each) for (const c of each) {
      const total = value(a) + value(b) + value(c), n = a.chance * b.chance * c.chance;
      if (total >= least - 1e-9) { chance += n; sum += n * total; }
    }
    near(goal.chance, chance, 1e-9);
    near(goal.mean, sum / chance, 1e-6);
    // The lines themselves, each in its grade or a better one, are only some of the ways.
    assert.ok(goal.chance >= optionChance(lines) - 1e-12);
    const from = p.gear.find(g => g.id === 35)!.phase, [row] = rowsOf(p, 35, [infusionTo(from, rank)]);
    near(row.gold!, 1 / chance * (pressFee(true) + 10 * 800), 1);
    // Combat power is a product, so a large change is not quite the sum of its lines.
    near(row.gain, goal.mean - now, .1 + .01 * Math.abs(goal.mean - now));
  }
  assert.ok(value(line(0, 0)) < now && rankOf([line(0, 0)]) === 0 && rankForComparison([line(0, 0)]) > 0);
  assert.equal(rankForComparison([]), 0);
  assert.deepEqual([pressFee(false), pressFee(true)], [1000, 3000]);
});

test("위상과 옵션을 함께 노리는 횟수는 둘 중 늦게 끝나는 쪽이라 따로 더한 것보다 적다", () => {
  for (const [from, to, chance] of [[1, 5, 1 / 62], [0, 1, .2], [3, 3, .05], [5, 11, 1 / 3000], [0, 4, .01]]) {
    near(jointTries(from, to, chance), infusionTime(from, to, 0, chance).tries, 1e-6);
    near(jointTries(from, to), infusionTime(from, to, 0, 1, true).tries, 1e-6);
    const both = jointTries(from, to, chance), phase = jointTries(from, to);
    assert.ok(both >= Math.max(phase, 1 / chance) - 1e-9 && both <= phase + 1 / chance + 1e-9);
  }
  const p = support(), { rankOf, goalOf } = optionsOf(p, 6)!, rank = rankOf([line(0, 4), line(1, 3)]);
  const [phase, option, both] = rowsOf(p, 6, [infusionTo(8, 0), infusionTo(3, rank), infusionTo(8, rank)]);
  near(option.gold!, 1 / goalOf(rank).chance * (1000 + 10 * 300), 1);
  assert.ok(both.gold! > Math.max(phase.gold!, option.gold!) && both.gold! < phase.gold! + option.gold!);
  // Three lines are worth more at phase 8 than at phase 3.
  assert.ok(both.gain > phase.gain + option.gain + 1);
});

test("오르는 전투력은 고른 줄의 평균과 맞고, 옵션을 안 고르면 지금 옵션 그대로다", () => {
  const p = support(), { rankOf, goalOf, now } = optionsOf(p, 6)!, rank = rankOf([line(0, 4), line(1, 2)]);
  const [option, phase] = rowsOf(p, 6, [infusionTo(3, rank), 11]);
  near(option.gain, goalOf(rank).mean - now, .1);
  const gear = p.gear.find(g => g.id === 6)!;
  near(phase.gain, infusionPower(p, 6)!({ phase: 11, effects: gear.effects! }), .02);
});

test("가진 마력핵은 먼저 쓰고 누르는 골드는 그대로 든다", () => {
  const p = support(), { rankOf, goalOf } = optionsOf(p, 35)!, rank = rankOf([line(0, 4), line(1, 3)]), to = infusionTo(6, rank);
  const tries = 1 / goalOf(rank).chance, [row] = rowsOf(p, 35, [to]);
  near(row.gold!, tries * (3000 + 10 * 800), 1);
  const [held] = rowsOf(p, 35, [to], { ...initialRefining, stock: { "보구 마력핵": 1e9 } });
  near(held.gold!, tries * 3000, 1);
  near(held.value!, row.value!, 1);
  near(held.remaining!["보구 마력핵"], 1e9 - 10 * tries, 1);
});

test("계획이 고르는 단계는 위상을 하나 올리거나 옵션 기준을 높이고, 둘을 한꺼번에 하지 않는다", () => {
  const p = support();
  for (const id of [6, 7, 26, 35, 37]) {
    const { stages, goalOf } = optionsOf(p, id)!, rows = priced(p, "phase-" + id), from = p.gear.find(g => g.id === id)!.phase;
    assert.deepEqual(rows.map(r => r.to), stages);
    assert.equal(infusionStage(stages.at(-1)!).phase, 11);
    let last = from;
    rows.forEach((r, i) => {
      assert.ok(leadsTo("phase", last, r.to));
      const a = infusionStage(last), b = infusionStage(r.to);
      assert.ok(b.phase - a.phase === 1 && a.rank === b.rank || a.phase === b.phase && b.rank > a.rank);
      if (i) { assert.ok(r.gold! > rows[i - 1].gold!); assert.ok(r.gain > rows[i - 1].gain); }
      const { rank } = infusionStage(r.to);
      if (rank) assert.ok(goalOf(rank).chance >= 1 / rarest);
      last = r.to;
    });
  }
});

test("순위에는 위상이 오르거나 비용이 확 달라지는 단계만 나오고, 직접 고른 단계 뒤로는 그보다 나은 것만 잇는다", () => {
  const p = support(), rows = priced(p, "phase-7");
  const ahead = stagesAhead(p, [rows], []).map(l => l.row);
  assert.ok(ahead.length > 9 && ahead.length < rows.length);
  assert.equal(ahead[0].from, 1);
  for (const r of ahead) assert.ok(leadsTo("phase", r.from, r.to));
  // 위상 6 with better lines than the ladder asks for there.
  const { rankOf } = optionsOf(p, 7)!, [own] = rowsOf(p, 7, [infusionTo(6, rankOf([line(0, 4), line(0, 3)]))]);
  assert.ok(!rows.some(r => r.to === own.to));
  for (const { row } of stagesAhead(p, [rows], [own])) assert.ok(leadsTo("phase", own.to, row.to));
  assert.ok(stagesTo([...rows, own], own).every(r => r === own || leadsTo("phase", r.to, own.to)));
});

test("옵션을 줄로 적을 때 같은 것은 묶고 좋은 것부터 적는다", () => {
  const full = (...lines: ReturnType<typeof line>[]) => gradedText(wantedLines(lines));
  assert.equal(full(line(1, 1)), "옵션: 피해 하 × 1 급");
  assert.equal(full(line(1, 3), line(1, 3)), "옵션: 피해 상 × 2 급");
  assert.equal(full(line(1, 1), line(0, 3)), "옵션: 위력 상 + 피해 하 급");
  // The grades stay numbers, so a screen can colour them.
  assert.deepEqual(wantedLines([line(1, 1)]).filter(x => typeof x === "number"), [1]);
  const short = (...lines: ReturnType<typeof line>[]) => { const { word, grades } = shortLines(lines); return [word, gradedText(grades)]; };
  assert.deepEqual(short(line(1, 1), line(1, 3)), ["피해", "상+하 급"]);
  assert.deepEqual(short(line(1, 1), line(0, 3)), ["", "상+하 급"]);
  assert.deepEqual(short(line(1, 3), line(1, 3)), ["피해", "상 × 2 급"]);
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
