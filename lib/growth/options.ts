import { infusionPower } from "./effect-power";
import { grades, gradeRates, jointTries, matches, typeRates, type Effect, type OptionRule } from "./infusion";
import { infusionStage, infusionTo } from "./stages";
import type { Profile } from "./types";

/** The kinds of infusion lines that raise combat power, as numbered in kinds. The other three only add mana or defence. */
export const valued = [0, 1, 2, 3];
/** How many lines of each kind and grade a roll holds on average. */
export type Mix = number[][];
export type OptionGoal = {
  lines: Effect[];
  /** Only these lines will do, each in its grade or a better one. Otherwise any three lines worth as much together will. */
  exact: boolean;
  /** What a roll has to be worth. */
  least: number;
  /** Of one infusion. */
  chance: number;
  /** The average roll that is accepted, and what it is worth. */
  mix: Mix; mean: number;
};
export type Options = {
  /** The phase the lines are valued at: the one worn, or the first for a bare item. */
  phase: number;
  /** Combat power of one line by kind and grade. */
  worth: number[][];
  /** What the three lines worn come to. */
  now: number;
  /** The number of a set of lines, from the least worth up. 0 when it is no better than the lines worn. */
  rankOf: (lines: Effect[]) => number;
  /** The same whatever is worn. exact: for these very lines, one number up. */
  rankForComparison: (lines: Effect[], exact?: boolean) => number;
  goalOf: (rank: number) => OptionGoal;
  /** The stages to plan with. Each goes one phase further than the one before, or asks for better lines. */
  stages: number[];
};
/** A goal that takes more infusions than this on average is never planned with, unless the reader picks it. */
export const rarest = 10000;
export const lastPhase = 11;

/** The popup and the standalone calculator must accept the same set of rolls. */
export function valueRule(options: Options, lines: Effect[]): OptionRule | undefined {
  if (!lines.length || lines.some(x => !valued.includes(x.kind))) return;
  const rank = options.rankForComparison(lines);
  if (!rank) return;
  const { least, chance } = options.goalOf(rank);
  return {
    chance,
    accepts: roll => roll.reduce((sum, x) => sum + (options.worth[x.kind]?.[x.grade] ?? 0), 0) >= least - 1e-6
  };
}
/** Stages further apart than this in infusions get one more between them. */
const gap = 1.5;

const faces = [...valued.flatMap(kind => gradeRates.map((rate, grade) => ({ kind, grade, chance: typeRates[kind] * rate }))),
  { kind: -1, grade: 0, chance: 1 - valued.reduce((sum, kind) => sum + typeRates[kind], 0) }];
/** Every unordered roll of three lines, with the chance of all its orders. */
const rolls = faces.flatMap((a, i) => faces.slice(i).flatMap((b, j) => faces.slice(i + j).map(c => ({
  lines: [a, b, c].filter(x => x.kind >= 0).map(({ kind, grade }): Effect => ({ kind, grade })),
  chance: a.chance * b.chance * c.chance * (a === c ? 1 : a === b || b === c ? 3 : 6)
})))).filter(r => r.lines.length);
const nameOf = (lines: Effect[]) => lines.map(x => x.kind * 5 + x.grade).sort((a, b) => a - b).join();
const plain = (lines: Effect[]) => 10 * new Set(lines.map(x => x.kind * 5 + x.grade)).size + lines.length;

