import type { Comparison } from "./cost";
import type { Line } from "./gem-groups";
import { powerPlanner, total } from "./plan";
import { estimate } from "./power";
import { difficulties, entries, raids, rewardSteps, type Threshold } from "./thresholds";
import { isProgress, type Profile } from "./types";

/** The next raid the combat power does not open yet, or the next reward step once every raid is open. */
export function nextStop(power: number): Threshold | undefined {
  return entries.find(t => t.cut > power) ?? rewardSteps.find(t => t.cut > power);
}

/** The hardest difficulty of each raid that is open now, hardest first. */
export function openRaids(power: number) {
  return raids.flatMap(({ name, cuts }) => {
    const reached = cuts.filter(cut => cut <= power).length;
    return reached ? [{ name, difficulty: difficulties[reached - 1], cut: cuts[reached - 1] }] : [];
  }).sort((a, b) => b.cut - a.cut);
}

/** The cuts of either kind around a combat power, lowest first, for a scale that shows where it stands. */
export function cutsAround(power: number, before = 2, after = 4): Threshold[] {
  const all = [...entries, ...rewardSteps].sort((a, b) => a.cut - b.cut);
  const next = all.filter(t => t.cut > power).slice(0, after);
  return [...all.filter(t => t.cut <= power).slice(-before - after + next.length), ...next];
}

/** Which cuts have room for a name on a scale. Raids and rewards sit in rows of their own, and the next stop goes first.
 *  `place` gives a position in percent, `gap` the least distance between two names in the same row. */
export function roomFor(cuts: Threshold[], place: (cut: number) => number, gap: number, now?: number) {
  const shown = new Set<Threshold>();
  const ahead = now === undefined ? cuts : cuts.filter(t => t.cut > now);
  const order = now === undefined ? cuts : [...ahead.slice(0, 2), ...cuts.filter(t => t.cut <= now).reverse(), ...ahead.slice(2)];
  for (const t of order) {
    if ([...shown].every(x => x.kind !== t.kind || Math.abs(place(x.cut) - place(t.cut)) >= gap)) shown.add(t);
  }
  return shown;
}

/** Places upgrades by gold per point, cheapest first. Upgrades that need materials instead are left out. */
export function valueRanks(rows: Comparison[]) {
  const ranks = new Map<string, number>();
  rows.filter(r => !isProgress(r.kind) && r.efficiency !== null && r.gain > 0)
    .sort((a, b) => a.efficiency! - b.efficiency!).forEach((r, i) => ranks.set(r.id, i + 1));
  return ranks;
}

/** Where every material upgrade together leads. They need 비법서, 실링 or the same item, which have no market price. */
export function materialReach(p: Profile, groups: Comparison[][]) {
  const rows = groups.filter(g => isProgress(g[0].kind)).map(g => g[g.length - 1]);
  return rows.length ? { count: rows.length, rows, ...total(p, rows) } : null;
}

/** The combat power after each upgrade when they are done in this order. */
export function climb(p: Profile, rows: Comparison[]) {
  return rows.map((_, i) => total(p, rows.slice(0, i + 1)).power);
}

/** Upgrades with a gold price, the least gold per point first. A line of equal gems takes one place. */
export function bestValue(lines: Line[]) {
  return lines.filter(({ row }) => !isProgress(row.kind) && row.efficiency !== null && row.gain > 0)
    .sort((a, b) => a.row.efficiency! - b.row.efficiency!);
}

/** The plan as steps to follow. A grouped gem step spends every stone in that line. Each step is the best
 * gain for its gold among what is left, measured after the steps before it, since upgrades strengthen each other.
 * What takes materials or has no price comes last. Preserve the allocation order when two pieces may draw
 * from the same inventory.
 * cost and gain belong to the step, power and gold are the totals once it is done. */
export function planRoute(p: Profile, lines: Line[], hasInventory: boolean) {
  const left = [...lines], applied: Comparison[] = [];
  const costOf = ({ row, members }: Line) => row.gold === null ? null : row.gold * members.length;
  const byGold = (l: Line) => !isProgress(l.row.kind) && l.row.gold !== null;
  let before = p.power;
  function best() {
    const priced = left.filter(byGold);
    if (hasInventory || !priced.length) return left[0];
    const rate = (l: Line) => costOf(l)! / Math.max(estimate(p, [...applied, ...l.members]).power - before, .001);
    return priced.map(line => ({ line, rate: rate(line) })).reduce((a, b) => b.rate < a.rate ? b : a).line;
  }
  return lines.map(() => {
    const line = best();
    left.splice(left.indexOf(line), 1);
    applied.push(...line.members);
    const after = total(p, applied), gain = Math.round((after.power - before) * 100) / 100;
    before = after.power;
    return { line, gain, cost: costOf(line), power: after.power, gold: after.missing ? null : after.gold };
  });
}

/** What the target costs when nothing is fixed by hand. Compared with a plan built around picked items, it shows what they add. */
export function freeCost(p: Profile, rows: Comparison[], target: number) {
  const best = powerPlanner(p, rows, [])?.cheapest(target);
  return best ? total(p, best).gold : null;
}
