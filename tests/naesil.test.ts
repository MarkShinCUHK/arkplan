import { strict as assert } from "node:assert";
import { test } from "node:test";
import { coreSteps, currentCoreStep, dealer } from "../lib/growth/dealer";
import { candidates, estimate } from "../lib/growth/power";
import { evaluate } from "../lib/growth/cost";
import { normalizeMarket } from "../lib/growth/market";
import { createMarketReader } from "../lib/growth/official-market";
import { suggest, total } from "../lib/growth/plan";
import { isProgress, type Profile } from "../lib/growth/types";

const baseItem = {
  grade: "전설", level: 1770, polish: 4, refine: 20, phase: 0, amplification: 609,
  icon: "", extraMain: 0, main: 0, attack: 0
};

function makeDealer(overrides: Partial<Profile> = {}): Profile {
  return {
    name: "테스트딜러", server: "카단", job: "건슬링어", style: "피스메이커", portrait: "",
    power: 5000, level: 1770, role: "dealer",
    gear: [
      { ...baseItem, id: 0, attack: 110000, amplification: 1830 },
      { ...baseItem, id: 34, attack: 90000, amplification: 1830 },
      { ...baseItem, id: 1, main: 200000 },
      { ...baseItem, id: 2, main: 200000 },
      { ...baseItem, id: 3, main: 200000 },
      { ...baseItem, id: 4, main: 200000 },
      { ...baseItem, id: 5, main: 200000 },
      { ...baseItem, id: 36, main: 200000 }
    ],
    gems: [{ id: 0, level: 9, skill: "타겟 다운", icon: "", source: "roster", socket: "피해", tradable: true }],
    engravings: [{ name: "원한", slot: 3, book: 3 }],
    combat: {
      characterLevel: 70,
      profileAttackPower: null,
      profileBaseAttackPower: null,
      combatStats: { crit: 1600, specialization: 1200, swiftness: 500, prowess: 70 },
      avatarMainStatPct: 4,
      attackContext: { finalFlat: 0, finalPct: 0, weaponFlat: 0, weaponPct: 0 },
      arkGrid: {
        cores: [
          { name: "질서의 해 코어 : 불타는 일격", grade: "전설", point: 14, isActive: true },
          { name: "혼돈의 별 코어 : 공격", grade: "유물", point: 17, isActive: true }
        ],
        gemEffects: [{ category: "ark_grid", name: "추가 피해", value: 1.0, isPercent: true }]
      },
      orbSpec: null
    },
    ...overrides
  };
}

test("아크 그리드 코어 단계표는 오름차순이며 현재 단계를 정확히 찾는다", () => {
  const steps = coreSteps("질서의 해 코어 : 불타는 일격");
  assert.ok(steps.length >= 4);
  for (let i = 1; i < steps.length; i++) {
    assert.ok(steps[i].bonusPct > steps[i - 1].bonusPct);
  }
  const idxLegend14 = currentCoreStep("질서의 해 코어 : 불타는 일격", "전설", 14);
  assert.equal(steps[idxLegend14].label, "전설 14P");
  const idxAncient20 = currentCoreStep("질서의 해 코어 : 불타는 일격", "고대", 20);
  assert.equal(idxAncient20, steps.length - 1);
  // Unknown core (혼돈의 별 : 공격) returns empty list so it's not emitted as a broken candidate.
  assert.equal(coreSteps("혼돈의 별 코어 : 공격").length, 0);
});

test("core와 avatar는 모두 골드 항목으로 분류되며 가격 미입력 시 추천에서 제외된다", () => {
  const p = makeDealer();
  const rows = candidates(p);
  const coreRow = rows.find(r => r.kind === "core");
  const avatarRow = rows.find(r => r.kind === "avatar");
  assert.ok(coreRow, "expected core candidate");
  assert.ok(avatarRow, "expected avatar candidate");
  assert.equal(avatarRow.from, 4);
  assert.equal(avatarRow.max, 8);
  assert.equal(isProgress("core"), false);
  assert.equal(isProgress("avatar"), false);

  const market = normalizeMarket();
  const evalCore = evaluate(p, market, coreRow, false);
  const evalAvatar = evaluate(p, market, { ...avatarRow, to: 8 }, false);
  assert.equal(evalCore.gold, null);
  assert.equal(evalCore.efficiency, null);
  assert.equal(evalAvatar.gold, null);
  assert.equal(evalAvatar.efficiency, null);
  assert.ok(evalCore.gain > 0);
  assert.ok(evalAvatar.gain > 0);

  // Pinning core or avatar without price flags missing until entered or fetched.
  assert.equal(total(p, [evalAvatar]).missing, 1);
  assert.equal(total(p, [evalCore]).missing, 1);

  const pricedCore = evaluate(p, market, coreRow, false, 150_000);
  assert.equal(total(p, [pricedCore]).missing, 0);
  assert.deepEqual(suggest(p, [evalCore, evalAvatar], [], 1_000_000), []);
  assert.deepEqual(suggest(p, [pricedCore, evalAvatar], [], 1_000_000), [pricedCore]);
});

