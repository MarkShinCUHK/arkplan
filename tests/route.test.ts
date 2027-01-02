import { strict as assert } from "node:assert";
import { test } from "node:test";
import { allTargets, type Comparison } from "../lib/growth/cost";
import { normalizeMarket } from "../lib/growth/market";
import { total } from "../lib/growth/plan";
import { candidates } from "../lib/growth/power";
import { bestValue, everyStage, freeCost, joinAhead, joinSteps, nextStop, openRaids, planRoute, stagesAhead, stagesTo, type RouteStep } from "../lib/growth/route";
import { allCuts, barCells, barPlace, barPower, entries, rewardSteps } from "../lib/growth/thresholds";
import { inSpan, openingStage } from "../lib/growth/stages";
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
  for (let n = 0; n <= 16100; n += 25) assert.ok(Math.abs(barPower(barPlace(n)) - n) < 1e-6);
  assert.equal(barPower(1), 16100);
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

const rising = (id: string, prices: number[]) => groups.find(g => g[0].id === id)!.slice(0, prices.length)
  .map((r, i) => ({ ...r, gold: prices[i], value: prices[i], efficiency: prices[i] / r.gain }));
const stagesOf = (all: Comparison[][]) => (row: Comparison) => stagesTo(all.find(g => g[0].id === row.id)!, row);

test("계획은 한 단계씩 나뉘고 단계마다의 골드와 상승량을 더하면 계획 합계가 된다", () => {
  const all = [rising("refine-0", [100, 250, 450, 700, 1000]), rising("refine-1", [90, 300, 800])];
  const rows = all.map(g => g.at(-1)!), sum = total(profile, rows);
  const steps = planRoute(profile, rows.map(row => ({ row, members: [row] })), false, stagesOf(all));
  assert.equal(steps.length, 8);
  assert.ok(steps.every(s => s.line.row.to === s.line.row.from + 1));
  for (const id of ["refine-0", "refine-1"]) {
    const own = steps.filter(s => s.line.row.id === id);
    own.forEach((s, i) => assert.equal(s.line.row.from, i ? own[i - 1].line.row.to : rows.find(r => r.id === id)!.from));
    assert.deepEqual(own.map(s => s.back), own.map((s, i) => i ? s.line.row.from : undefined));
  }
  assert.equal(steps.reduce((n, s) => n + s.cost!, 0), sum.gold);
  assert.equal(steps.at(-1)!.gold, sum.gold);
  assert.equal(steps.at(-1)!.power, sum.power);
});

test("비싼 한 단계 뒤에 싼 단계가 이어지면 묶어서 이득을 따지고 순서는 이어서 나온다", () => {
  const all = [rising("refine-0", [900, 910, 920, 930]), rising("refine-1", [800])];
  const rows = all.map(g => g.at(-1)!);
  const steps = planRoute(profile, rows.map(row => ({ row, members: [row] })), false, stagesOf(all));
  assert.deepEqual(steps.map(s => s.line.row.id), ["refine-0", "refine-0", "refine-0", "refine-0", "refine-1"]);
});

test("보석 묶음은 모두 같은 단계로 오르고 다음 단계의 이름은 그때의 레벨이다", () => {
  const low = { ...profile, gems: [0, 1].map(id => ({ ...profile.gems[0], id, level: 8 })) };
  const all = candidates(low).filter(r => r.kind === "gem").map(r => allTargets(low, normalizeMarket(), r, true).map((x, i) => ({ ...x, gold: 100 * 3 ** i, value: 100 * 3 ** i })));
  const members = all.map(g => g[2]);
  const steps = planRoute(low, [{ row: members[0], members }], false, stagesOf(all));
  assert.deepEqual(steps.map(s => [s.line.row.name, s.line.row.from, s.line.row.to, s.line.members.length, s.cost]),
    [["8레벨 보석", 8, 9, 2, 200], ["9레벨 보석", 9, 10, 2, 400], ["10레벨 보석", 10, 11, 2, 1200]]);
  assert.equal(steps.at(-1)!.power, total(low, members).power);
});

