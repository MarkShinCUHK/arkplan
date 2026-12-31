import { strict as assert } from "node:assert";
import { test } from "node:test";
import { allTargets, type Comparison } from "../lib/growth/cost";
import { normalizeMarket } from "../lib/growth/market";
import { total } from "../lib/growth/plan";
import { candidates } from "../lib/growth/power";
import { bestValue, climb, cutsAround, freeCost, materialReach, nextStop, openRaids, planRoute, roomFor, valueRanks } from "../lib/growth/route";
import { allCuts, barCells, barPlace, entries, rewardSteps } from "../lib/growth/thresholds";
import type { Profile } from "../lib/growth/types";

const item = {
  grade: "전설", level: 1770, polish: 4, refine: 0, phase: 0, amplification: 0,
  icon: "", extraMain: 0, main: 0, attack: 0
};
const profile: Profile = {
  name: "테스트", server: "", job: "", style: "", portrait: "", power: 4777.65, role: "dealer", level: 1770,
  combat: { profileAttackPower: 500000, profileBaseAttackPower: 480000 },
  gear: [{ ...item, id: 0, attack: 110364 }, { ...item, id: 1, main: 153581 }],
  gems: [{ id: 0, level: 10, skill: "테스트", icon: "", source: "roster", socket: "피해", tradable: true }],
  engravings: [{ name: "원한", slot: 3, book: 3 }]
};
const groups = candidates(profile).map(r => allTargets(profile, normalizeMarket(), r, true));

test("다음 목표는 입장 컷이고 레이드가 모두 열리면 보상 단계가 된다", () => {
  assert.equal(nextStop(4920.87)?.label, "벨가르딘 마스터");
  assert.equal(nextStop(5700)?.label, "세르카 나이트메어");
  assert.equal(nextStop(8800)?.label, "보상 7단계");
  assert.equal(nextStop(16100), undefined);
  assert.deepEqual(openRaids(4920.87).map(r => r.name + " " + r.difficulty),
    ["세르카 마스터", "지평의 성당 마스터", "벨가르딘 하드"]);
  assert.deepEqual(openRaids(999), []);
});

test("눈금에는 지금 전투력 앞뒤의 컷이 순서대로 있고 끝에서도 개수가 줄지 않는다", () => {
  const around = cutsAround(4920.87).map(t => t.cut);
  assert.deepEqual(around, [4400, 4750, 5700, 6100, 6900, 7500]);
  assert.equal(cutsAround(20000).length, 6);
  assert.ok(cutsAround(500).every(t => t.cut > 500));
});

test("전투력 바에는 모든 입장 컷과 보상 구간이 낮은 순서로 한 번씩 있다", () => {
  assert.equal(allCuts.length, entries.length + rewardSteps.length);
  assert.ok(allCuts.every((t, i) => i === 0 || t.cut > allCuts[i - 1].cut));
});

test("바에서 컷은 같은 간격으로 놓이고 전투력이 오르면 뒤로 가지 않는다", () => {
  allCuts.forEach((t, i) => assert.ok(Math.abs(barPlace(t.cut) * barCells - (i + 1)) < .51));
  allCuts.slice(0, -1).forEach((t, i) => assert.ok(Math.abs(barPlace(t.cut) * barCells - (i + 1)) < 1e-9));
  for (let n = 0; n < 17000; n += 25) assert.ok(barPlace(n + 25) >= barPlace(n));
  assert.equal(barPlace(0), 0);
  assert.equal(barPlace(20000), 1);
});

test("가성비 순위에는 재료로 올리는 항목이 들어가지 않는다", () => {
  const row = (id: string, kind: Comparison["kind"], efficiency: number | null, gain = 1) =>
    ({ ...groups[0][0], id, kind, efficiency, gain });
  const ranks = valueRanks([row("a", "refine", 300), row("b", "slot", 1), row("c", "gem", 200), row("d", "book", null)]);
  assert.deepEqual([...ranks], [["c", 1], ["a", 2]]);
});

test("재료로 닿는 최대치는 상승량을 더하지 않고 함께 바꿔 다시 계산한다", () => {
  const reach = materialReach(profile, groups)!;
  assert.deepEqual(reach.rows.map(r => [r.id, r.to]), [["polish-0", 5], ["polish-1", 5], ["slot-0", 7]]);
  assert.equal(reach.power, total(profile, reach.rows).power);
  assert.equal(materialReach(profile, groups.filter(g => g[0].kind === "refine")), null);
});

test("순서대로 올린 전투력의 마지막 값은 계획 합계와 같다", () => {
  const rows = groups.map(g => g[0]);
  const steps = climb(profile, rows);
  assert.equal(steps.length, rows.length);
  assert.equal(steps.at(-1), total(profile, rows).power);
  assert.ok(steps.every((n, i) => i === 0 || n >= steps[i - 1]));
});

