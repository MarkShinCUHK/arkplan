import type { Comparison } from "./cost";

export type StageMode = "step" | "max";
type Stages = Record<string, number>;

/** One row per upgrade: its next stage or its last, unless the reader picked another. */
export function comparisonRows(groups: Comparison[][], mode: StageMode, targets: Stages) {
  return groups.map(group => group.find(r => r.to === targets[r.id]) ?? group[mode === "max" ? group.length - 1 : 0]);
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