test("앞 단계가 더 비싸면 건너뛰고 아바타는 고른 등급을 한 번에 산다", () => {
  const group = rising("refine-0", [500, 300, 400]);
  assert.deepEqual(stagesTo(group, group[2]).map(r => r.to), [2, 3]);
  const slots = groups.find(g => g[0].kind === "slot")!;
  assert.equal(stagesTo(slots, slots.at(-1)!).length, slots.length);
  const avatar = group.map(r => ({ ...r, kind: "avatar" as const }));
  assert.deepEqual(stagesTo(avatar, avatar[2]), [avatar[2]]);
});

test("가진 재료를 나눠 쓴 계획은 배분한 순서대로 한 항목씩 끝낸다", () => {
  const all = [rising("refine-0", [900, 1900]), rising("refine-1", [1, 2])];
  const rows = all.map(g => g.at(-1)!);
  const steps = planRoute(profile, rows.map(row => ({ row, members: [row] })), true, stagesOf(all));
  assert.deepEqual(steps.map(s => s.line.row.id), ["refine-0", "refine-0", "refine-1", "refine-1"]);
});

test("같은 부위 모아보기는 이어진 단계만 합치고 다른 것 뒤에 다시 나오면 따로 둔다", () => {
  const base = groups[0][0];
  const step = (id: string, from: number, cost: number | null, back?: number): RouteStep => {
    const row = { ...base, id, from, to: from + 1 };
    return { line: { row, members: [row] }, back, gain: 1.1, cost, power: 5000 + from, gold: from * 10 };
  };
  const steps = [...Array.from({ length: 8 }, (_, i) => step("belt", i, 100, i || undefined)), step("gem", 7, 5), step("belt", 8, 1, 8), step("belt", 9, 2, 9)];
  const joined = joinSteps(steps);
  assert.deepEqual(joined.map(s => [s.line.row.id, s.line.row.from, s.line.row.to, s.cost, s.stages]), [["belt", 0, 8, 800, 8], ["gem", 7, 8, 5, 1], ["belt", 8, 10, 3, 2]]);
  assert.deepEqual(joined.map(s => s.gain), [8.8, 1.1, 2.2]);
  assert.deepEqual(joined.map(s => s.back), [undefined, undefined, 8]);
  assert.equal(joined[2].power, 5009);
  assert.equal(joinSteps([step("belt", 0, null), step("belt", 1, 3, 1)])[0].cost, null);
});

test("더 올릴 수 있는 것에는 남은 단계가 모두 한 단계씩 나오고 담은 단계는 빠진다", () => {
  const all = [rising("refine-0", [100, 250, 450, 700, 1000]), rising("refine-1", [90, 300, 800])];
  const lines = stagesAhead(profile, all, []);
  assert.equal(lines.length, 8);
  const own = (list: typeof lines, id: string) => list.filter(l => l.row.id === id).map(l => [l.row.from, l.row.to]);
  assert.deepEqual(own(lines, "refine-0").map(([from]) => from), all[0].map((r, i) => i ? all[0][i - 1].to : r.from));
  assert.deepEqual(lines.filter(l => l.row.id === "refine-0").map(l => l.row.gold), [100, 150, 200, 250, 300]);
  const picked = all[0][1], left = stagesAhead(profile, all, [picked]);
  assert.deepEqual(own(left, "refine-0"), own(lines, "refine-0").slice(2));
  assert.equal(own(left, "refine-1").length, 3);
  // What a line promises is what the plan gains once it is added.
  const next = left.find(l => l.row.id === "refine-1")!, before = total(profile, [picked]).power;
  assert.ok(Math.abs(total(profile, [picked, all[1][0]]).power - before - next.row.gain) < .005 + 1e-9);
});

