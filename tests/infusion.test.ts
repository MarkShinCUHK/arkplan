import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  compareInfusion, infusionCost, infusionTime, matches, optionChance, partOf, phaseStep, scrollName, scrolls
} from "../lib/growth/infusion";
import { parseEffects } from "../lib/growth/profile";
import { scrollPrices } from "../lib/growth/scroll-market";

const best = { kind: 0, grade: 4 };
const empty = { phase: 1, effects: [] };
const fourth = scrolls[3];
const phaseOnly = { phase: 5, effects: [] };
const powerOnly = { phase: 0, effects: [best] };
const near = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-9, x + " vs " + y);
const compare = (goal: typeof fourth, stock = 850) =>
  compareInfusion(empty, goal, fourth, true, stock, 379, 371111, 0);

test("한 줄부터 같은 옵션 세 줄까지 확률을 중복 없이 계산한다", () => {
  const p = .045 * .055;
  near(optionChance([best]), 1 - (1-p)**3);
  near(optionChance([best, best]), 3*p*p - 2*p**3);
  near(optionChance([best, best, best]), p**3);
  near(optionChance([]), 1);
  const eligible = { kind: 7, grade: 3 };
  const q = (.045 + .07) * (.055 + .105);
  near(optionChance([eligible, eligible]), 3*q*q - 2*q**3);
  assert.ok(matches([best, {kind:1,grade:3}], [eligible, best]));
  assert.ok(!matches([best, {kind:2,grade:4}], [eligible, best]));
});

test("교집합이 있는 목표를 35종의 세 줄 전체 조합과 대조한다", () => {
  const type = [.045,.07,.105,.18,.20,.20,.20], grades = [.32,.28,.24,.105,.055];
  const lines = type.flatMap((t,kind) => grades.map((g,grade) => ({ kind, grade, p: t*g })));
  const target = [best, {kind:7,grade:2}, {kind:0,grade:1}];
  let total = 0;
  for (const a of lines) for (const b of lines) for (const c of lines) {
    if (matches([a,b,c], target)) total += a.p*b.p*c.p;
  }
  near(optionChance(target), total);
  near(optionChance([...target].reverse()), total);
});

test("위상 즉시 상승과 경험치 한도, 미주입과 최대 단계", () => {
  assert.deepEqual(phaseStep(1), {jump:.027, needed:10000, limit:56});
  assert.equal(phaseStep(5).limit, 100);
  assert.equal(phaseStep(10).limit, 190);
  near(infusionTime(0,1,0,1,true).tries, 1);
  near(infusionTime(1,2,9999,1,true).tries, 1);
  near(infusionTime(1,2,0,1,true).tries, (1 - .973**56)/.027);
  near(infusionTime(1,5,0,1,true).tries, 122.42408249139);
  near(infusionTime(11,11,0,.5).tries, 2);
  assert.equal(infusionTime(1,11,0,1,true).after(9), 1);
  assert.equal(infusionTime(1,2,0,1,true).after(56), 0);
});

test("저장한 옵션은 다시 뽑지 않고 옵션과 위상을 동시에 달성한 시점까지만 과금한다", () => {
  // 2 rolls at most to reach phase 2. 50% success on each set of options.
  const timing = infusionTime(1,2,9700,.5);
  near(timing.tries, 2 + .973 * .5);
  near(timing.after(1), 1 - .027 * .5);
  near(timing.after(2), .25);
  near(timing.excess(2), .5);
  near(infusionTime(1,2,9700,.5,true).tries, 1.973);
  const done = compareInfusion(fourth, fourth, fourth, true, 0, null, 371111, 0);
  assert.equal(done.tries, 0);
  assert.equal(done.direct, 0);
  assert.equal(done.winner, null);
});

