import type { Comparison } from "./cost";
import { isProgress } from "./types";

export type StageMode = "best" | "step" | "max";
type Stages = Record<string, number>;

// The optimizer selects items. A comparison mode only selects their displayed stages.
export function comparisonRows(groups: Comparison[][], recommended: Comparison[], mode: StageMode,
  targets: Stages, limit: number) {
  return groups.map(group => {
    const first = group[0], last = group[group.length - 1];
    const target = group.find(r => r.to === targets[first.id]);
    if (target) return target;
    if (mode === "step") return first;
    if (mode === "max") return last;
    const choice = recommended.find(r => r.id === first.id);
    if (choice) return choice;
    if (isProgress(first.kind)) return last;
    const available = group.filter(r => r.gold !== null && r.gold <= limit);
    if (Number.isFinite(limit) && available.length) return available[available.length - 1];
    return available.reduce((best, r) =>
      (r.efficiency ?? Infinity) < (best.efficiency ?? Infinity) ? r : best, first);
  });
}

// Apply across the entire filtered list, not just the currently visible page.
export function stageChanges(plan: Comparison[], displayed: Comparison[]): Stages {
  const current = new Map(plan.map(r => [r.id, r.to]));
  return Object.fromEntries(displayed.filter(r => current.has(r.id) && current.get(r.id) !== r.to)
    .map(r => [r.id, r.to]));
}

export function withStages(groups: Comparison[][], plan: Comparison[], changes: Stages) {
  const replacements = new Map<string, Comparison>();
  for (const group of groups) {
    const next = group.find(r => changes[r.id] === r.to);
    if (next) replacements.set(next.id, next);
  }
  return plan.map(r => replacements.get(r.id) ?? r);
}
