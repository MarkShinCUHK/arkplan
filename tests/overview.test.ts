import { strict as assert } from "node:assert";
import { test } from "node:test";
import { checklist, companions } from "../lib/growth/checklist";
import { evaluate } from "../lib/growth/cost";
import { groupGems, sameGems } from "../lib/growth/gem-groups";
import { gemName, normalizeMarket } from "../lib/growth/market";
import { candidates } from "../lib/growth/power";
import { cores, initialRefining, supplies, typeStock, withSupply } from "../lib/growth/refine";
import { allocate } from "../lib/growth/resource-plan";
import { entries, nextGoals, rewardStep, rewards, rewardSteps } from "../lib/growth/thresholds";
import type { Profile } from "../lib/growth/types";

const gear = { icon: "", grade: "전설", level: 1770, polish: 0, amplification: 0, refine: 0, phase: 0, attack: 0, main: 0, extraMain: 0 };
const profile = (levels: number[]): Profile => ({
  name: "테스트", power: 4500, level: 1770, role: "dealer", portrait: "", job: "", style: "", server: "",
  gear: [{ ...gear, id: 0, attack: 100000 }, { ...gear, id: 1, main: 100000 }, { ...gear, id: 6 }, { ...gear, id: 7, phase: 2 }],
  engravings: [], gems: levels.map((level, id) => ({ id, level, skill: "스킬 " + id, icon: "", tradable: true, source: "roster", socket: "피해" }))
});
const prices = Object.fromEntries([8, 9, 10, 11, 12].map(level => [gemName(level), 1000 * 3 ** (level - 8)]));

test("같은 레벨 보석은 한 줄로 묶고, 가격이나 귀속이 다르면 나눈다", () => {
  const p = profile([8, 8, 8, 9, 9]), market = { ...normalizeMarket(), prices };
  const rows = candidates(p).filter(r => r.kind === "gem").map(r => evaluate(p, market, r, false));
  const lines = groupGems(p, rows);
  assert.deepEqual(lines.map(l => [l.row.name, l.row.to, l.members.length]), [["8레벨 보석", 9, 3], ["9레벨 보석", 10, 2]]);
  assert.equal(sameGems(p, rows[0], rows).length, 3);
  const bound = { ...p, gems: p.gems.map((g, i) => i ? g : { ...g, source: "character" as const }) };
  assert.deepEqual(groupGems(bound, rows).map(l => l.members.length), [1, 2, 2]);
  assert.deepEqual(groupGems(p, rows.map((r, i) => i ? r : { ...r, gold: 1 })).map(l => l.members.length), [1, 2, 2]);
});

test("마력핵은 보유분을 한 번만 쓰고, 직접 넣은 시세를 따른다", () => {
  const p = profile([]), [core] = cores, market = { ...normalizeMarket(), prices: { [core]: 50 } };
  const rows = candidates(p).filter(r => r.kind === "phase" && [6, 7].includes(r.index));
  assert.equal(rows.length, 2);
  const cost = (settings = initialRefining) => rows.map(r => evaluate(p, market, r, false, undefined, settings).gold!);
  const plain = cost(), dear = cost(withSupply(initialRefining, core, "prices", 100));
  assert.ok(dear.every((gold, i) => gold > plain[i]));
  const held = withSupply(initialRefining, core, "stock", 10), saved = cost(held);
  saved.forEach((gold, i) => assert.ok(Math.abs(plain[i] - gold - 500) < 1e-6));
  const both = allocate(p, market, rows.map(r => evaluate(p, market, r, false, undefined, held)), false, held);
  const spent = both.rows.reduce((sum, r) => sum + r.gold!, 0);
  assert.ok(Math.abs(plain[0] + plain[1] - 500 - spent) < 1e-6);
  // Emptying the field forgets the entry.
  assert.deepEqual(withSupply(held, core, "stock", 0).stock[core] ?? 0, 0);
  assert.ok(!(supplies as readonly string[]).includes(core));
});

