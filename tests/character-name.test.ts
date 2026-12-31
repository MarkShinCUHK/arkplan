import { strict as assert } from "node:assert";
import { test } from "node:test";
import { isName, isUnfinished } from "../lib/growth/character-name";

test("한글을 조합하는 중이거나 한 글자뿐이면 아직 조회하지 않는다", () => {
  for (const name of ["", "ㅇ", "아", "아ㅋ", "아크ㅍ", "ㅏ아크"]) assert.ok(isUnfinished(name), name);
  for (const name of ["아크", "아크플랜", "Ark", "아크1"]) assert.ok(!isUnfinished(name) && isName(name), name);
});

test("조합이 끝났어도 이름에 쓸 수 없는 글자가 있으면 캐릭터명이 아니다", () => {
  for (const name of ["아크!", "아 크", "a".repeat(25)]) assert.ok(!isUnfinished(name) && !isName(name), name);
});
