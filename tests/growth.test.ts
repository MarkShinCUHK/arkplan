import { strict as assert } from "node:assert";
import { test } from "node:test";
import { candidates, estimate } from "../lib/growth/power";
import { allTargets, evaluate, expectedTries, quote, refineCost } from "../lib/growth/cost";
import { gemName, normalizeMarket } from "../lib/growth/market";
import { powerPlanner, suggest, total } from "../lib/growth/plan";
import { comparisonRows, stageChanges, withStages } from "../lib/growth/stages";
import { avatarStat, equipment, parseProfile, passivePoints, playedPassive, playsSupport, potionStats, ProfileError } from "../lib/growth/profile";
import { roundHalfUp2 } from "../lib/score";
import type { Profile } from "../lib/growth/types";

const item = {
  grade: "전설", level: 1770, polish: 4, refine: 0, phase: 0, amplification: 0,
  icon: "", extraMain: 0, main: 0, attack: 0
};
const profile: Profile = {
  name: "테스트", server: "", job: "", style: "", portrait: "",
  power: 4777.65, role: "dealer", level: 1770,
  combat: {profileAttackPower:500000,profileBaseAttackPower:480000},
  gear: [{...item, id: 0, attack: 110364}, {...item, id: 1, main: 153581}],
  gems: [{id: 0, level: 10, skill: "테스트", icon: "", source:"roster", socket:"피해", tradable:true}],
  engravings: [{name: "원한", slot: 3, book: 3}]
};
const options = candidates(profile);
const find = (id: string) => options.find(r => r.id === id)!;
const market = normalizeMarket();
const slot = find("slot-0"), book = find("book-0"), gem = find("gem-0");
const upgrade = find("refine-0");

test("서포터 직업의 역할은 남아 있는 아크 패시브 이름보다 마력 주입 문구를 따른다", () => {
  const worn = (...lines: string[]) => Object.fromEntries(lines.map((line, i) => ["E_00" + i, {
    Element_007: { type: "ItemPartBox", value: { Element_000: "마력 주입 효과", Element_001: line } }
  }]));
  const support = "스킬 위력 지원 <font color='#91FE02'>+0.15%</font>", dealer = "스킬 피해 <font color='#91FE02'>+0.37%</font>";
  assert.equal(playedPassive("발키리", "해방자", worn(dealer, dealer)), "빛의 기사");
  assert.equal(playedPassive("도화가", "회귀", worn(support)), "만개");
  assert.equal(playedPassive("바드", "절실한 구원", worn(support)), "절실한 구원");
  assert.equal(playedPassive("홀리나이트", "축복의 오라", worn(support, dealer)), "축복의 오라");
  assert.equal(playedPassive("홀리나이트", "심판자", {}), "심판자");
  assert.equal(playedPassive("버서커", "광기", worn(dealer)), "광기");
});

test("자동 추천 중에도 기준을 바꾸면 비교 단계만 바뀌고 적용 후 추천으로 복원된다", () => {
  const groups = [upgrade, slot, gem].map(r => allTargets(profile, market, r, true));
  const original = [groups[0][18], groups[1][2]];
  const preview = comparisonRows(groups, original, "step", {}, Infinity);
  assert.deepEqual(preview.map(r => r.to), [1, 4, 11]);
  assert.deepEqual(original.map(r => r.to), [19, 6]);
  const changes = stageChanges(original, preview);
  assert.deepEqual(changes, {"refine-0": 1, "slot-0": 4});
  const applied = withStages(groups, original, changes);
  assert.deepEqual(applied.map(r => r.to), [1, 4]);
  assert.ok(total(profile, applied).power < total(profile, original).power);
  const recommended = comparisonRows(groups, original, "best", {}, Infinity);
  assert.deepEqual(withStages(groups, applied, stageChanges(applied, recommended)), original);
});

