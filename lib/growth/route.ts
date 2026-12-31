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

/** Upgrades with a gold price, the least gold per point first. A line of equal gems takes one place. */
export function bestValue(lines: Line[]) {
  return lines.filter(({ row }) => !isProgress(row.kind) && row.efficiency !== null && row.gain > 0)
    .sort((a, b) => a.row.efficiency! - b.row.efficiency!);
}

/** The stages on the way to a planned row, each counted from where the character is now. The row itself is the last.
 * An avatar is bought at the grade wanted, not grade after grade. A stage that costs no less than a later one is skipped. */
export function stagesTo(group: Comparison[], row: Comparison) {
  if (row.kind === "avatar" || row.gridSwap) return [row];
  const stages = [row], every = isProgress(row.kind) || row.gold === null;
  for (const r of group.filter(r => r.to < row.to).sort((a, b) => b.to - a.to)) {
    if (every || r.gold !== null && r.gold < stages[0].gold!) stages.unshift(r);
  }
  return stages;
}

/** The plan as steps to follow, one stage each. A step for equal gems raises every one of them.
 * Next comes what gives the most for its gold among what is left, measured after the steps before it, since upgrades
 * strengthen each other. A stage may open cheaper ones behind it, so a row is judged by the best run of its next stages.
 * What takes materials or has no price comes last. With an inventory the order of the allocation stays,
 * because two pieces may draw from the same materials.
 * cost and gain belong to the step, power and gold are the totals once it is done. back is the stage to return to without it. */
export function planRoute(p: Profile, lines: Line[], hasInventory: boolean, stagesOf: (row: Comparison) => Comparison[] = row => [row]) {
  const items = lines.map(line => ({ line, stages: stagesOf(line.row), done: 0 }));
  type Item = typeof items[number];
  const at = ({ line, stages }: Item, n: number) => !n ? [] : n === stages.length ? line.members
    : line.members.map(m => ({ ...stages[n - 1], id: m.id, index: m.index, name: m.name }));
  const spent = ({ line, stages }: Item, n: number) => !n ? 0 : stages[n - 1].gold === null ? null : stages[n - 1].gold! * line.members.length;
  const byGold = ({ line: { row } }: Item) => !isProgress(row.kind) && row.gold !== null;
  let before = p.power;
  function next() {
    const left = items.filter(x => x.done < x.stages.length), priced = left.filter(byGold);
    let best = { item: left[0], to: left[0].stages.length, rate: Infinity };
    if (hasInventory || !priced.length) return best;
    for (const item of priced) {
      const others = items.flatMap(x => x === item ? [] : at(x, x.done));
      for (let to = item.done + 1; to <= item.stages.length; to++) {
        const rate = (spent(item, to)! - spent(item, item.done)!) / Math.max(estimate(p, [...others, ...at(item, to)]).power - before, .001);
        if (rate < best.rate) best = { item, to, rate };
      }
    }
    return best;
  }
  const steps = [];
  while (items.some(x => x.done < x.stages.length)) {
    const { item, to } = next(), { line: { row, members }, stages } = item;
    while (item.done < to) {
      const prev = spent(item, item.done), back = item.done ? stages[item.done - 1].to : undefined;
      item.done++;
      const now = spent(item, item.done), after = total(p, items.flatMap(x => at(x, x.done)));
      const gain = Math.round((after.power - before) * 100) / 100, cost = now === null || prev === null ? null : now - prev;
      before = after.power;
      const step = { ...stages[item.done - 1], from: back ?? row.from, name: row.kind === "gem" && back ? back + "레벨 보석" : row.name };
      steps.push({ line: { row: step, members }, back, gain, cost, power: after.power, gold: after.missing ? null : after.gold });
    }
  }
  return steps;
}

export type RouteStep = ReturnType<typeof planRoute>[number];

/** Stages of one item that follow each other become one step. What comes back later, after something else, stays its own. */
export function joinSteps(steps: RouteStep[]) {
  const runs: (RouteStep & { stages: number })[] = [];
  for (const step of steps) {
    const last = runs.at(-1);
    if (last?.line.row.id !== step.line.row.id) { runs.push({ ...step, stages: 1 }); continue; }
    const { from, name } = last.line.row;
    runs[runs.length - 1] = {
      ...step, back: last.back, stages: last.stages + 1, line: { ...step.line, row: { ...step.line.row, from, name } },
      gain: Math.round((last.gain + step.gain) * 100) / 100, cost: last.cost === null || step.cost === null ? null : last.cost + step.cost
    };
  }
  return runs;
}

/** What the target costs when nothing is fixed by hand. Compared with a plan built around picked items, it shows what they add. */
export function freeCost(p: Profile, rows: Comparison[], target: number) {
  const best = powerPlanner(p, rows, [])?.cheapest(target);
  return best ? total(p, best).gold : null;
}
