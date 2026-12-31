import { infusionPower } from "./effect-power";
import { grades, gradeRates, typeRates } from "./infusion";
import type { Profile } from "./types";

/** The kinds of infusion lines that raise combat power, as numbered in kinds. The other three only add mana or defence. */
export const valued = [0, 1, 2, 3];
/** 하급 to 최상급. A goal of 최하급 would accept nearly anything. */
export const goalGrades = [1, 2, 3, 4];

/** How many lines of each kind and grade a roll holds on average. */
export type Mix = number[][];
export type OptionGoal = {
  /** So many lines of 스킬 위력 or 스킬 피해, each at least this grade, or any three lines worth as much.
   * No lines: whatever is better than the ones worn. */
  lines: number; grade: number;
  /** Of one infusion. */
  chance: number;
  mix: Mix;
  /** What the lines of an accepted roll are worth on average, and what it takes to be accepted. */
  mean: number; least: number;
  /** Its number among the stages of the item. 0: the lines worn are worth as much already, or it is too rare to plan with. */
  stage: number;
};
export type Options = {
  phase: number;
  /** Combat power of one line by kind and grade, on this item at its phase. */
  worth: number[][];
  /** What the three lines worn come to. */
  now: number;
  /** By grade, then by number of lines. */
  goals: OptionGoal[][];
  /** From anything better up to the rarest goal that is worth planning with. */
  stages: OptionGoal[];
};
/** A goal that takes more infusions than this on average is shown, but never planned with. */
export const rarest = 10000;

const dead = 1 - valued.reduce((sum, kind) => sum + typeRates[kind], 0);
const faces = [...valued.flatMap(kind => gradeRates.map((rate, grade) => ({ kind, grade, chance: typeRates[kind] * rate }))), { kind: -1, grade: 0, chance: dead }];
/** Every unordered roll of three lines, with the chance of all its orders. */
const rolls = faces.flatMap((a, i) => faces.slice(i).flatMap((b, j) => faces.slice(i + j).map(c => ({
  lines: [a, b, c].filter(x => x.kind >= 0),
  chance: a.chance * b.chance * c.chance * (a === c ? 1 : a === b || b === c ? 3 : 6)
}))));

function solve(p: Profile, id: number): Options | null {
  const gear = p.gear.find(g => g.id === id), power = infusionPower(p, id);
  if (!gear || !power) return null;
  // The first infusion of a bare item brings it to phase 1.
  const phase = Math.max(1, gear.phase), none = power({ phase, effects: [] });
  // Three of a kind at once, because the result has two decimals only.
  const worth = valued.map(kind => gradeRates.map((_, grade) => (power({ phase, effects: Array(3).fill({ kind, grade }) }) - none) / 3));
  const value = (lines: { kind: number; grade: number }[]) => lines.reduce((sum, x) => sum + (worth[x.kind]?.[x.grade] ?? 0), 0);
  const now = value(gear.effects ?? []);
  const goal = (lines: number, grade: number, least: number): OptionGoal => ({ lines, grade, least, chance: 0, mix: [], mean: 0, stage: 0 });
  const goals = goalGrades.map(grade => [1, 2, 3].map(lines => goal(lines, grade, lines * Math.min(worth[0][grade], worth[1][grade]))));
  // From the best roll down. Each goal is met once the next roll would be worth less than it asks for.
  const order = [...goals.flat(), goal(0, 0, now + .01)].sort((a, b) => b.least - a.least);
  const sorted = rolls.map(r => ({ ...r, value: value(r.lines) })).sort((a, b) => b.value - a.value);
  const mix = worth.map(x => x.map(() => 0));
  let chance = 0, sum = 0, i = 0;
  for (const goal of order) {
    for (; i < sorted.length && sorted[i].value >= goal.least - 1e-6; i++) {
      const roll = sorted[i];
      chance += roll.chance; sum += roll.chance * roll.value;
      for (const { kind, grade } of roll.lines) mix[kind][grade] += roll.chance;
    }
    Object.assign(goal, { chance, mean: sum / chance, mix: mix.map(x => x.map(n => n / chance)) });
  }
  const stages: OptionGoal[] = [];
  for (const goal of order.reverse()) {
    if (goal.least < now + .01 || !(goal.chance * rarest >= 1)) continue;
    // Goals that the same rolls meet are one stage.
    if (stages.at(-1)?.chance !== goal.chance) stages.push(goal);
    goal.stage = stages.length;
  }
  return { phase, worth, now, goals, stages };
}

export const optionLabel = ({ lines, grade }: OptionGoal) => lines ? grades[grade].replace("급", "") + " " + lines + "줄" : "더 좋게";
// A loaded profile never changes, and every price change asks again.
const known = new WeakMap<Profile, Map<number, Options | null>>();
export function optionsOf(p: Profile, id: number) {
  const items = known.get(p) ?? new Map<number, Options | null>();
  known.set(p, items);
  if (!items.has(id)) items.set(id, solve(p, id));
  return items.get(id)!;
}
