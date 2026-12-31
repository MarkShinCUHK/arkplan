import type { Comparison } from "./cost";
import type { Kind } from "./types";

export type StageMode = "step" | "max";
type Stages = Record<string, number>;

/** The stretch of stages a row of a list stands for, such as 7 to 11. */
export type Span = { from: number; to: number };
export const inSpan = (span: Span | undefined, to: number) => !!span && to > span.from && to <= span.to;

/** A stage of an infused item is a phase with the lines to stop at: the phase itself, and in the hundreds how good the lines
 * have to be. The higher of two stages is never behind the other, but one may ask for more phases and the other for better lines. */
export const infusionTo = (phase: number, rank: number) => phase + 100 * rank;
export const infusionStage = (to: number) => ({ phase: to % 100, rank: Math.floor(to / 100) });

/** Whether one stage of an upgrade lies on the way to another. */
export function leadsTo(kind: Kind, from: number, to: number) {
  if (kind !== "phase") return from < to;
  const a = infusionStage(from), b = infusionStage(to);
  return from !== to && a.phase <= b.phase && a.rank <= b.rank;
}

/** Bought at the one wanted, not stage after stage. */
export const atOnce = (kind: Kind) => kind === "avatar";

/** Where a row opens: at the first stage it stands for, however far the plan goes on. Infusions go on until all of it is there. */
export function openingStage(paths: Comparison[], span: Span | undefined) {
  return span && (paths.find(r => atOnce(r.kind) || r.kind === "phase" ? r.to === span.to : inSpan(span, r.to)));
}

/** One row per upgrade: its next stage or its last, unless the reader picked another. own: stages the reader put together. */
export function comparisonRows(groups: Comparison[][], mode: StageMode, targets: Stages, own: Comparison[] = []) {
  const picked = (r: Comparison) => r.to === targets[r.id];
  return groups.map(group => group.find(picked) ?? own.find(r => r.id === group[0].id && picked(r)) ?? group[mode === "max" ? group.length - 1 : 0]);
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