test("필터에 해당하는 계획만 변경하고 페이지 밖 체크, 개별 목표, 미선택 항목을 구분한다", () => {
  const groups = [upgrade, slot, gem].map(r => allTargets(profile, market, r, true));
  const original = [groups[0][18], groups[1][2], groups[2][0]];
  const maximum = comparisonRows(groups, original, "max", {"refine-0": 23}, 100);
  assert.deepEqual(maximum.map(r => r.to), [23, 7, 12]);
  const gold = maximum.filter(r => r.kind !== "slot");
  const changes = stageChanges(original, gold);
  assert.deepEqual(changes, {"refine-0": 23, "gem-0": 12});
  const adjusted = withStages(groups, original, changes);
  assert.deepEqual(adjusted.map(r => r.to), [23, 6, 12]);
  assert.deepEqual(stageChanges(adjusted, gold), {});
  assert.deepEqual(stageChanges([], maximum), {});
  assert.deepEqual(withStages(groups, original, {"refine-0": 99}), original);
});

test("기준점과 예상 연마 아이템 레벨", () => {
  assert.equal(estimate(profile, []).power, profile.power);
  assert.equal(estimate(profile, [find("polish-0")]).level, 1772.5);
  assert.equal(estimate(profile,[gem]).gain,
    roundHalfUp2(roundHalfUp2(profile.power*(1.014/1.012)*(1.0682/1.061))-profile.power));
});
test("같은 각인의 슬롯과 책은 합산 후 한 번만 곱한다", () => {
  const delta=(n:number)=>roundHalfUp2(roundHalfUp2(profile.power*(1.195+n*.0075)/1.195)-profile.power);
  assert.equal(estimate(profile, [slot]).gain, delta(1));
  assert.equal(estimate(profile, [slot,book]).gain, delta(2));
  assert.equal(estimate(profile, [slot,slot]).gain, delta(1));
  assert.equal(quote(profile, market, slot, false).gold, null);
});
test("서포터 전용 계수와 확인되지 않은 각인 제외", () => {
  const bard: Profile = { ...profile, role: "support", power: 3151.57,
    engravings: [{name: "각성", slot: 0, book: 4}, {name: "중갑 착용", slot: 0, book: 4}] };
  const slots = candidates(bard).filter(r => r.kind === "slot");
  assert.equal(slots.length, 1);
  assert.equal(estimate(bard, slots).gain, 13.63);
});
test("시세가 없을 때 무료 처리 금지 및 재료 보유 예외", () => {
  assert.equal(quote(profile, market, upgrade, false).gold, null);
  assert.equal(quote(profile, market, upgrade, true).gold, Math.round(2888 * expectedTries(30)));
  assert.equal(expectedTries(1).toFixed(1), "88.9");
  const feed = normalizeMarket({ updateTime: "", items: [
    {Name: gemName(9), CurrentMinPrice: 820000},
    {Name: gemName(10), CurrentMinPrice: 238000}
  ] });
  assert.ok(feed.flagged.includes(gemName(10)));
  assert.equal(feed.prices[gemName(10)], undefined);
});
test("여러 단계 추천은 중복 없이 예산 안에서 진행하며 플레이 성장은 수동만", () => {
  const r1 = evaluate(profile, market, upgrade, true, 100);
  const r2 = evaluate(profile, market, {...upgrade, to: 2}, true, 250);
  const play = evaluate(profile, market, slot, true);
  const polish = evaluate(profile, market, find("polish-0"), true, 1);
  const rows = [r1, r2, play, polish];
  assert.deepEqual(suggest(profile, rows, [], 249), [r1]);
  assert.deepEqual(suggest(profile, rows, [play], 250), [play, r2]);
  assert.deepEqual(suggest(profile, rows, [r1], 250), [r1]);
  assert.equal(total(profile, [play, r2]).gold, 250);
  assert.equal(total(profile, [play, r2]).missing, 0);
  assert.equal(polish.efficiency, null);
});
test("잘못된 프로필은 임의 전투력을 반환하지 않는다", () => {
  assert.throws(() => parseProfile("<html></html>"), ProfileError);
  // The maintenance notice is a normal page at every address, not a missing character.
  assert.throws(() => parseProfile("<html><script>var _dataUrl = '/Inspection/Data';</script></html>"), /점검 중/);
  assert.throws(() => parseProfile("<html></html>"), /찾지 못했습니다/);
});

