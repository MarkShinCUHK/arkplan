import { strict as assert } from "node:assert";
import { test } from "node:test";
import { gradeRates, typeRates, type Effect } from "../lib/growth/infusion";
import { itemOf, transmuteAdvice, transmuteTable, usualWorth, type Table } from "../lib/growth/transmute-advice";
import type { Profile } from "../lib/growth/types";
import { orderText, reasonsFor } from "../app/growth/transmute-words";

const e = (kind: number, grade: number): Effect => ({ kind, grade });
// The lines of a real screen: bracelet, phase 2.
const saved = [e(2, 2), e(5, 0), e(6, 2)], lines = [e(6, 0), e(2, 4), e(0, 1)];
const worth = usualWorth(26, 2), table = transmuteTable(worth, saved);
const total = (all: Effect[], t: Table = table) => all.reduce((sum, x) => sum + (t.worth[x.kind]?.[x.grade] ?? 0), 0) - t.floor;
const close = (a: number, b: number, give: number) => assert.ok(Math.abs(a - b) < give, a + " ≠ " + b);

/** A small generator with a seed, so the simulation is the same every time. */
function dice(seed: number) {
  return () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const draw = (rates: number[], roll: number) => { let i = 0; while (i < rates.length - 1 && (roll -= rates[i]) >= 0) i++; return i; };

test("추천대로 끝까지 변성한 모의실험의 평균과 확률이 계산과 같음", () => {
  const random = dice(7), turns = 120000;
  for (const start of [lines, [e(4, 3), e(1, 2), e(3, 0)], [e(5, 1), e(6, 1), e(4, 4)]]) {
    const advice = transmuteAdvice(table, start, 3), base = Math.max(0, total(start));
    let sum = 0, better = 0, worse = 0, used = 0;
    const known = new Map<string, ReturnType<typeof transmuteAdvice>["best"]>();
    for (let n = 0; n < turns; n++) {
      let now = start, left = 3;
      for (; left; left--) {
        const key = left + now.map(x => x.kind * 5 + x.grade).join();
        if (!known.has(key)) known.set(key, transmuteAdvice(table, now, left).best);
        const best = known.get(key)!;
        if (typeof best === "string") break;
        const value = draw(best.field === "kind" ? typeRates : gradeRates, random());
        now = now.map((x, i) => i === best.line ? { ...x, [best.field]: value } : x);
        used++;
      }
      const end = Math.max(0, total(now));
      sum += end; better += Number(end > base + 1e-6); worse += Number(end < base - 1e-6);
    }
    assert.ok(typeof advice.best !== "string");
    close(sum / turns, advice.best.mean, .004);
    close(better / turns, advice.better, .006);
    close(worse / turns, advice.worse, .006);
    close(used / turns, advice.used, .01);
  }
});

test("한 번 남으면 칸마다 결과의 평균, 저장된 옵션 아래로는 내려가지 않음", () => {
  const { cells } = transmuteAdvice(table, lines, 1);
  cells.forEach(({ line, field, mean }) => {
    const rates = field === "kind" ? typeRates : gradeRates;
    close(mean, rates.reduce((sum, rate, value) => sum + rate * Math.max(0, total(lines.map((x, i) => i === line ? { ...x, [field]: value } : x))), 0), 1e-9);
  });
});

test("실제 화면: 셋째 줄 등급을 먼저, 상급이 나오면 첫째 줄 종류", () => {
  const advice = transmuteAdvice(table, lines, 3);
  assert.deepEqual([typeof advice.best !== "string" && advice.best.line, typeof advice.best !== "string" && advice.best.field], [2, "grade"]);
  assert.equal(orderText(advice), "세 번째 줄 등급을 변성하세요");
  assert.deepEqual(advice.outcomes.map(o => typeof o.next === "string" ? o.next : o.next.line + o.next.field), ["2grade", "2grade", "2grade", "0kind", "0kind"]);
  close(advice.outcomes.reduce((sum, o) => sum + o.chance, 0), 1, 1e-9);
  const say = { amount: (n: number) => n.toFixed(2) + "%", support: false };
  const why = reasonsFor(advice, lines, worth, 3, say);
  assert.ok(why[0].startsWith("스킬 위력은 지금 하급이라") && why[1].includes("두 번째 줄 기본 공격력은 이미 최상급이라"));
  const kind = transmuteAdvice(table, [e(6, 0), e(2, 4), e(0, 4)], 2);
  assert.ok(reasonsFor(kind, [e(6, 0), e(2, 4), e(0, 4)], worth, 2, say)[0].startsWith("마법 방어력은 전투력이 없는 옵션이라 잃을 게 없어요."));
});

test("더 돌릴 수 없거나 얻을 게 없으면 저장·재주입·제어기 아끼기를 알림", () => {
  assert.equal(transmuteAdvice(table, lines, 0).best, "save");
  assert.equal(transmuteAdvice(table, [e(4, 0), e(5, 0), e(6, 0)], 0).best, "drop");
  assert.equal(orderText(transmuteAdvice(table, [e(0, 4), e(0, 4), e(0, 4)], 3)), "그만하고 저장하세요");
  // Good lines are saved already and the new ones have little hope.
  const strong = transmuteTable(worth, [e(0, 3), e(1, 2), e(3, 1)]), poor = transmuteAdvice(strong, [e(4, 0), e(5, 0), e(6, 0)], 3);
  assert.ok(poor.spare && poor.save < 0);
  assert.equal(orderText(poor), "제어기는 아끼고 다시 주입하세요");
  close(transmuteAdvice(table, [e(0, 4), e(0, 4), e(0, 4)], 0).beaten, 0, 1e-12);
});

test("저장된 옵션을 고르지 않았거나 고르는 중이면 그 줄은 없는 것으로 봄", () => {
  const blank = e(-1, -1), sum = total(lines) + table.floor;
  for (const now of [[blank, blank, blank], [e(0, -1), e(-1, 4), blank]]) {
    const open = transmuteTable(worth, now);
    assert.equal(open.floor, 0);
    close(transmuteAdvice(open, lines, 3).save, sum, 1e-9);
  }
  close(transmuteTable(worth, [e(0, 2), blank, e(3, -1)]).floor, worth[0][2], 1e-9);
});

test("귀걸이·반지는 저장된 옵션과 위상으로 어느 쪽인지 고름", () => {
  const gear = (id: number, phase: number, effects: Effect[]) => ({ id, phase, effects });
  const p = { gear: [gear(9, 2, lines), gear(10, 3, saved), gear(26, 1, saved)] } as unknown as Profile;
  assert.equal(itemOf(2, p, 2, null), 9);
  assert.equal(itemOf(2, p, 3, null), 10);
  assert.equal(itemOf(2, p, 2, saved), 10);
  assert.equal(itemOf(3, p), 26);
  assert.equal(itemOf(1), 7);
});
