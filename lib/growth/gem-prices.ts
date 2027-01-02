export const levels = Array.from({ length: 12 }, (_, i) => i + 1);

type BestPath = { cost: number; method: "buy" | "craft"; parts: Record<number, number>; direct: number };

function solveFromFloor(target: number, prices: Record<number, number>, floor: number): { best: BestPath; craftOnly: number | null } {
  const memo: Record<number, BestPath> = {};
  for (let lv = floor; lv <= target; lv++) {
    const direct = prices[lv] > 0 ? prices[lv] : Infinity;
    let best: BestPath = { cost: direct, method: "buy", parts: { [lv]: 1 }, direct };
    const need = lv === 12 ? 2 : 3;
    if (lv > floor && Number.isFinite(memo[lv - 1]?.cost)) {
      const prev = memo[lv - 1];
      const craftCost = prev.cost * need;
      if (craftCost < best.cost) {
        const parts: Record<number, number> = {};
        for (const [k, cnt] of Object.entries(prev.parts)) parts[+k] = cnt * need;
        best = { cost: craftCost, method: "craft", parts, direct };
      }
    }
    memo[lv] = best;
  }
  const need = target === 12 ? 2 : 3;
  const craftOnly = target > floor && Number.isFinite(memo[target - 1]?.cost)
    ? memo[target - 1].cost * need : null;
  return { best: memo[target], craftOnly };
}

/** The cheapest way to every level: buying it, or combining the level below. Without `deepCraft` only the two levels below count as material. */
export function solveGems(prices: Record<number, number>, deepCraft: boolean): Record<number, { best: BestPath; craftOnly: number | null }> {
  const out: Record<number, { best: BestPath; craftOnly: number | null }> = {};
  for (const lv of levels) {
    out[lv] = solveFromFloor(lv, prices, deepCraft ? 1 : Math.max(1, lv - 2));
  }
  return out;
}