test("15개 중 한 번만 온전히 보유분으로 주입, 남은 5개는 실패 시에만 차감", () => {
  const time = infusionTime(1,1,0,.5);
  const cost = infusionCost(time, 15, 100, 3000);
  near(cost.tries, 2);
  near(cost.fees, 2000);
  near(cost.success, .5);
  near(cost.missing, 7.5);
  near(cost.direct!, 2750);
  near(cost.hybrid!, 2500);
  assert.equal(cost.requiredStock, 11);
  assert.equal(infusionCost(time, 9, 100, 3000).hybrid, null);
  assert.equal(infusionCost(time, 0, 100, 3000).direct, 4000);
  assert.equal(infusionCost(time, 0, 100, 500).requiredStock, null);
  assert.equal(infusionCost(time, 0, 100, 5000).requiredStock, 0);
  const cap = infusionCost(infusionTime(1,2,0,1,true), 560, null, 100000);
  assert.equal(cap.missing, 0);
  assert.equal(cap.purchase, 0);
  assert.equal(cap.success, 1);
});

test("같은 시세에서도 위상만, 옵션 한 줄, 주문서 전체의 최저 기대비용 경로가 다르다", () => {
  assert.equal(compare(phaseOnly).winner?.name, "직접 주입");
  assert.equal(compare(powerOnly).winner?.name, "보유분 소진 후 구매");
  assert.equal(compare(fourth).winner?.name, "주문서 구매");
  assert.equal(compare(phaseOnly).requiredStock, 578);
  assert.ok(compare(phaseOnly,577).direct! > 371111);
  assert.ok(compare(phaseOnly,578).direct! < 371111);
  near(compare(phaseOnly).breakEven!, 593.142040363443);
  assert.ok(compare(phaseOnly,0).direct! > compare(phaseOnly).direct!);
});

test("추정 효과, 위상 하락, 목표 미달 및 시세 누락 때 구매 추천을 내지 않는다", () => {
  const missing = compareInfusion(empty, phaseOnly, fourth, false, 100, 100, 1, 0);
  assert.equal(missing.winner, null);
  assert.equal(missing.hybrid, null);
  assert.equal(compareInfusion({...empty, phase:6}, powerOnly, fourth, true, 500, 100, 1, 0).winner, null);
  assert.equal(compare({...phaseOnly,phase:6}).winner, null);
  assert.equal(compare({phase:1,effects:[best,best]}).winner, null);
  assert.equal(compareInfusion(empty, phaseOnly, fourth, true, 0, null, 1, 0).winner, null);
  assert.equal(compareInfusion(empty, phaseOnly, fourth, true, 0, 1, null, 0).winner, null);
});

test("딜러·서포터 실제 툴팁 형식과 판독할 수 없는 장신구 구분", () => {
  for (const role of ["", " 지원"]) {
    const html = ["CE43FC","00B5FF","91fe02"].map(color =>
      "<img></img>스킬 피해" + role + "<FONT COLOR='#" + color + "'>+0.37%</FONT>").join("<br>");
    assert.deepEqual(parseEffects(html), scrolls[5].effects);
    assert.equal(parseEffects(html.replace("CE43FC","000000")), undefined);
  }
  assert.equal(parseEffects(""), undefined);
  assert.deepEqual([6,7,8,9,10].map(partOf), ["목걸이","귀걸이","귀걸이","반지","반지"]);
});

test("장신구별 최신 단품 최저가만 채택한다", () => {
  const now = Date.now(), updatedAt = new Date(now).toISOString();
  const name = scrollName("반지",4);
  const item = {name, unitPrice:510000, bundleCount:1};
  const items = [item, {...item,unitPrice:500000}, {...item,unitPrice:0},
    {...item,bundleCount:3,unitPrice:2}, {...item,name:"팔찌"}];
  assert.deepEqual(scrollPrices({updatedAt,items}, now), {prices: {[name]:500000}, updated:updatedAt});
  assert.deepEqual(scrollPrices({updatedAt,items}, now + 3600000).prices, {});
  assert.deepEqual(scrollPrices({updatedAt:"",items}, now).prices, {});
  assert.deepEqual(scrollPrices(), {prices:{},updated:null});
});
