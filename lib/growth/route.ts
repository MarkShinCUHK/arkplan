import type { Comparison } from "./cost";
import { isBound, type Line } from "./gem-groups";
import { powerPlanner, total } from "./plan";
import { estimate } from "./power";
import { atOnce, infusionStage, leadsTo } from "./stages";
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
  if (atOnce(row.kind) || row.gridSwap) return [row];
  const stages = [row], every = isProgress(row.kind) || row.gold === null;
  for (const r of group.filter(r => leadsTo(r.kind, r.to, row.to)).sort((a, b) => b.to - a.to)) {
    if (every || r.gold !== null && r.gold < stages[0].gold!) stages.unshift(r);
  }
  return stages;
}

/** Stages of an infusion that are worth telling apart: the next phase, the lines to have before it, or lines that take three times the gold. */
function apart(stages: Comparison[], at?: Comparison) {
  let phase = infusionStage(at?.to ?? stages[0]?.from ?? 0).phase, gold = at?.gold ?? 0;
  return stages.filter((r, i) => {
    const next = infusionStage(r.to).phase, last = i + 1 < stages.length && infusionStage(stages[i + 1].to).phase > next;
    if (next === phase && r.gold! < 3 * gold && !last || at && !leadsTo(r.kind, at.to, r.to)) return false;
    phase = next; gold = r.gold!;
    return true;
  });
}

/** Every stage one item has left, each with what it alone adds and costs, whatever the plan holds. An avatar is bought at the grade wanted. */
export function everyStage(group: Comparison[]): Comparison[] {
  if (atOnce(group[0].kind)) return group;
  const priced = group.filter(r => r.gold !== null), known = priced.length ? priced : group;
  const less = (a: number | null, b: number | null | undefined) => a === null || b === null ? null : a - (b ?? 0);
  const way = stagesTo(known, known.at(-1)!);
  return (group[0].kind === "phase" && priced.length ? apart(way) : way).map((r, i, { [i - 1]: last }) => {
    const gain = Math.round((r.gain - (last?.gain ?? 0)) * 100) / 100, value = less(r.value, last?.value);
    return { ...r, from: last?.to ?? r.from, gain, gold: less(r.gold, last?.gold), value, items: r.items && r.items - (last?.items ?? 0),
      efficiency: value === null || gain <= 0 || isProgress(r.kind) ? null : value / gain };
  });
}

/** What gold can still raise once the plan is done, one stage a line and the most for its gold first. Gold, value, gain and
 * efficiency of a row belong to its stage alone, the gain measured on top of the plan. A dear stage with cheaper ones behind
 * it is placed by what they come to together, so the stages of one item never change places. Equal gems share a line. */
export function stagesAhead(p: Profile, groups: Comparison[][], chosen: Comparison[]): Line[] {
  const placed: { row: Comparison; rate: number }[] = [];
  for (const group of groups) {
    const { id, kind } = group[0], at = chosen.find(r => r.id === id);
    const priced = group.filter(r => r.gold !== null && r.value !== null);
    // An avatar in the plan is already bought at the grade wanted.
    if (isProgress(kind) || !priced.length || kind === "avatar" && at) continue;
    const others = at ? chosen.filter(r => r !== at) : chosen;
    const rows: Comparison[] = [];
    let last = at, power = estimate(p, chosen).power;
    for (const r of kind === "avatar" ? priced.slice(0, 1) : kind === "phase" ? apart(stagesTo(priced, priced.at(-1)!), at) : stagesTo(priced, priced.at(-1)!)) {
      if (at && !leadsTo(kind, at.to, r.to)) continue;
      const after = estimate(p, [...others, r]).power, gain = Math.round((after - power) * 100) / 100;
      const gold = r.gold! - (last?.gold ?? 0), value = r.value! - (last?.value ?? 0);
      if (gain <= 0 || gold < 0 || value < 0) continue;
      rows.push({ ...r, from: last?.to ?? r.from, gold, value, gain, efficiency: value / gain });
      last = r; power = after;
    }
    while (rows.length) {
      let value = 0, gain = 0, best = { rate: Infinity, count: 1 };
      rows.forEach((r, i) => {
        value += r.value!; gain += r.gain;
        if (value / gain < best.rate) best = { rate: value / gain, count: i + 1 };
      });
      for (const row of rows.splice(0, best.count)) placed.push({ row, rate: best.rate });
    }
  }
  const lines = new Map<string, Line>();
  for (const { row } of placed.sort((a, b) => a.rate - b.rate)) {
    const key = row.kind === "gem" ? ["gem", isBound(p, row), row.name, row.from, row.to, row.gold].join(":") : row.id + ":" + row.to;
    const line = lines.get(key);
    if (line) line.members.push(row); else lines.set(key, { row, members: [row] });
  }
  return [...lines.values()];
}

/** Stages of one item that stand next to each other in that list, as one line. */
export function joinAhead(lines: Line[]): Line[] {
  const runs: Line[] = [];
  for (const line of lines) {
    const last = runs.at(-1), { row, members } = line;
    if (!last || last.row.to !== row.from || last.members.length !== members.length || members.some(m => !last.members.some(l => l.id === m.id))) { runs.push(line); continue; }
    const gold = last.row.gold! + row.gold!, value = last.row.value! + row.value!, gain = Math.round((last.row.gain + row.gain) * 100) / 100;
    runs[runs.length - 1] = { members, row: { ...row, from: last.row.from, gold, value, gain, efficiency: value / gain } };
  }
  return runs;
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
      const used = stages[item.done - 1].items;
      const step: Comparison = { ...stages[item.done - 1], items: used && used - (stages[item.done - 2]?.items ?? 0), from: back ?? row.from, name: row.kind === "gem" && back ? back + "레벨 보석" : row.name };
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
    const { from, name, items } = last.line.row;
    runs[runs.length - 1] = {
      ...step, back: last.back, stages: last.stages + 1, line: { ...step.line, row: { ...step.line.row, from, name, items: items && items + step.line.row.items! } },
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
