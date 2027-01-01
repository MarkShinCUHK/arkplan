// Which of the six cells to transmute, judged by combat power instead of by a goal.
//
// Every way the rerolls can go is worked out from the last one back, so the
// advice already counts on the best choice after each result. Saving is open at
// any time and the lines kept on the item are never lost, which makes the worse
// of the two a floor. Checked against a simulation in tests/transmute-advice.test.ts.

import { infusionPower } from "./effect-power";
import { effectValue } from "./gear-values";
import { gradeRates, typeRates, type Effect } from "./infusion";
import { valued } from "./options";
import { isRelic, type Profile, type Role } from "./types";

/** What one line adds, by kind and grade. Kinds that are missing add nothing. */
export type Worth = number[][];
export type Cell = { line: number; field: "kind" | "grade" };
export type Choice = Cell & {
  /** What the lines kept in the end come to on average, compared with the lines saved now. */
  mean: number;
};
export type Outcome = {
  /** The kind or the grade that came up. Kinds without combat power are one outcome, -1. */
  value: number; chance: number;
  /** The three lines after it, compared with the lines saved now. */
  total: number;
  /** What to do then. */
  next: Cell | "save" | "drop";
};
export type Advice = {
  /** The new lines compared with the saved ones, as they are now. */
  save: number;
  /** All six cells, line by line, the kind first. Empty when no reroll is left. */
  cells: Choice[];
  /** The cell to transmute, or what to do with the lines as they are. */
  best: Choice | "save" | "drop";
  /** The best cell of another kind of choice, to show how close it is. */
  second?: Choice;
  outcomes: Outcome[];
  /** Chances that the end is better or worse than stopping now. */
  better: number; worse: number;
  /** Controllers used on average when the advice is followed. */
  used: number;
  /** One more infusion: what it adds on average when it is saved at once, and after its rerolls. */
  fresh: Fresh;
  /** Chance that one more infusion gives better lines at once. */
  beaten: number;
  /** A controller adds less than half of what it adds after an average infusion, so it is better kept. */
  spare: boolean;
};
type Fresh = { save: number; rerolled: number; used: number };

const none = valued.length, grades = gradeRates.length, faces = (none + 1) * grades;
const kindRates = [...valued.map(k => typeRates[k]), typeRates.reduce((sum, r, k) => valued.includes(k) ? sum : sum + r, 0)];
const faceOf = ({ kind, grade }: Effect) => (valued.includes(kind) ? kind : none) * grades + grade;
const faceRates = Array.from({ length: faces }, (_, f) => kindRates[Math.floor(f / grades)] * gradeRates[f % grades]);
const size = faces ** 3, place = [faces * faces, faces, 1];
const split = (at: number) => [Math.floor(at / place[0]), Math.floor(at / faces) % faces, at % faces];
/** Differences smaller than this are rounding, not a reason to spend a controller. */
const least = 1e-6;
export const mostRerolls = 3;

/** Everything about one item that does not change with the new lines. */
export type Table = {
  worth: Worth; floor: number;
  /** For 0 to 3 rerolls left: the average end of every three faces, the cell that leads there (-1 to stop) and the controllers used. */
  ends: Float64Array[]; moves: Int8Array[]; used: Float64Array[];
};

export function transmuteTable(worth: Worth, saved: Effect[]): Table {
  const line = Array.from({ length: faces }, (_, f) => worth[Math.floor(f / grades)]?.[f % grades] ?? 0);
  // A saved line that is not chosen yet counts as nothing.
  const floor = saved.reduce((sum, x) => sum + (worth[x.kind]?.[x.grade] ?? 0), 0);
  const ends = [new Float64Array(size)], moves = [new Int8Array(size).fill(-1)], used = [new Float64Array(size)];
  for (let at = 0; at < size; at++) ends[0][at] = Math.max(0, split(at).reduce((sum, f) => sum + line[f], 0) - floor);
  for (let left = 1; left <= mostRerolls; left++) {
    const end = new Float64Array(size), move = new Int8Array(size).fill(-1), spent = new Float64Array(size);
    for (let at = 0; at < size; at++) {
      const now = split(at);
      end[at] = ends[0][at];
      for (let cell = 0; cell < 6; cell++) {
        const mean = average(now, cell, ends[left - 1]);
        if (mean > end[at] + least) { end[at] = mean; move[at] = cell; }
      }
      if (move[at] >= 0) spent[at] = 1 + average(now, move[at], used[left - 1]);
    }
    ends.push(end); moves.push(move); used.push(spent);
  }
  return { worth, floor, ends, moves, used };
}

/** Where the results of one cell lie: the first of them, the step to the next, and their chances. */
function results(now: number[], cell: number) {
  const line = cell >> 1, f = now[line], base = now.reduce((sum, x, i) => i === line ? sum : sum + x * place[i], 0);
  return cell % 2 ? { first: base + Math.floor(f / grades) * grades * place[line], step: place[line], rates: gradeRates }
    : { first: base + f % grades * place[line], step: grades * place[line], rates: kindRates };
}
function average(now: number[], cell: number, of: Float64Array) {
  const { first, step, rates } = results(now, cell);
  let sum = 0;
  for (let i = 0; i < rates.length; i++) sum += rates[i] * of[first + i * step];
  return sum;
}
const cellOf = (cell: number): Cell => ({ line: cell >> 1, field: cell % 2 ? "grade" : "kind" });

