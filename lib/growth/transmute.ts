import { gradeRates, matches, type Effect, type OptionRule, typeRates } from "./infusion";

type Move = { line: number; field: "kind" | "grade" };
type Decision = { move: Move | null; probability: number; used: number; bought: number };

// Optimize the six selectable cells of a *pending* roll. Re-evaluate after
// each outcome, stopping on success or if the remaining rolls cannot help.
export function transmute(lines: Effect[], targets: Effect[], remaining: number, stock: number,
  purchaseLimit: number, crystalPrice: number | null, relic: boolean, retryGold: number | null, rule?: OptionRule) {
  const budget = Math.min(remaining, 3, stock + (crystalPrice === null ? 0 : purchaseLimit));
  const unit = crystalPrice === null ? 0 : crystalPrice * (relic ? 100 : 35) / 95;
  const memo = new Map<string, Decision>();
  const value = (d: Decision) => retryGold === null ? d.probability : d.probability * retryGold - d.bought * unit;
  function solve(current: Effect[], left: number): Decision {
    const key = left + ":" + current.map(e => e.kind * 5 + e.grade).join(",");
    const known = memo.get(key);
    if (known) return known;
    const done = rule ? rule.accepts(current) : matches(current, targets);
    let best: Decision = {move: null, probability: done ? 1 : 0, used: 0, bought: 0};
    if (left > 0 && !done) {
      for (let line = 0; line < current.length; line++) {
        for (const field of ["kind","grade"] as const) {
          const rates = field === "kind" ? typeRates : gradeRates;
          const attempt: Decision = { move: {line, field}, probability: 0, used: 1, bought: Number(budget-left >= stock) };
          rates.forEach((rate, index) => {
            const next = current.slice();
            next[line] = {...current[line], [field]:index};
            const child = solve(next, left-1);
            attempt.probability += rate * child.probability;
            attempt.used += rate * child.used;
            attempt.bought += rate * child.bought;
          });
          const change = value(attempt) - value(best);
          if (change > 1e-12 || (Math.abs(change) <= 1e-12 && attempt.used < best.used)) best = attempt;
        }
      }
    }
    memo.set(key, best);
    return best;
  }
  const plan = solve(lines, budget);
  return { ...plan, budget, unit, cost: plan.bought * unit,
    total: retryGold === null ? null : plan.bought * unit + (1-plan.probability) * retryGold };
}

export function transmutePhase(phase: number, xp: number, count: number) {
  if (phase === 0 || phase >= 11 || !count) return 0;
  const [jump, step] = phase < 5 ? [.0065,45] : phase < 8 ? [.0045,35] : [.0025,25];
  return xp + step * count >= 9000 + phase * 1000 ? 1 : 1 - (1-jump) ** count;
}
