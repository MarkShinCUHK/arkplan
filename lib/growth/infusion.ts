// Official probabilities: https://lostark.game.onstove.com/Probability/마력%20주입 (2026-12-23)
export const kinds = ["스킬 위력", "스킬 피해", "기본 공격력", "힘/민첩/지능", "최대 마나", "물리 방어력", "마법 방어력"] as const;
export const grades = ["최하급", "하급", "중급", "상급", "최상급"] as const;
export const typeRates = [.045, .07, .105, .18, .20, .20, .20];
export const gradeRates = [.32, .28, .24, .105, .055];

export type Effect = { kind: number; grade: number };
export type Roll = { phase: number; effects: Effect[] };
export type OptionRule = { chance: number; accepts: (lines: Effect[]) => boolean };
export const accessories = ["목걸이", "귀걸이", "반지"] as const;
export type Part = typeof accessories[number];
export function partOf(id: number): Part {
  return id === 6 ? "목걸이" : id <= 8 ? "귀걸이" : "반지";
}

export function scrollName(part: Part, tier: number) {
  return tier + "등급 " + part + " 마력 주입 주문서";
}

function roll(phase: number, pairs: [number, number][]): Roll {
  return { phase, effects: pairs.map(([kind, grade]) => ({ kind, grade })) };
}

// Tiers 4 and 6 have published tooltips. The official market describes the items without their lines, so the rest
// was counted on 2027-01-02: of 97,840 necklaces, earrings and rings of 19,689 characters 92% carry exactly one of
// these six sets of lines, none of which starts below its phase here. loaup.com/infusion-cost lists the same six.
export const scrolls = [
  roll(9, [[0,4], [1,3], [1,3]]),
  roll(8, [[0,4], [0,4], [5,2]]),
  roll(7, [[0,3], [1,3], [1,3]]),
  roll(5, [[0,4], [0,1], [1,0]]),
  roll(3, [[0,3], [0,1], [1,0]]),
  roll(1, [[1,3], [1,2], [1,1]])
];

export function effectName(kind: number, support: boolean) {
  return kinds[kind] + (support && kind <= 1 ? " 지원" : "");
}

function qualifies(line: Effect, target: Effect) {
  return line.grade >= target.grade && (line.kind === target.kind || (target.kind === 7 && line.kind <= 1));
}

// One rolled line cannot satisfy two requirements, even when they overlap.
export function matches(lines: Effect[], targets: Effect[]): boolean {
  if (!targets.length) return true;
  return lines.some((line, i) => qualifies(line, targets[0]) &&
    matches(lines.filter((_, j) => i !== j), targets.slice(1)));
}

export function optionChance(targets: Effect[]) {
  if (!targets.length) return 1;
  if (targets.length > 3) return 0;
  // Collapse the 35 type/grade pairs by the subset of targets they can meet.
  // Each ordered triple is counted once regardless of valid permutations.
  const weights = new Map<number, number>();
  typeRates.forEach((typeRate, kind) => gradeRates.forEach((gradeRate, grade) => {
    let mask = 0;
    targets.forEach((target, i) => {
      if (qualifies({kind, grade}, target)) mask |= 1 << i;
    });
    weights.set(mask, (weights.get(mask) ?? 0) + typeRate * gradeRate);
  }));
  const all = (1 << targets.length) - 1;
  function draw(remaining: number, possible: number[]): number {
    if (possible.includes(all)) return 1;
    if (!remaining) return 0;
    let chance = 0;
    for (const [mask, weight] of weights) {
      const next = [...possible];
      for (const used of possible) {
        for (let bit = 1; bit <= all; bit <<= 1) {
          if (mask & bit) next.push(used | bit);
        }
      }
      chance += weight * draw(remaining - 1, next);
    }
    return chance;
  }
  return draw(3, [0]);
}

export function phaseStep(stage: number, xp = 0) {
  if (stage === 0) return { jump: 1, limit: 1, needed: 0 };
  const [jump, exp] = stage < 5 ? [.027, 180] : stage < 8 ? [.018, 140] : [.01, 100];
  const needed = 9000 + stage * 1000;
  return { jump, needed, limit: Math.ceil((needed - Math.min(Math.max(0, xp), needed - 1)) / exp) };
}

const distributions = new Map<string, number[]>();
// Distribution of rolls needed for all remaining phases. On the final
// attempt at each phase the experience cap guarantees success.
function phaseDistribution(from: number, to: number, xp: number) {
  const key = from + ":" + to, known = xp ? undefined : distributions.get(key);
  if (known) return known;
  let dist = [1];
  for (let stage = from; stage < to; stage++) {
    const { jump, limit } = phaseStep(stage, stage === from ? xp : 0);
    const next = new Array<number>(dist.length + limit).fill(0);
    let rest = 1;
    for (let n = 1; n <= limit; n++) {
      const weight = n === limit ? rest : rest * jump;
      for (let i = 0; i < dist.length; i++) next[i + n] += dist[i] * weight;
      rest -= weight;
    }
    dist = next;
  }
  if (!xp) distributions.set(key, dist);
  return dist;
}