test("부위별 avatarSlots는 2% 미만 부위만 거래소 최저가로 평가하고 동시 상승을 합산한다", () => {
  const p = makeDealer({
    avatarSlots: [
      { slot: "무기", pct: 0 },
      { slot: "머리", pct: 1 },
      { slot: "상의", pct: 2 },
      { slot: "하의", pct: 1 }
    ],
    combat: { ...makeDealer().combat, avatarMainStatPct: 4 }
  });
  const avatarRows = candidates(p).filter(r => r.kind === "avatar");
  assert.deepEqual(avatarRows.map(r => r.name), ["무기 아바타", "머리 아바타", "하의 아바타"]);
  assert.deepEqual(avatarRows.map(r => [r.from, r.min, r.max]), [[0, 1, 2], [1, 2, 2], [1, 2, 2]]);

  // Upgrading weapon (0->2) and helm (1->2) together adds +3% -> 7% total.
  const combined = estimate(p, [
    { ...avatarRows[0], to: 2 },
    { ...avatarRows[1], to: 2 }
  ]);
  const expectedPct = (Math.sqrt(1.07 / 1.04) - 1) * 100;
  assert.ok(Math.abs(combined.percent - expectedPct) < 0.02, `got ${combined.percent} vs ${expectedPct}`);

  const market = {
    ...normalizeMarket(),
    avatars: {
      "무기:영웅": { name: "영웅 총", price: 30_000 },
      "무기:전설": { name: "은밀한 도약의 총", price: 43_500 },
      "하의:전설": { name: "은밀한 도약 하의", price: 30_000 }
    }
  };
  const weaponLegend = evaluate(p, market, { ...avatarRows[0], to: 2 }, false);
  const helmLegend = evaluate(p, market, { ...avatarRows[1], to: 2 }, false);
  const pantsLegend = evaluate(p, market, { ...avatarRows[2], to: 2 }, false);
  assert.equal(weaponLegend.gold, 43_500);
  assert.equal(weaponLegend.source, "거래소 최저가");
  assert.ok(weaponLegend.detail.includes("건슬링어 전설 무기 최저가"));
  assert.ok(weaponLegend.efficiency !== null && weaponLegend.efficiency > 0);
  assert.equal(helmLegend.gold, null);
  assert.ok(helmLegend.detail.includes("거래소 시세 없음"));
  assert.equal(pantsLegend.gold, 30_000);

  const picked = suggest(p, [weaponLegend, helmLegend, pantsLegend], [], 35_000);
  assert.deepEqual(picked, [pantsLegend]);
});

