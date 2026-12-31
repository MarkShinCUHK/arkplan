import assert from "node:assert/strict";
import { test } from "node:test";
import { finish, follow, keepLast, share, type Work } from "../lib/growth/work";

let made = 0;
function* count(rows: number[], times: number): Work<number> {
  made++;
  for (let i = 1; i <= 4; i++) yield i / 4;
  return rows.reduce((a, b) => a + b, 0) * times;
}

test("미리 나눠 계산한 답은 화면이 물을 때 다시 계산하지 않는다", () => {
  const sum = keepLast(count);
  assert.equal(finish(sum.inParts([1, 2], 3)), 9);
  assert.equal(sum.now([1, 2], 3), 9);
  assert.equal(made, 1);
  assert.equal(sum.now([1, 3], 3), 12);
  assert.equal(made, 2);
});

test("나눈 계산의 진행률은 맡은 구간 안에서만 오른다", () => {
  const seen: number[] = [], work = share(count([1], 1), .5, 1);
  for (let step = work.next(); !step.done; step = work.next()) seen.push(step.value);
  assert.deepEqual(seen, [.625, .75, .875, 1]);
});

test("진행률은 1에서 100까지 오르기만 하고, 멈추면 끝났다고 하지 않는다", async () => {
  const seen: number[] = [];
  assert.equal(await follow(count([1], 1), n => seen.push(n), () => false, 60), true);
  assert.ok(seen[0] >= 1 && seen.at(-1) === 100 && seen.length > 2);
  assert.ok(seen.every((n, i) => !i || n >= seen[i - 1]));
  assert.equal(await follow(count([1], 1), () => {}, () => true, 60), false);
});