test("아크 패시브를 열지 않은 캐릭터는 포인트를 0으로 읽는다", () => {
  const none = [undefined,undefined,undefined,undefined];
  assert.deepEqual(passivePoints("", none, [30,32,34,34]), [0,0,0,0]);
  // High stats without a single listed point are a page that says too little, not an unopened passive.
  assert.deepEqual(passivePoints("", none, [1276,1835,477,71]), [-1,-1,-1,-1]);
  assert.deepEqual(passivePoints("피스메이커", none, [30,32,34,34]), [-1,-1,-1,-1]);
  assert.deepEqual(passivePoints("피스메이커", [0,16,0,undefined], [30,1632,34,34]), [0,16,0,-1]);
});

test("아크 패시브가 없는 서포터 직업은 각인과 상관없이 서포터다", () => {
  assert.deepEqual([["도화가",""],["도화가","만개"],["도화가","회귀"],["버서커",""],["버서커","광기"]].map(([job,style])=>playsSupport(job,style)),
    [true,true,false,false,false]);
});

test("덧입기 칸의 아바타는 능력치에 넣지 않고 따로 알린다", () => {
  const over = "아래 능력들이 적용되지 않는 상태입니다. (덧입기 슬롯에 착용 중)";
  assert.deepEqual(avatarStat([{pct:0,note:""},{pct:1,note:over}]), {pct:0,unused:1});
  assert.deepEqual(avatarStat([{pct:1,note:""},{pct:2,note:over}]), {pct:1,unused:2});
  assert.deepEqual(avatarStat([{pct:2,note:""},{pct:1,note:over}]), {pct:2});
  assert.deepEqual(avatarStat([{pct:0,note:""},{pct:2,note:""}]), {pct:2});
  assert.deepEqual(avatarStat([]), {pct:0});
});

test("딜러 증폭은 무기와 완갑에서 합산하고, 고정 공격력과 보주는 증폭하지 않는다", () => {
  const p: Profile = {
    ...profile, combat:{...profile.combat,attackContext:{finalFlat:2700,finalPct:1.81},orbSpec:{flatCombatPower:123}},
    gear: [0,34,1,2,3,4,5,36].map((id,i) => ({
      ...item, id, refine: 20, amplification: i < 2 ? 1830 : 609,
      attack: i < 2 ? 100000 : 0, main: i < 2 ? 0 : 100000
    }))
  };
  const baseAmp=2*1830+6*609;
  const basic0=Math.sqrt(600000*200000/6)*(1+baseAmp/14000)*1.012;
  const a=candidates(p).filter(x=>x.kind==="refine");
  const cp=(inc:number)=>roundHalfUp2((p.power-123)*((basic0*(1+inc/(14000+baseAmp))+2700)/(basic0+2700))+123);
  for (const subset of [[a[0]],[a[1]],[a[0],a[1],a[3]]]) {
    const inc=subset.reduce((n,r)=>n+([0,34].includes(r.index)?160:53),0);
    assert.equal(estimate(p,subset).gain,roundHalfUp2(cp(inc)-cp(0)));
  }
  // Approach B invariance: API dMS-inflated profileAttackPower does NOT change modeled gain.
  const inflated: Profile = {...p, combat:{...p.combat,profileAttackPower:550000,profileBaseAttackPower:530000}};
  assert.equal(estimate(inflated,[a[0]]).gain,estimate(p,[a[0]]).gain);
  assert.equal(estimate(inflated,[a[0]]).power,estimate(p,[a[0]]).power);
});