test("분류를 고르면 한 부위의 남은 단계가 끝까지 한 단계씩 나온다", () => {
  const group = rising("refine-0", [100, 250, 450, 700, 1000]), stages = everyStage(group);
  assert.deepEqual(stages.map(r => [r.from, r.to]), group.map((r, i) => [i ? group[i - 1].to : r.from, r.to]));
  assert.deepEqual(stages.map(r => r.gold), [100, 150, 200, 250, 300]);
  assert.ok(Math.abs(stages.reduce((n, r) => n + r.gain, 0) - group.at(-1)!.gain) < .005 * group.length);
  // What the plan offers on top of nothing is the same list.
  assert.deepEqual(stagesAhead(profile, [group], []).map(l => [l.row.to, l.row.gold]).sort((a, b) => a[0]! - b[0]!), stages.map(r => [r.to, r.gold]));
  // Without a price the stages stay, and so do those that take materials.
  assert.deepEqual(everyStage(group.map(r => ({ ...r, gold: null, value: null }))).map(r => [r.to, r.gold, r.efficiency]), group.map(r => [r.to, null, null]));
  const slot = groups.find(g => g[0].kind === "slot" && g.length > 1)!;
  assert.deepEqual(everyStage(slot).map(r => r.to), slot.map(r => r.to));
});

test("비싼 단계 뒤에 싼 단계가 있어도 한 부위의 단계는 순서대로 나온다", () => {
  const all = [rising("refine-0", [900, 910, 920, 930]), rising("refine-1", [300, 700])];
  const ids = stagesAhead(profile, all, []).map(l => l.row.id);
  assert.deepEqual(ids, ["refine-0", "refine-0", "refine-0", "refine-0", "refine-1", "refine-1"]);
  const joined = joinAhead(stagesAhead(profile, all, []));
  assert.deepEqual(joined.map(l => [l.row.id, l.row.from, l.row.to, l.row.gold]), all.map(g => [g[0].id, g[0].from, g.at(-1)!.to, g.at(-1)!.gold]));
});

test("더 올릴 수 있는 것에 재료로만 올리는 것과 시세 없는 것은 없고 같은 보석은 한 줄이다", () => {
  const low = { ...profile, gems: [0, 1].map(id => ({ ...profile.gems[0], id, level: 9 })) };
  const all = candidates(low).map(r => allTargets(low, normalizeMarket(), r, true));
  const gems = all.filter(g => g[0].kind === "gem").map(g => g.slice(0, 2).map((x, i) => ({ ...x, gold: 100 * 3 ** i, value: 100 * 3 ** i })));
  const lines = stagesAhead(low, [...gems, ...all.filter(g => g[0].kind === "slot")], []);
  assert.deepEqual(lines.map(l => [l.row.from, l.row.to, l.members.length]), [[9, 10, 2], [10, 11, 2]]);
  const left = stagesAhead(low, gems, [gems[0][0]]);
  assert.deepEqual(left.filter(l => l.row.to === 10).map(l => l.members.length), [1]);
  assert.deepEqual(stagesAhead(low, [gems[0].map(r => ({ ...r, gold: null, value: null }))], []), []);
});

test("여러 단계를 합친 줄은 첫 단계에서 열리고 그 구간만 표시한다", () => {
  const group = groups.find(g => g[0].id === "refine-0")!, from = group[0].from;
  const span = { from: from + 7, to: from + 11 };
  assert.equal(openingStage(group, span)?.to, span.from + 1);
  assert.deepEqual(group.filter(r => inSpan(span, r.to)).map(r => r.to), [8, 9, 10, 11].map(n => from + n));
  assert.equal(openingStage(group, undefined), undefined);
  // An avatar is bought at the grade itself, not at the one before it.
  const avatar = group.map(r => ({ ...r, kind: "avatar" as const }));
  assert.equal(openingStage(avatar, { from, to: from + 2 })?.to, from + 2);
});