/** The infusions it takes on average to reach a phase and to have drawn lines of that chance on the way. Without a chance the phase alone counts. */
export function jointTries(from: number, to: number, chance?: number) {
  const dist = phaseDistribution(from, to, 0);
  let left = 1, fail = chance === undefined ? 0 : 1, tries = 0;
  for (const weight of dist) {
    left = Math.max(0, left - weight);
    tries += fail + left * (1 - fail);
    if (chance !== undefined) fail *= 1 - chance;
  }
  return chance === undefined ? tries : tries + fail / chance;
}

export const coresPerTry = 10;
export const fee = 1000;
/** Gold of one press. Every press also takes ten cores. https://lostark.game.onstove.com/GameGuide/Pages/마력%20주입 */
export const pressFee = (relic: boolean) => relic ? 3000 : fee;

export function infusionTime(from: number, to: number, xp: number, chance: number, saved = false) {
  if (!(chance > 0 && chance <= 1)) throw new RangeError("Invalid infusion chance");
  const dist = phaseDistribution(from, to, xp);
  const logFail = Math.log1p(-chance);
  const fail = (n: number) => saved ? 0 : n === 0 ? 1 : Math.exp(n * logFail);
  // A success can be saved while grinding phases. Thus N = max(phase rolls,
  // option rolls). Assume independent draws and independent phase jumps.
  const tails = new Array<number>(dist.length).fill(0);
  const survival = new Array<number>(dist.length).fill(0);
  let phaseRemaining = 0;
  for (let n = dist.length - 1; n >= 0; n--) {
    const other = (n < to - from ? 1 : Math.min(1, phaseRemaining)) * (1 - fail(n));
    survival[n] = Math.min(1, fail(n) + other);
    tails[n] = other + (tails[n + 1] ?? 0);
    phaseRemaining += dist[n];
  }
  const after = (n: number) => survival[n] ?? fail(n);
  // E[(N-n)+] = sum of survival probabilities from n onwards. The
  // unbounded geometric tail is summed analytically, even for rare triples.
  const excess = (n: number) => fail(n) / chance + (tails[n] ?? 0);
  const byPhase = dist.reduce((sum, weight, n) => sum + weight * (1 - fail(n)), 0);
  return { tries: excess(0), after, excess, byPhase: Math.min(1, byPhase) };
}

export function infusionCost(timing: ReturnType<typeof infusionTime>, stock: number,
  unit: number | null, scroll: number | null, charge = fee) {
  const { tries, after, excess } = timing;
  // Even a partial stack saves gold, but only if the next attempt is needed.
  const shortfall = (owned: number) => {
    const n = Math.floor(owned / coresPerTry);
    return Math.max(0, coresPerTry * excess(n) - (owned % coresPerTry) * after(n));
  };
  const full = Math.floor(stock / coresPerTry);
  const fail = after(full);
  const missing = shortfall(stock);
  const fees = tries * charge;
  const purchase = missing === 0 ? 0 : unit === null ? null : missing * unit;
  const direct = purchase === null ? null : fees + purchase;
  const hybrid = full > 0 && scroll !== null && fail > 0 && fail < 1
    ? charge * (tries - excess(full)) + fail * scroll : null;
  const breakEven = scroll !== null && missing > 0 && scroll >= fees ? (scroll - fees) / missing : null;
  let requiredStock: number | null = null;
  if (unit !== null && unit > 0 && scroll !== null && scroll > fees) {
    const affordable = (scroll - fees) / unit;
    let low = 0, high = 1;
    while (shortfall(high) >= affordable) high *= 2;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (shortfall(mid) < affordable) high = mid;
      else low = mid + 1;
    }
    requiredStock = low;
  }
  return { tries, full, success: 1 - fail, missing, fees, purchase, direct, hybrid, breakEven, requiredStock };
}

export function compareInfusion(current: Roll, target: Roll, scroll: Roll, confirmed: boolean,
  stock: number, unit: number | null, price: number | null, xp: number, charge = fee, rule?: OptionRule) {
  const accepts = rule?.accepts ?? ((lines: Effect[]) => matches(lines, target.effects));
  const saved = accepts(current.effects);
  const chance = rule?.chance ?? optionChance(target.effects);
  const timing = infusionTime(current.phase, target.phase, xp, chance, saved);
  const block = !confirmed ? "주문서 효과 확인 필요"
    : scroll.phase < current.phase ? "현재보다 위상 하락"
    : scroll.phase < target.phase ? "목표 위상 미달"
    : !accepts(scroll.effects) ? "목표 옵션 미달" : null;
  const cost = infusionCost(timing, stock, unit, block ? null : price, charge);
  const methods = [
    { name: "직접 주입", gold: cost.direct },
    { name: "주문서 구매", gold: block ? null : price },
    { name: "보유분 소진 후 구매", gold: cost.hybrid }
  ];
  const sorted = methods.filter((m): m is {name: string; gold: number} => m.gold !== null)
    .sort((a, b) => a.gold - b.gold);
  const winner = cost.tries > 0 && cost.direct !== null && price !== null && !block ? sorted[0] : null;
  const difference = winner ? Math.round(sorted[1].gold - winner.gold) : null;
  return { ...cost, byPhase: timing.byPhase, saved, chance, block, winner, difference };
}