test("뇌운의 보주 낙원력과 장비 기본 효과 %가 장착 비율에 반영된다", () => {
  const plain: Profile = {
    ...profile,
    gear: [{...item, id: 0, grade: "에스더", attack: 187707, baseEffectPct: 10}, {...item, id: 1, main: 200000}],
    combat: {...profile.combat, attackContext: {finalFlat: 2700}, orbSpec: null}
  };
  const thunder: Profile = {
    ...plain,
    combat: {...plain.combat, orbSpec: {name: "뇌운의 보주", paradisePower: 37344}}
  };
  const noBaseEffect: Profile = {
    ...plain,
    gear: [{...plain.gear[0], baseEffectPct: 0}, plain.gear[1]]
  };
  // Higher basic attack (from 뇌운 +4,263 or 에스더 +10% baseEffectPct) increases the share of
  // amplified attack relative to finalFlat (2,700), so refine-0 yields a strictly larger gain.
  const rPlain = estimate(plain, [find("refine-0")]).gain;
  const rThunder = estimate(thunder, [find("refine-0")]).gain;
  const rNoBase = estimate(noBaseEffect, [find("refine-0")]).gain;
  assert.ok(rThunder > rPlain, `${rThunder} > ${rPlain}`);
  assert.ok(rPlain > rNoBase, `${rPlain} > ${rNoBase}`);
  assert.equal(estimate(thunder, []).gain, 0);
});

test("0에서 15단계로 바로 추천하고 중간 단계의 비용을 한 번씩만 포함", () => {
  const priced = {...market, prices:{"생명의 파괴석":10,"루멘테르 융화 재료":120,"위대한 불씨":99999}};
  const paths = allTargets(profile, priced, upgrade, true);
  const target = paths[14];
  const costs = Array.from({ length: 15 }, (_, from) =>
    refineCost({ index: 0, from, to: from+1 }, market, true));
  assert.equal(target.to, 15);
  assert.ok(Math.abs(costs.reduce((s,c) => s + c.fees, 0) - target.gold!) < 8);
  assert.deepEqual(suggest(profile, paths, [], target.gold!), [target]);
  assert.deepEqual(suggest(profile, paths, [], target.gold!-1), [paths[13]]);
  const planner = powerPlanner(profile, paths, [])!;
  assert.deepEqual(planner.cheapest(target.power), [target]);
  assert.deepEqual(planner.cheapest(target.power + 0.01), [paths[15]]);
});

test("1당 골드가 더 싼 단독 후보가 있어도 예산 내 상승량이 더 큰 조합을 선택", () => {
  const a = evaluate(profile, market, {...upgrade, to: 2}, true, 52);
  const b = evaluate(profile, market, book, true, 49);
  const c = evaluate(profile, market, gem, true, 51);
  assert.ok(a.efficiency! < b.efficiency! && a.efficiency! < c.efficiency!);
  assert.ok(c.efficiency! < b.efficiency!);
  const result = suggest(profile, [a,b,c], [], 100);
  assert.deepEqual(result, [c,b], "담은 항목은 1당 골드가 싼 순서");
  assert.ok(total(profile,result).gain > a.gain);
});