function solve(p: Profile, id: number): Options | null {
  const gear = p.gear.find(g => g.id === id), power = infusionPower(p, id);
  if (!gear || !power) return null;
  // The first infusion of a bare item brings it to phase 1.
  const phase = Math.max(1, gear.phase), none = power({ phase, effects: [] });
  // Three of a kind at once, because the result has two decimals only.
  const three = (phase: number, line: Effect) => power({ phase, effects: Array(3).fill(line) });
  const worth = valued.map(kind => gradeRates.map((_, grade) => (three(phase, { kind, grade }) - none) / 3));
  const value = (lines: Effect[]) => lines.reduce((sum, x) => sum + (worth[x.kind]?.[x.grade] ?? 0), 0);
  const now = value(gear.effects ?? []);
  const order = rolls.map(r => ({ ...r, value: value(r.lines), reach: 0 })).sort((a, b) => a.value - b.value);
  /** The first roll that is worth as much as this one. */
  const start = (i: number) => { while (i && order[i - 1].value >= order[i].value - 1e-6) i--; return i; };
  let reach = 0;
  for (let i = order.length - 1; i >= 0; i--) order[i].reach = reach += order[i].chance;
  // Two numbers for each: one for anything worth as much, the next for the lines themselves.
  const ranks = new Map(order.map((r, i) => [nameOf(r.lines), 2 * (i + 1)]));
  const goals = new Map<number, OptionGoal>();
  function goalOf(rank: number) {
    let goal = goals.get(rank);
    if (!goal) {
      const own = (rank >> 1) - 1, exact = rank % 2 === 1, from = start(own), { lines } = order[own], mix = worth.map(x => x.map(() => 0));
      const good = exact ? order.filter(r => matches(r.lines, lines)) : order.slice(from);
      const chance = exact ? good.reduce((sum, r) => sum + r.chance, 0) : order[from].reach;
      let sum = 0;
      for (const roll of good) {
        sum += roll.chance * roll.value;
        for (const { kind, grade } of roll.lines) mix[kind][grade] += roll.chance / chance;
      }
      goals.set(rank, goal = { lines, exact, least: order[from].value, chance, mix, mean: sum / chance });
    }
    return goal;
  }

  // Of the goals that take about as long as each other, the one that is said in the fewest words.
  const rungs = new Map<number, { rank: number; words: number }>();
  order.forEach((r, i) => {
    if (r.value < now + .01 || r.reach * rarest < 1 || r.lines.some(x => x.kind > 1 || !x.grade)) return;
    const time = Math.floor(-2 * Math.log2(r.reach)), words = plain(r.lines);
    if ((rungs.get(time)?.words ?? Infinity) > words) rungs.set(time, { rank: 2 * (i + 1), words });
  });
  const goalsUp = [0, ...[...rungs.values()].map(r => r.rank).sort((a, b) => a - b)];
  // Lines grow with the phase, all at nearly the same rate.
  const top: Effect = { kind: 0, grade: 4 }, base = three(phase, top) - none;
  const grown = Array.from({ length: lastPhase + 1 }, (_, to) => {
    const bare = to ? power({ phase: to, effects: [] }) : none;
    return { bare, scale: to ? (three(to, top) - bare) / base : 1 };
  });
  const at = (to: number, rank: number) => ({ to, rank, tries: jointTries(gear.phase, to, rank ? goalOf(rank).chance : undefined),
    gain: grown[to].bare + grown[to].scale * (rank ? goalOf(rank).mean : now) });
  type Stage = ReturnType<typeof at>;
  const better = (last: Stage, most = Infinity) => goalsUp.filter(rank => rank > last.rank && rank <= most).map(rank => at(last.to, rank));
  const steepest = (from: Stage, all: Stage[]) => {
    const rate = (x: Stage) => (x.gain - from.gain) / Math.max(x.tries - from.tries, 1e-9);
    return all.reduce((a, b) => rate(b) > rate(a) ? b : a);
  };
  /** Always on to what gives the most for one more infusion: the next phase, or better lines at this one. */
  const way: Stage[] = [at(gear.phase, 0)];
  for (;;) {
    const last = way.at(-1)!, next = [...last.to < lastPhase ? [at(last.to + 1, last.rank)] : [], ...last.to ? better(last) : []];
    if (!next.length) break;
    const to = steepest(last, next);
    // A small budget may not reach that far, so a long way gets a stop in between.
    for (let from = last; from.tries && to.tries > gap * from.tries;) {
      const stops = better(from, to.to === from.to ? to.rank : 0).filter(x => x.tries * gap <= to.tries * 1.0001 && x.tries >= from.tries * gap && x.gain < to.gain);
      if (!stops.length) break;
      way.push(from = steepest(from, stops));
    }
    way.push(to);
  }
  const stages = way.slice(1).map(x => infusionTo(x.to, x.rank));
  const rankForComparison = (lines: Effect[], exact = false) => {
    const rank = ranks.get(nameOf(lines.filter(x => valued.includes(x.kind)))) ?? 0;
    return rank && rank + Number(exact);
  };
  return { phase, worth, now, goalOf, stages, rankForComparison, rankOf(lines) {
    const rank = rankForComparison(lines);
    return rank && goalOf(rank).least >= now + .01 ? rank : 0;
  } };
}

// A loaded profile never changes, and every price change asks again.
const known = new WeakMap<Profile, Map<number, Options | null>>();
export function optionsOf(p: Profile, id: number) {
  const items = known.get(p) ?? new Map<number, Options | null>();
  known.set(p, items);
  if (!items.has(id)) items.set(id, solve(p, id));
  return items.get(id)!;
}

/** What a stage of an infused item stands for. Without a goal the lines worn are kept. */
export function infusionGoal(p: Profile, id: number, to: number) {
  const { phase, rank } = infusionStage(to);
  return { phase, goal: rank ? optionsOf(p, id)!.goalOf(rank) : undefined };
}

const kindNames = ["위력", "피해", "기본 공격력", "힘민지"];
export const shortGrade = (grade: number) => grades[grade].replace("급", "");
/** 위력 상 + 피해 하, or 피해 상 2줄. */
export function linesText(lines: Effect[]) {
  const counts = new Map<string, number>();
  for (const { kind, grade } of [...lines].sort((a, b) => b.grade - a.grade || a.kind - b.kind)) {
    const text = kindNames[kind] + " " + shortGrade(grade);
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return [...counts].map(([text, n]) => n > 1 ? text + " " + n + "줄" : text).join(" + ");
}
/** 위력 상 1줄: what an infusion is after when it is not the phase. */
export const wantedText = (lines: Effect[]) => linesText(lines) + (lines.length === 1 ? " 1줄" : "");
/** The kind of all lines in one short word. */
export const kindText = (lines: Effect[]) => new Set(lines.map(x => x.kind)).size > 1 ? "옵션" : ["위력", "피해", "공격력", "힘민지"][lines[0].kind];
/** The grades alone, for a narrow place: 상+하, or 상 2줄. */
export function gradesText(lines: Effect[]) {
  const all = lines.map(x => x.grade).sort((a, b) => b - a);
  return new Set(all).size === 1 ? shortGrade(all[0]) + " " + all.length + "줄" : all.map(shortGrade).join("+");
}