test("가진 수량에 0을 넣으면 없다는 답으로 남고, 비우면 지워진다", () => {
  const [stone] = supplies, none = typeStock(initialRefining, stone, "0");
  assert.equal(none.stock[stone], 0);
  assert.equal(typeStock(none, stone, "12").stock[stone], 12);
  assert.deepEqual(typeStock(none, stone, "").stock, {});
  const p = profile([]), market = { ...normalizeMarket(), prices: { [stone]: 50 } };
  const row = candidates(p).find(r => r.kind === "refine")!;
  assert.equal(evaluate(p, market, row, false, undefined, none).gold, evaluate(p, market, row, false).gold);
});

test("보상 단계와 다음 목표는 경계값에서 바뀐다", () => {
  assert.deepEqual([0, 1099.99, 1100, 4749.99, 4750, 16100, 99999].map(rewardStep), [1, 1, 2, 3, 4, 9, 9]);
  assert.ok(rewards.every((r, i) => !i || (r.cut > rewards[i - 1].cut && r.gold > rewards[i - 1].gold && r.bars > rewards[i - 1].bars)));
  assert.equal(rewardSteps.length, 8);
  assert.deepEqual(nextGoals(4635.76).map(t => t.label), ["보상 4단계", "벨가르딘 마스터", "세르카 나이트메어"]);
  assert.deepEqual(nextGoals(99999), []);
  assert.equal(entries.length, 11);
});

test("내실 점검은 읽을 수 있는 것만 적고, 다른 화면에 나오는 장착은 뺀다", () => {
  const p = profile([8, 8]);
  p.gear = [{ ...gear, id: 6, phase: 1 }, { ...gear, id: 7 }, { ...gear, id: 34 }];
  p.avatarSlots = ["무기", "머리", "상의", "하의"].map((slot, i) => ({ slot, grade: "", pct: i ? 2 : 1, name: "", icon: "" })) as Profile["avatarSlots"];
  const list = checklist(p, [
    { name: "섬의 마음", count: 104, max: 104, left: [] },
    { name: "이그네아의 징표", count: 3, max: 20, left: ["이그네아의 징표 : 베른 북부"] },
    { name: "새 수집품", count: 0, max: 5, left: [] }
  ]);
  const get = (id: string) => list.find(c => c.id === id);
  assert.equal(get("collect-섬의 마음")?.status, "done");
  assert.equal(get("collect-이그네아의 징표")?.status, "todo");
  assert.deepEqual(get("collect-이그네아의 징표")?.places, ["베른 북부"]);
  // A collection without a known reward is left out instead of guessed.
  assert.equal(get("collect-새 수집품"), undefined);
  assert.equal(get("companions")?.status, "unknown");
  assert.equal(get("pet-stat")?.status, "unknown");
  // The upgrade list and the ark grid menu show these.
  for (const id of ["phase", "polish", "slots", "avatar", "grid"]) assert.equal(get(id), undefined);
  assert.equal(get("gems")?.left, "빈 자리 9개");
  const full = { ...p, gems: Array(11).fill(p.gems[0]), engravings: Array(5).fill({ name: "원한", slot: 1, book: 0 }) } as Profile;
  assert.deepEqual(checklist(full).filter(c => c.group === "장착" && c.id !== "orb"), []);
  assert.equal(checklist({ ...p, gemsIncomplete: true }).find(c => c.id === "gems"), undefined);
  assert.equal(get("avatar-overlay"), undefined);
  assert.equal(get("passive"), undefined);
  const worn = checklist({ ...p, style: "", evidence: { rosterLevel: 76, health: 0, baseHealth: 0, healthPct: 0, points: [0, 0, 0, 0] },
    avatarSlots: [{ slot: "무기", pct: 1, unused: 2 }, { slot: "머리", pct: 0, unused: 1 }, { slot: "상의", pct: 2 }, { slot: "하의", pct: 2 }] });
  assert.deepEqual(worn.filter(c => ["avatar-overlay", "passive"].includes(c.id)).map(c => [c.status, c.left, c.places]), [
    ["todo", "기본 칸으로 옮기면 힘민지 +2%", ["무기", "머리"]], ["todo", "포인트를 쓰지 않았습니다", undefined]]);
  // The roster level only grows with time, so it is not among the things left to do.
  assert.equal(worn.find(c => c.id === "level")?.status, "later");
  assert.equal(companions.reduce((n, c) => n + c.count, 0), 40);
});
