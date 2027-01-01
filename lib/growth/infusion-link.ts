import type { Effect } from "./infusion";

export type InfusionLink = { slot: number; phase: number; lines: Effect[] };

// Store the actual choices, not the rank: ranks depend on the loaded character.
export function encodeInfusion({ slot, phase, lines }: InfusionLink) {
  return [slot, phase, ...lines.map(({ kind, grade }) => String(kind) + grade)].join(".");
}

export function decodeInfusion(value: string | null): InfusionLink | undefined {
  if (!value || !/^(6|7|8|9|10|26|35|37)\.([1-9]|10|11)(\.[0-3][0-4]){0,3}$/.test(value)) return;
  const [slot, phase, ...pairs] = value.split(".");
  return { slot: +slot, phase: +phase, lines: pairs.map(pair => ({ kind: +pair[0], grade: +pair[1] })) };
}
