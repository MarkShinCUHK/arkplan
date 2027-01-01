import assert from "node:assert/strict";
import test from "node:test";
import { compareInfusion, jointTries, scrolls } from "../lib/growth/infusion";
import { optionsOf, valueRule } from "../lib/growth/options";
import { transmute } from "../lib/growth/transmute";
import { conditionalGain } from "../lib/growth/effect-power";
import { decodeInfusion, encodeInfusion } from "../lib/growth/infusion-link";
import { gemPlan, groupGems } from "../lib/growth/gem-groups";
import { plotGroups } from "../lib/growth/plot-groups";
import { candidates } from "../lib/growth/power";
import { evaluate } from "../lib/growth/cost";
import { normalizeMarket } from "../lib/growth/market";
import { support } from "./support-profile";

const top = { kind: 0, grade: 4 };

test("장비창 링크는 같은 줄과 최하 등급을 보존하고 잘못된 입력은 무시한다", () => {
  for (const lines of [[], [top], [top, top, { kind: 0, grade: 0 }]]) {
    const request = { slot: 6, phase: 11, lines };
    assert.deepEqual(decodeInfusion(encodeInfusion(request)), request);
    assert.deepEqual(decodeInfusion(encodeInfusion({ ...request, exact: true })), { ...request, exact: true });
  }
  for (const value of ["", "0.1", "6.0", "26.12", "6.1.45", "10.2.04.04.04.04", "6.2.x"]) {
    assert.equal(decodeInfusion(value), undefined);
  }
});

test("위상 유지, 위상과 옵션 동시 목표 모두 장비창의 횟수와 일치한다", () => {
  const profile = support(), options = optionsOf(profile, 7)!;
  const current = { phase: 1, effects: profile.gear.find(g => g.id === 7)!.effects! };
  for (const [phase, effects] of [[1, [top]], [8, [top, top]], [8, []]] as const) {
    const target = { phase, effects: [...effects] };
    const rule = valueRule(options, target.effects);
    const result = compareInfusion(current, target, scrolls[1], true, 0, 300, 1000000, 0, 1000, rule);
    const expected = jointTries(1, phase, effects.length ? options.goalOf(options.rankOf(target.effects)).chance : undefined);
    assert.ok(result.tries > 0 && Math.abs(result.tries - expected) < 1e-6);
    assert.equal(result.saved, !effects.length);
    assert.ok(Math.abs(result.direct! - expected * 4000) < .01);
  }
});

test("주문서, 변성, 조건부 전투력이 동일한 가치 기준으로 다른 조합을 인정한다", () => {
  const options = optionsOf(support(), 26)!;
  const goal = [{ kind: 1, grade: 3 }], rule = valueRule(options, goal)!;
  const scroll = { phase: 2, effects: [top, top, top] }, current = { phase: 1, effects: [] };
  const target = { phase: 2, effects: goal };
  assert.equal(compareInfusion(current, target, scroll, true, 0, 100, 50, 0).block, "목표 옵션 미달");
  assert.equal(compareInfusion(current, target, scroll, true, 0, 100, 50, 0, 1000, rule).block, null);
  assert.equal(transmute(scroll.effects, goal, 3, 3, 0, null, false, null, rule).used, 0);
  assert.ok(Math.abs(conditionalGain(() => 1, 1, goal, rule).chance - rule.chance) < 1e-10);
});

test("모바일에서 인접한 후보가 겹치지 않고 넓은 화면에서는 다시 분리된다", () => {
  const points = [{ x: .1, y: .2, row: "투구" }, { x: .14, y: .19, row: "견갑" },
    { x: .14, y: .19, row: "상의" }, { x: .6, y: .2, row: "완갑" }];
  assert.deepEqual(plotGroups(points, 230, 270).map(g => g.rows), [["투구", "견갑", "상의"], ["완갑"]]);
  assert.deepEqual(plotGroups(points, 1100, 340).map(g => g.rows), [["투구"], ["견갑", "상의"], ["완갑"]]);
});

test("보석 추가 시 기존 목표를 유지하고 혼합 목표는 레벨별 수량을 보여 준다", () => {
  const p = support(), market = normalizeMarket();
  const rows = candidates(p).filter(r => r.kind === "gem" && r.from === 9).map(r => evaluate(p, market, r, false));
  const [group] = groupGems(p, rows), [a, b] = group.members;
  assert.equal(gemPlan(group, new Map([[a.id, 11]])).addTo, 11);
  assert.equal(gemPlan(group, new Map([[a.id, 11], [b.id, 10]])).summary, "10레벨 1개 · 11레벨 1개");
});