test("눈금자 이름은 같은 줄에서 겹치지 않고 다음 목표는 늘 이름이 나온다", () => {
  for (const gap of [10.5, 15, 28]) for (let now = 500; now <= 17000; now += 50) {
    const cuts = cutsAround(now), low = Math.min(cuts[0].cut, now), span = cuts[cuts.length - 1].cut - low;
    const place = (n: number) => (n - low) / span * 100;
    const shown = [...roomFor(cuts, place, gap, now)];
    for (const a of shown) for (const b of shown) {
      if (a !== b && a.kind === b.kind) assert.ok(Math.abs(place(a.cut) - place(b.cut)) >= gap);
    }
    const next = cuts.find(t => t.cut > now);
    if (next) assert.ok(shown.includes(next));
  }
});

test("공략판은 보석 개수와 누적 전투력을 반영하고 재료 배분 순서를 보존한다", () => {
  const base = groups.flat().find(r => r.kind === "gem")!;
  const gem = { ...base, gold: 1000, efficiency: 300 };
  const other = { ...gem, id: "gem-1", index: 1 };
  const p = { ...profile, gems: [...profile.gems, { ...profile.gems[0], id: 1 }] };
  const gear = { ...groups.flat().find(r => r.kind === "refine")!, gold: 10, efficiency: 200 };
  const lines = [{ row: gem, members: [gem, other] }, { row: gear, members: [gear] }];
  const result = planRoute(p, lines, false);
  assert.deepEqual(result.map(r => r.gold), [10, 2010]);
  assert.equal(result[1].power, total(p, [gear, gem, other]).power);
  assert.deepEqual(planRoute(p, lines, true).map(r => r.gold), [2000, 2010]);
  const missing = { ...gear, gold: null, efficiency: null };
  assert.equal(planRoute(p, [{ row: missing, members: [missing] }, lines[0]], true)[1].gold, null);
});

test("올리는 순서의 단계별 골드와 상승량을 더하면 계획 합계가 된다", () => {
  const rows = groups.map(g => g[0]).filter(r => r.kind === "refine").map((r, i) => ({ ...r, gold: 1000 * (i + 1), value: 1000 * (i + 1), efficiency: 1000 * (i + 1) / r.gain }));
  const lines = rows.map(row => ({ row, members: [row] }));
  const steps = planRoute(profile, lines, false), sum = total(profile, rows);
  assert.ok(steps.length > 1);
  assert.equal(steps.reduce((n, s) => n + s.cost!, 0), sum.gold);
  assert.equal(steps.at(-1)!.gold, sum.gold);
  assert.ok(Math.abs(steps.reduce((n, s) => n + s.gain, 0) - (sum.power - profile.power)) < .005 * steps.length + 1e-6);
});

test("골드 대비 이득 목록은 재료로 올리는 항목과 시세를 모르는 항목을 빼고 1점당 골드가 적은 순이다", () => {
  const line = (id: string, kind: Comparison["kind"], efficiency: number | null, gain = 1) => {
    const row = { ...groups[0][0], id, kind, efficiency, gain };
    return { row, members: [row] };
  };
  const best = bestValue([line("a", "refine", 300), line("b", "slot", 1), line("c", "gem", 200), line("d", "book", null), line("e", "refine", 5, 0), line("f", "polish", 2)]);
  assert.deepEqual(best.map(l => l.row.id), ["c", "a"]);
});

test("고정한 것 없이 계산한 비용은 비싼 항목을 고정한 계획보다 크지 않고 닿지 못하면 없다", () => {
  const rows = groups.map(g => g[0]).filter(r => r.kind === "refine").map((r, i) => ({ ...r, gold: 1000 * (i + 1), value: 1000 * (i + 1), efficiency: 1000 * (i + 1) / r.gain }));
  const target = profile.power + .01, free = freeCost(profile, rows, target)!;
  assert.equal(free, 1000);
  assert.ok(free <= total(profile, [rows.at(-1)!]).gold);
  assert.equal(freeCost(profile, rows, 99999), null);
});

test("올리는 순서는 매번 남은 것 가운데 점당 골드가 가장 적은 것이고 재료로 올리는 것은 맨 뒤다", () => {
  const gold = (id: string, n: number) => ({ ...groups.find(g => g[0].id === id)![0], gold: n, efficiency: 1 });
  const rows = [groups.find(g => g[0].kind === "slot")![0], gold("refine-0", 9000), gold("refine-1", 100), gold("gem-0", 4000)]
    .filter(r => r.kind !== "gem" || r.gain > 0);
  const steps = planRoute(profile, rows.map(row => ({ row, members: [row] })), false);
  assert.equal(steps.at(-1)!.line.row.kind, "slot");
  const done: Comparison[] = [];
  steps.slice(0, -1).forEach((step, i) => {
    const before = total(profile, done).power;
    const rate = (r: Comparison) => r.gold! / (total(profile, [...done, r]).power - before);
    for (const later of steps.slice(i + 1, -1)) assert.ok(rate(step.line.row) <= rate(later.line.row) + 1e-9);
    done.push(step.line.row);
  });
});
