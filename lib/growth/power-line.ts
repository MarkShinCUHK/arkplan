import { allCuts, type Threshold } from "./thresholds";

const last = allCuts[allCuts.length - 1];
/** The line runs from 0 to a little past the last cut, true to scale. */
export const linePlace = (power: number) => Math.min(1, Math.max(0, power) / (last.cut * 1.015));

/**
 * How high each score hangs over its mark on a narrow line, where low cuts lie closer together than their scores are wide.
 * A score stands to the right of its mark. One that would run into the next is raised above it, so the crowded end
 * becomes a flight of steps. Only the last score of all stands to the left, inside the line.
 */
export function flagTiers(cuts: Threshold[], width: number) {
  const from = cuts.map(t => linePlace(t.cut) * width), size = cuts.map(t => t.cut < 10000 ? 33 : 39);
  const tiers: number[] = [];
  for (let i = cuts.length - 1; i >= 0; i--) {
    if (cuts[i] === last) from[i] -= size[i];
    const beside = tiers.filter((_, j) => j > i && from[j] < from[i] + size[i]);
    tiers[i] = beside.length ? Math.max(...beside) + 1 : 0;
  }
  return tiers;
}