test("재련·위상·각인·보석의 동시 최적화가 모든 조합을 나열한 결과와 같다", () => {
  const mixed: Profile = {
    ...profile, gear: [...profile.gear, ...[6,35].map(id => ({...item, id, main: 90000, phase: 1}))]
  };
  const ids = ["refine-0", "refine-1", "phase-6", "phase-35", "book-0", "gem-0"];
  const choices = ids.map((id, i) => {
    const base = candidates(mixed).find(r => r.id === id)!;
    return Array.from({length: Math.min(2, base.max-base.min+1)}, (_, j) =>
      evaluate(mixed, market, {...base, to:base.min+j}, true, 10 + i*7 + j*18));
  });
  const required = evaluate(mixed, market, slot, false);
  const combos = choices.reduce((sets, group) =>
    sets.flatMap(set => [set, ...group.map(r => [...set,r])]), [[required]]);
  const totals = combos.map(set => total(mixed,set));
  const planner = powerPlanner(mixed, choices.flat(), [required])!;
  assert.equal(planner.maximum, Math.max(...totals.map(t => t.power)));
  for (const {power} of totals) {
    const min = Math.min(...totals.filter(t => t.power >= power).map(t => t.gold));
    const chosen = planner.cheapest(power)!;
    const result = total(mixed, chosen);
    assert.ok(result.power >= power);
    assert.equal(result.gold, min, "target=" + power);
    assert.ok(chosen.includes(required));
    assert.equal(chosen.length, new Set(chosen.map(row => row.id)).size);
  }
  for (const budget of [0, 10, 39, 68, 90, 123, 187, 240, 400]) {
    const best = Math.max(...totals.filter(t => t.gold <= budget).map(t => t.percent));
    const chosen = suggest(mixed, choices.flat(), [required], budget);
    const result = total(mixed, chosen);
    assert.ok(Math.abs(result.percent - best) < 1e-10, "budget=" + budget);
    assert.ok(result.gold <= budget);
    assert.equal(chosen.length, new Set(chosen.map(row => row.id)).size);
  }
});

test("후보가 많아도 가까운 목표에 필요 없는 골드를 쓰지 않는다", () => {
  const wide: Profile = {
    ...profile,
    gear: [profile.gear[0], ...[1,2,3,4,5].map(id => ({...item, id, main: 90000}))],
    gems: Array.from({length: 11}, (_, id) => ({...profile.gems[0], id, level: 7}))
  };
  const rows = candidates(wide).filter(r => r.kind === "refine" || r.kind === "gem").flatMap((base, i) =>
    Array.from({length: base.max-base.min+1}, (_, j) =>
      evaluate(wide, market, {...base, to: base.min+j}, true, Math.round((900 + i*137) * 1.6**(j+1)))));
  const planner = powerPlanner(wide, rows, [])!;
  const pairs = rows.flatMap((a, i) => [[a], ...rows.slice(i+1).filter(b => b.id !== a.id).map(b => [a,b])])
    .map(set => total(wide, set));
  for (const add of [20, 60, 120, 200]) {
    const target = Math.round((wide.power + add) * 100) / 100;
    const chosen = planner.cheapest(target)!;
    const result = total(wide, chosen);
    assert.ok(result.power >= target);
    const bound = Math.min(...pairs.filter(t => t.power >= target).map(t => t.gold));
    assert.ok(result.gold <= bound, `+${add}: ${result.gold} <= ${bound}`);
    for (const row of chosen) {
      const without = chosen.filter(r => r !== row);
      for (const lower of [undefined, ...rows.filter(r => r.id === row.id && r.gold! < row.gold!)]) {
        assert.ok(total(wide, lower ? [...without, lower] : without).power < target, `+${add}: ${row.id}`);
      }
    }
  }
});

test("달성한 전투력, 불가능한 목표, 시세 누락과 수동 고정을 구분한다", () => {
  const a = evaluate(profile, market, {...upgrade,to:2}, true, 50);
  const b = evaluate(profile, market, gem, true, 50);
  const unknown = evaluate(profile, market, book, false);
  const rows = [a, b, unknown, evaluate(profile, market, slot, false),
    evaluate(profile, market, find("polish-0"), false, 0)];
  const planner = powerPlanner(profile, rows, [])!;
  assert.deepEqual(planner.cheapest(profile.power), []);
  assert.ok(a.gain > b.gain);
  assert.deepEqual(planner.cheapest(profile.power + 1), [a]);
  assert.equal(planner.maximum, estimate(profile, [a, b]).power);
  assert.equal(planner.cheapest(planner.maximum + .01), null);
  assert.equal(powerPlanner(profile, rows, [unknown]), null);
  assert.deepEqual(powerPlanner(profile, rows, [a])!.cheapest(a.power), [a]);
  assert.equal(powerPlanner(profile, [], [])!.cheapest(a.power), null);
});