const known = new WeakMap<Table, Fresh>();
function freshOf(table: Table): Fresh {
  let fresh = known.get(table);
  if (!fresh) {
    fresh = { save: 0, rerolled: 0, used: 0 };
    for (let at = 0; at < size; at++) {
      const chance = split(at).reduce((product, f) => product * faceRates[f], 1);
      fresh.save += chance * table.ends[0][at];
      fresh.rerolled += chance * table.ends[mostRerolls][at];
      fresh.used += chance * table.used[mostRerolls][at];
    }
    known.set(table, fresh);
  }
  return fresh;
}

/** What to do with three new lines that are not saved yet. left counts only rerolls there is a controller for. */
export function transmuteAdvice(table: Table, lines: Effect[], left: number): Advice {
  const now = lines.map(faceOf), at = now.reduce((sum, f, i) => sum + f * place[i], 0), turns = Math.min(mostRerolls, Math.max(0, left));
  const total = (at: number) => split(at).reduce((sum, f) => sum + (table.worth[Math.floor(f / grades)]?.[f % grades] ?? 0), 0) - table.floor;
  const stop = (at: number) => total(at) > least ? "save" as const : "drop" as const;
  const save = total(at), fresh = freshOf(table);
  let beaten = 0;
  for (let to = 0; to < size; to++) if (total(to) > save + least) beaten += split(to).reduce((product, f) => product * faceRates[f], 1);
  const cells = turns ? Array.from({ length: 6 }, (_, cell): Choice => ({ ...cellOf(cell), mean: average(now, cell, table.ends[turns - 1]) })) : [];
  const first = table.moves[turns][at], order = [...cells].sort((a, b) => b.mean - a.mean);
  const advice: Advice = { save, cells, best: stop(at), second: order[0], outcomes: [], better: 0, worse: 0, used: 0, fresh, beaten, spare: false };
  if (first < 0) return advice;

  const { first: start, step, rates } = results(now, first), best = cells[first], used = table.used[turns][at], keep = table.ends[0][at];
  const outcomes = rates.map((chance, i): Outcome => {
    const to = start + i * step, move = table.moves[turns - 1][to];
    return { value: first % 2 || i < none ? i : -1, chance, total: total(to), next: move < 0 ? stop(to) : cellOf(move) };
  });
  // The chances of ending above or below what is there now.
  let better = 0, worse = 0;
  (function follow(at: number, turn: number, chance: number) {
    const move = table.moves[turn][at];
    if (move < 0) {
      const end = table.ends[0][at] - keep;
      if (end > least) better += chance;
      else if (end < -least) worse += chance;
      return;
    }
    const to = results(split(at), move);
    to.rates.forEach((rate, i) => follow(to.first + i * to.step, turn - 1, chance * rate));
  })(at, turns, 1);
  return { ...advice, best, second: order.find(c => c !== best), outcomes, better, worse, used,
    spare: (best.mean - keep) / used < .5 * (fresh.rerolled - fresh.save) / fresh.used };
}

/** Combat power of one line on this item at a phase, or null when the character lacks what it takes. */
export function lineWorth(p: Profile, id: number, phase: number): Worth | null {
  const power = infusionPower(p, id);
  if (!power) return null;
  const at = Math.max(1, phase), bare = power({ phase: at, effects: [] });
  // Three of a kind at once, because the result has two decimals only.
  return valued.map(kind => gradeRates.map((_, grade) => (power({ phase: at, effects: Array<Effect>(3).fill({ kind, grade }) }) - bare) / 3));
}

/** Percent of the combat power for 1% of skill power, 1% of skill damage, 1 basic attack power and 1 main stat.
 * The middle of what the characters checked on 2027-01-02 came to, for when none is loaded. */
const usual = { dealer: [.98, .74, .00028, .000032], support: [3.5, 2.6, 0, 0] };
export function usualWorth(id: number, phase: number, role: Role = "dealer"): Worth {
  return valued.map(kind => gradeRates.map((_, grade) => usual[role][kind] * effectValue({ kind, grade }, Math.max(1, phase), isRelic(id), role)));
}

/** The items a slot name on the screen can stand for, as numbered in slots. */
const itemsOf = [[6], [7, 8], [9, 10], [26], [35], [37]];
const same = (a: Effect[], b: Effect[]) => a.length === b.length && a.every((x, i) => x.kind === b[i].kind && x.grade === b[i].grade);
/** Earrings and rings come in pairs with one name, so the phase and the saved lines tell which one is open. */
export function itemOf(part: number, p?: Profile, phase?: number | null, saved?: Effect[] | null) {
  const items = itemsOf[part];
  if (!p) return items[0];
  const score = (id: number) => {
    const gear = p.gear.find(g => g.id === id);
    return gear ? Number(!!saved && same(gear.effects ?? [], saved)) * 2 + Number(gear.phase === phase) : -1;
  };
  return items.reduce((a, b) => score(b) > score(a) ? b : a);
}
