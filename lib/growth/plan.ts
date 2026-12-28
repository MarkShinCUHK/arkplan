import type { Comparison } from "./cost";
import { scoreModel } from "./projection";
import { dealerPlans } from "./dealer-plan";
import { baseStacks, estimate, stackMultiplier, stackPoints } from "./power";
import { isProgress, Profile } from "./types";

export function total(p: Profile, rows: Comparison[]) {
  const gold = rows.reduce((sum, row) => sum + (row.gold ?? 0), 0);
  const missing = rows.filter(row => row.gold == null && !isProgress(row.kind)).length;
  const value = rows.some(row=>row.value===null && !isProgress(row.kind)) ? null :
    rows.reduce((sum,row)=>sum+(row.value??0),0);
  return { ...estimate(p, rows), gold, missing, value };
}

type Path = { cost: number; value: number; rows: Comparison[] };
const empty: Path = { cost: 0, value: 0, rows: [] };

// Keep only paths that improve the score at their cost. Within one bucket,
// later choices always add the same amount to either points or log power.
function merge(frontier: Path[], choices: Path[], budget: number) {
  const pairs: { cost: number; value: number; left: Path; right: Path }[] = [];
  for (const right of choices) {
    for (const left of frontier) {
      const cost = left.cost + right.cost;
      if (cost > budget) break;
      pairs.push({ cost, value: left.value + right.value, left, right });
    }
  }
  pairs.sort((a, b) => a.cost - b.cost || b.value - a.value);
  const result: Path[] = [];
  let best = -Infinity;
  for (const pair of pairs) {
    if (pair.value <= best) continue;
    best = pair.value;
    result.push({ cost: pair.cost, value: best, rows: pair.left.rows.concat(pair.right.rows) });
  }
  return result;
}

// Each slot contributes exactly one cumulative target, or stays unchanged.
// Search both shared stats separately; books and gems multiply independently.
function buildFronts(p: Profile, rows: Comparison[], selected: Comparison[], current: number, remaining: number) {
  const pinned = new Set(selected.map(r => r.id));
  const base = baseStacks(p);
  for (const row of selected) {
    if (row.kind === "refine" || row.kind === "phase") base[row.kind] += stackPoints(p, row);
  }
  const choices = new Map<string, Path[]>();
  for (const row of rows) {
    if (pinned.has(row.id) || row.gold === null || row.value===null || row.gold > remaining || isProgress(row.kind)) continue;
    const value = row.kind === "refine" || row.kind === "phase"
      ? stackPoints(p, row)
      : Math.log((1 + estimate(p, [...selected, row]).percent / 100) / current);
    if (!(value > 0)) continue;
    const levels = choices.get(row.id) ?? [empty];
    levels.push({ cost: row.gold, value, rows: [row] });
    choices.set(row.id, levels);
  }
  const fronts: Record<"refine" | "phase" | "independent", Path[]> = {
    refine: [empty], phase: [empty], independent: [empty]
  };
  for (const levels of choices.values()) {
    const kind = levels[1].rows[0].kind;
    const group = kind === "refine" || kind === "phase" ? kind : "independent";
    fronts[group] = merge(fronts[group], levels, remaining);
  }
  for (const kind of ["refine", "phase"] as const) {
    fronts[kind] = fronts[kind].map(path => ({
      ...path, value: Math.log(stackMultiplier(p.role, kind, base[kind], path.value))
    }));
  }
  // Combine the two smaller frontiers, then scan the last in descending cost.
  const [first, second, last] = Object.values(fronts).sort((a,b) => a.length - b.length);
  const left = merge(first, second, remaining);
  return { left, last };
}

export function suggest(p: Profile, rows: Comparison[], selected: Comparison[], budget: number) {
  const start = total(p, selected);
  const remaining = budget - start.gold;
  if (start.missing || !Number.isFinite(remaining) || remaining < 0) return selected;
  if (p.role==="dealer" || scoreModel(p)) return dealerPlans(p,rows,selected,budget).best;
  const { left, last } = buildFronts(p, rows, selected, 1 + start.percent / 100, remaining);
  let j = last.length - 1, bestValue = -Infinity, bestCost = Infinity;
  let result = selected;
  for (const path of left) {
    while (j >= 0 && path.cost + last[j].cost > remaining) j--;
    if (j < 0) break;
    const score = path.value + last[j].value;
    const cost = path.cost + last[j].cost;
    if (score > bestValue || (score === bestValue && cost < bestCost)) {
      bestValue = score;
      bestCost = cost;
      result = [...selected, ...path.rows, ...last[j].rows];
    }
  }
  return result;
}

// The unbounded fronts are independent of the requested power. Reuse them
// as the user types, and compare at the same precision as estimate().
export function powerPlanner(p: Profile, rows: Comparison[], selected: Comparison[]) {
  const start = total(p, selected);
  if (start.missing) return null;
  if (p.role==="dealer" || scoreModel(p)) return dealerPlans(p,rows,selected,Infinity);
  const current = 1 + start.percent / 100;
  const { left, last } = buildFronts(p, rows, selected, current, Infinity);
  const combine = (a: Path, b: Path) => [...selected, ...a.rows, ...b.rows];
  const maximum = estimate(p, combine(left[left.length - 1], last[last.length - 1])).power;

  function cheapest(target: number) {
    if (!Number.isFinite(target) || target > maximum) return null;
    if (target <= start.power) return selected;
    const need = Math.round((target - p.power) * 100);
    function meets(a: Path, b: Path) {
      const cents = p.power * (current * Math.exp(a.value + b.value) - 1) * 100;
      // Avoid a different rounding decision due to floating-point log/exp.
      if (Math.abs(cents - (need - .5)) < 1e-6) return estimate(p, combine(a, b)).power >= target;
      return Math.round(cents) >= need;
    }

    // Higher-cost points always have higher power on each pruned front.
    // As the left side improves, the cheapest sufficient right side only moves down.
    let j = last.length - 1, bestCost = Infinity, bestValue = -Infinity;
    let result: Comparison[] | null = null;
    for (const a of left) {
      if (a.cost > bestCost) break;
      if (!meets(a, last[j])) continue;
      while (j > 0 && meets(a, last[j - 1])) j--;
      const b = last[j];
      const cost = a.cost + b.cost, value = a.value + b.value;
      if (cost < bestCost || (cost === bestCost && value > bestValue)) {
        bestCost = cost;
        bestValue = value;
        result = combine(a, b);
      }
    }
    return result;
  }
  return { maximum, cheapest };
}