test("서포터의 목표 전투력은 기준점에 상승량을 더한 뒤 누적 비용으로 비교한다", () => {
  const p: Profile = { ...profile, role: "support", engravings: [{name:"각성", slot:3, book:3}] };
  const a = evaluate(p, market, upgrade, true, 75);
  const b = evaluate(p, market, book, true, 50);
  const c = evaluate(p, market, gem, true, 60);
  const plan = powerPlanner(p, [a, b, c], [])!;
  assert.deepEqual(plan.cheapest(p.power + 10), [b]);
  assert.deepEqual(plan.cheapest(total(p, [b, c]).power), [b, c]);
});
test("보석 두 개의 기본 공격력과 스킬 보너스를 각각 합산한 뒤 계획에 반영한다", () => {
  const p = {...profile, gems:[...profile.gems, {...profile.gems[0],id:1}]};
  const rows = candidates(p).filter(r=>r.kind==="gem").map(r=>evaluate(p,market,{...r,to:11},true,100));
  assert.equal(rows.length,2);
  const expected = roundHalfUp2(roundHalfUp2(p.power*(1.028/1.024)*(1.1364/1.122))-p.power);
  assert.equal(total(p,rows).gain,expected);
  assert.deepEqual(suggest(p,rows,[],200),rows);
  assert.deepEqual(powerPlanner(p,rows,[])!.cheapest(total(p,rows).power),rows);
});

test("물약으로 오른 특성을 특성마다 따로 읽는다",()=>{
  const text=(a:string,b:string)=>`전투 특성
    치명 1836 치명타 적중률이 65.71% 증가합니다. ${a}
    특화 75 각성 스킬의 피해량이 1.63% 증가합니다. ${b}
    신속 1377 공격 속도가 23.65% 증가합니다. 물약 및 원정대 레벨 보상 효과로 28만큼 영구적으로 증가되었습니다.
    기량 379 적에게 주는 피해가 10.85% 증가합니다. 물약 및 원정대 레벨 보상 효과로 0만큼 영구적으로 증가되었습니다.`;
  const line="물약 및 원정대 레벨 보상 효과로 32만큼 영구적으로 증가되었습니다.";
  assert.deepEqual(potionStats(text(line,line)),[32,32,28,0]);
  assert.deepEqual(potionStats(""),[null,null,null,null]);
});

test("티어 3 에스더 무기도 엘라 부여 단계와 함께 읽고, 다른 티어 3 장비는 받지 않는다", () => {
  const field = (type: string, value: unknown) => ({ type, value }) as never;
  const item = (name: string, tier: number, stage = "") => ({
    Element_001: field("ItemTitle", { leftStr0: "<FONT COLOR='#3CF2E6'>" + name + "</FONT>", leftStr2: "아이템 레벨 1735 (티어 " + tier + ")", slotData: { iconPath: "" } }),
    Element_004: field("ItemPartBox", { Element_000: "기본 효과", Element_001: "무기 공격력 +90751" }),
    Element_007: field("IndentStringGroup", { Element_000: { topStr: "에스더 효과", contentStr: { Element_000: { contentStr: "<FONT COLOR='#FFFFFF'>엘라 부여</FONT> " + stage + " 단계" } } } })
  });
  const [weapon, ...rest] = equipment({ Equip: { E_000: item("에스더 해머", 3, "3"), E_001: item("유물 투구", 3) } });
  assert.deepEqual([weapon.grade, weapon.ella, weapon.attack, weapon.level], ["에스더", 3, 90751, 1735]);
  assert.equal(rest.length, 0);
  assert.equal(equipment({ Equip: { E_000: item("에스더 해머", 4, "4") } })[0].ella, 4);
  assert.equal(equipment({ Equip: { E_000: item("고대 해머", 4) } })[0].ella, undefined);
});
