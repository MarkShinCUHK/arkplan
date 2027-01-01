import type { Effect } from "./infusion";

/** exact: only these lines will do, not any worth as much. */
export type InfusionLink = { slot: number; phase: number; lines: Effect[]; exact?: boolean };

// Store the actual choices, not the rank: ranks depend on the loaded character.
export function encodeInfusion({ slot, phase, lines, exact }: InfusionLink) {
  return [slot, phase, ...lines.map(({ kind, grade }) => String(kind) + grade)].join(".") + (exact ? ".only" : "");
}

export function decodeInfusion(value: string | null): InfusionLink | undefined {
  if (!value || !/^(6|7|8|9|10|26|35|37)\.([1-9]|10|11)(\.[0-3][0-4]){0,3}(\.only)?$/.test(value)) return;
  const exact = value.endsWith(".only"), [slot, phase, ...pairs] = value.replace(".only", "").split(".");
  return { slot: +slot, phase: +phase, lines: pairs.map(pair => ({ kind: +pair[0], grade: +pair[1] })), ...exact && { exact } };
}