test("getAvatarMarket은 직업·부위·등급별 CategoryCode를 호출하고 3분간 캐시한다", async () => {
  const calls: Record<string, unknown>[] = [];
  const fakeFetch: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    calls.push(body);
    const price = body.CategoryCode === 20005 ? 43500 : body.CategoryCode === 20010 ? 60000 : 30000;
    return new Response(JSON.stringify({
      TotalCount: 1, PageSize: 10,
      Items: [{ Name: `테스트 ${body.ItemGrade} ${body.CategoryCode}`, CurrentMinPrice: price, Icon: "icon.png" }]
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const reader = createMarketReader(() => "fake-jwt", fakeFetch);
  const req = [
    { slot: "무기" as const, grade: "전설" as const },
    { slot: "머리" as const, grade: "영웅" as const },
    { slot: "상의" as const, grade: "전설" as const },
    { slot: "하의" as const, grade: "전설" as const },
    { slot: "무기" as const, grade: "전설" as const }
  ];
  const first = await reader.getAvatarMarket("건슬링어", req);
  assert.equal(calls.length, 4);
  assert.deepEqual(
    calls.map(c => c.CategoryCode).sort((a, b) => Number(a) - Number(b)),
    [20005, 20010, 20050, 20060]
  );
  assert.ok(calls.every(c => c.CharacterClass === "건슬링어" && c.Sort === "CURRENT_MIN_PRICE" && c.SortCondition === "ASC"));
  assert.equal(first["무기:전설"]?.price, 43500);
  assert.equal(first["머리:영웅"]?.price, 60000);
  assert.equal(first["하의:전설"]?.price, 30000);

  // Cached repeat should make zero new API calls.
  const second = await reader.getAvatarMarket("건슬링어", req);
  assert.equal(calls.length, 4);
  assert.equal(second["무기:전설"]?.price, 43500);
});

test("infer()는 숨겨진 기본 공격력 %(unexpBA)와 API 미노출 주스탯 %(dMS)를 역산한다", () => {
  const p = makeDealer();
  const d0 = dealer(p);
  const rawCp = d0.before.unroundedVisibleTotal;
  // Simulate +0.84% (펫 0.4% + 동료 0.44%) in-game CP without dMS.
  const g = d0.before.visibleBaseAttackPctBonus;
  const trueCp = Math.round(rawCp * ((1 + g + 0.0084) / (1 + g)) * 100) / 100;
  const pWithExtras = makeDealer({ power: trueCp });
  const inf1 = dealer(pWithExtras).infer();
  assert.ok(Math.abs(inf1.unexpBaseAtkPct - 0.84) < 0.01, `got ${inf1.unexpBaseAtkPct}`);
  assert.equal(inf1.apiMainStatInflationPct, null);

  // Simulate API attack power inflated by +4.0% unexposed mainStat % (dMS).
  const avatar = 4;
  const inflatedAtk = d0.before.effectiveBaseAttackPower * ((1 + g + 0.0084) / (1 + g))
    * Math.sqrt((1 + (avatar + 4) / 100) / (1 + avatar / 100));
  const pWithDms = makeDealer({
    power: trueCp,
    combat: { ...p.combat, profileAttackPower: Math.round(inflatedAtk) }
  });
  const inf2 = dealer(pWithDms).infer();
  assert.ok(Math.abs(inf2.unexpBaseAtkPct - 0.84) < 0.01, `got ${inf2.unexpBaseAtkPct}`);
  assert.ok(inf2.apiMainStatInflationPct !== null && Math.abs(inf2.apiMainStatInflationPct - 4.0) < 0.05,
    `got dMS=${inf2.apiMainStatInflationPct}`);
});

test("simulateNaesil은 펫·동료·보주·아크 그리드 젬·스탯 변화를 정확히 계산한다", () => {
  const baseP = makeDealer();
  const realisticCp = Math.round(dealer(baseP).before.unroundedVisibleTotal * 100) / 100;
  const p = makeDealer({ power: realisticCp });
  const sim = dealer(p).simulateNaesil;
  assert.equal(sim({}).gain, 0);

  const petGain = sim({ baseAtkPctDelta: 0.6 }).gain; // 끓어오르는 힘 희귀(0.4) -> 전설(1.0)
  const geneGain = sim({ mainStatPctDelta: 1.0 }).gain; // 우월한 유전자 전설 +1.0%
  const compGain = sim({ baseAtkPctDelta: 0.1 }).gain; // 전설 동료 1명 +0.10%
  assert.ok(petGain > geneGain && geneGain > compGain && compGain > 0,
    `expected ${petGain} > ${geneGain} > ${compGain} > 0`);

  const orbThunder = sim({ orb: { name: "뇌운의 보주", paradisePower: 37344 } }).gain;
  const orbRhythm = sim({ orb: { name: "운율의 파도 보주", fixedDamage: 24000000 } }).gain;
  assert.ok(orbThunder > 0);
  assert.equal(orbRhythm, 20); // 24,000,000 / 1,200,000 = 20.00 CP

  // Adding 1.0% to existing 1.0% 추가 피해 should be additive within the same name pool.
  const gemAdd = sim({ arkGridAddPctDelta: 1.0 });
  const expectedAdd = Math.round(p.power * (1.02 / 1.01) * 100) / 100;
  assert.equal(gemAdd.power, expectedAdd);

  // Combat stat +100 -> +3.0% / (1 + cs * 0.0003).
  const statGain = sim({ combatStatDelta: 100 }).gain;
  assert.ok(statGain > 0);
  const mainGain = sim({ mainFlatDelta: 5000 }).gain;
  assert.ok(mainGain > 0);
});

test("estimate(avatar)는 실제 아바타 % 변경 배율을 반영한다", () => {
  const p = makeDealer();
  const avatarRow = candidates(p).find(r => r.kind === "avatar")!;
  const res = estimate(p, [{ ...avatarRow, to: 8 }]);
  // sqrt(1.08 / 1.04) - 1 ≈ 1.9049%
  const expectedPct = (Math.sqrt(1.08 / 1.04) - 1) * 100;
  assert.ok(Math.abs(res.percent - expectedPct) < 0.02, `got ${res.percent} vs ${expectedPct}`);
  assert.ok(res.gain > 90);
});
