import { isWeapon, type Market, type Upgrade } from "./types";

export const supplies = ["생명의 파괴석", "생명의 수호석", "루멘테르 융화 재료", "위대한 불씨", "위대한 바늘"] as const;
/** Spent by infusion, in the order normal and relic slots. */
export const cores = ["장신구 마력핵", "보구 마력핵"] as const;
/** Spent when an ancient polish effect is changed. They cannot be bought. */
export const tuners = ["무기 조율석", "방어구 조율석", "장신구 조율석", "보구 조율석"] as const;
export type Supply = typeof supplies[number] | typeof cores[number] | typeof tuners[number];
export const supplyGroups = [
  { name: "재련", items: supplies as readonly Supply[] },
  { name: "마력 주입", items: cores as readonly Supply[] },
  { name: "연마", items: tuners as readonly Supply[] }
];
export type Stock = Partial<Record<Supply, number>>;
export type Refining = { stock: Stock; energy: Record<number, number>; prices: Stock; deepCraft?: boolean };
export const initialRefining: Refining = { stock: {}, energy: {}, prices: {} };
type Target = Pick<Upgrade, "index" | "from" | "to">;

/** Store an amount or unit price. Anything that is not above zero clears it. */
export function withSupply(settings: Refining, key: Supply, field: "stock" | "prices", raw: number): Refining {
  const next = { ...settings[field] };
  const amount = Math.min(999_999_999, raw);
  if (amount > 0 && Number.isFinite(amount)) next[key] = amount;
  else delete next[key];
  return { ...settings, [field]: next };
}

/** What was typed as the amount in hand. A typed 0 is kept: it says there is none, an empty field says nothing yet. */
export function typeStock(settings: Refining, key: Supply, text: string): Refining {
  const next = withSupply(settings, key, "stock", Number(text));
  return text && !Number(text) ? { ...next, stock: { ...next.stock, [key]: 0 } } : next;
}

// Per attempt: stones, fusion materials, fee. Community tables, not official odds.
// loalogol.kr/refining, loasplit.co.kr/refining, loavesting.com/calculator/t4 (2026-12-25).
const weapon = [
  [273,10,2888],[288,11,3040],[304,12,3201],[320,13,3370],[337,14,3548],
  [355,15,3735],[374,16,3932],[394,17,4139],[415,18,4357],[437,19,4587],
  [461,20,4829],[486,22,5084],[542,26,5649],[574,27,6006],[626,30,6552],
  [678,32,7099],[710,33,7466],[766,37,8049],[816,39,8632],[822,40,8653],
  [874,42,9252],[902,44,9595],[958,46,10178],[982,48,10462],[1036,51,11029]
];
const gauntlet = [
  [502,33,7885],[516,34,8189],[532,36,8507],[546,37,8841],[562,38,8981],
  [528,38,8981],[548,39,9337],[566,40,9604],[584,40,9604],[614,40,9604],
  [534,40,9604],[552,41,9981],[574,42,10370],[596,45,10785],[620,46,10826],
  [580,46,10826],[602,48,11257],[624,51,11701],[648,53,12167],[672,54,12267],
  [630,54,12267],[652,57,12757],[676,60,13258],[700,64,13780],[726,67,14325]
];
const armor = [
  [254,2,1747],[268,3,1839],[283,4,1936],[298,5,2038],[314,6,2146],
  [331,7,2259],[349,8,2378],[368,9,2504],[388,10,2636],[409,11,2775],
  [431,12,2922],[454,13,3076],[502,15,3389],[520,15,3579],[574,18,3943],
  [616,19,4247],[636,19,4433],[684,22,4783],[718,23,5170],[746,23,5170],
  [774,25,5551],[794,26,5778],[842,27,6096],[854,28,6287],[900,30,6597]
];
const baseChance = [30,30,30,30,30,20,20,20,20,20,20,10,10,8,8,8,6,6,6,3,3,2,2,1,1];


export function recipe(index: number, step: number) {
  const glove = index === 34;
  const [stones, fusions, fee] = (glove ? gauntlet : index === 0 ? weapon : armor)[step];
  const chance = glove && step >= 10 ? step < 15 ? 10 : step < 20 ? 6 : 3 : baseChance[step];
  const boost = glove ? step < 5 ? 30 : step < 15 ? 40 : 50
    : step < 10 ? 20 : step < 16 ? 25 : step < 21 ? 30 : step < 23 ? 40 : 50;
  const stone = isWeapon(index) ? supplies[0] : supplies[1];
  const aid = isWeapon(index) ? supplies[3] : supplies[4];
  return { stones, fusions, fee, chance, boost, stone, aid };
}

export function expectedTries(percent: number) {
  const pity = Math.floor(percent / 2.15 * 100) / 100;
  const p = percent / 100;
  const fails = (1 - p) ** Math.ceil(100 / pity);
  return (1 - fails) / p + fails;
}

export type Strategy = "best" | "none" | "always";
type Goods = { name: Supply; amount: number; buy: number; cost: number };
/** One press of the button. energy and done are percentages: before the press, and the chance to have succeeded by then. */
export type Attempt = { no: number; energy: number; boosted: boolean; chance: number; reach: number; done: number; cost: number };
export type Step = ReturnType<typeof recipe> & {
  from: number; gold: number | null; value: number | null; fees: number; tries: number;
  ceiling: number; goods: Goods[]; guaranteed: number;
};

function priceOf(market: Market, key: Supply) {
  const price = market.prices[key];
  return price > 0 && Number.isFinite(price) ? price : Infinity;
}

// Choose the policy at replacement cost. Inventory only affects cash flow
// when replaying that policy, never the decision to use a limited material.
function solve(index: number, from: number, market: Market, stock: Stock, energy: number,
  owned: boolean, strategy: Strategy, log?: Attempt[]): Step {
  const model = recipe(index, from);
  const { chance, stones, fusions, fee, boost, stone, aid } = model;
  const fusion = supplies[2];
  const p = chance / 100;
  const gain = Math.floor(chance * 100 / 2.15);
  const units = Math.ceil(Math.max(0, 10000 - Math.round(energy * 100)) / gain);
  const leftStone = owned ? Infinity : stock[stone] ?? 0;
  const leftFusion = owned ? Infinity : stock[fusion] ?? 0;
  const leftAid = stock[aid] ?? 0;
  const prices = [stone, fusion, aid].map(key => priceOf(market, key));
  const amounts = [stones, fusions, boost];
  const stash = [leftStone, leftFusion, leftAid];
  const need = (i: number, tries: number) =>
    Math.min(amounts[i], Math.max(0, (tries + 1) * amounts[i] - stash[i]));
  const buy = (i: number, tries: number) => {
    const count = need(i, tries);
    return count > 0 ? count * prices[i] : 0;
  };
  const base = fee + stones * prices[0] + fusions * prices[1];
  const values = new Float64Array(units + 2);
  const choices = new Uint8Array(units);
  values[units] = values[units + 1] = base;
  for (let u = units - 1; u >= 0; u--) {
    const normal = (1 - p) * values[u+1];
    const extra = boost * prices[2] + (1 - 2*p) * values[u+2];
    const use = strategy === "always" || (strategy === "best" && extra + 1e-8 < normal);
    values[u] = base + (use ? extra : normal);
    choices[u] = Number(use);
  }

  const goods = [stone, fusion, aid].map(name => ({ name, amount: 0, buy: 0, cost: 0 }));
  let u = 0, b = 0, t = 0, reach = 1, tries = 0, ceiling = 0;
  while (true) {
    const use = u < units && !!choices[u];
    const cost = fee + buy(0, t) + buy(1, t) + (use ? buy(2, b) : 0);
    const odds = u >= units ? 1 : p * (use ? 2 : 1);
    log?.push({ no: t + 1, energy: Math.min(100, energy + u * gain / 100), boosted: use, chance: odds * 100,
      reach, done: (1 - reach * (1 - odds)) * 100, cost });
    tries += reach;
    ceiling += cost;
    for (let i = 0; i < (use ? 3 : 2); i++) {
      const g = goods[i];
      g.amount += reach * amounts[i];
      g.buy += reach * need(i, i === 2 ? b : t);
      g.cost += reach * buy(i, i === 2 ? b : t);
    }
    if (u >= units) break;
    t++;
    b += Number(use);
    u += use ? 2 : 1;
    reach *= 1 - odds;
  }
  const cash = goods.reduce((sum,g)=>sum+g.cost, tries * fee);
  const gold = Number.isFinite(cash) ? cash : null;
  const value = Number.isFinite(values[0]) ? values[0] : null;
  return { ...model, from, gold, value, tries, fees: tries * fee, goods, ceiling, guaranteed: t + 1 };
}

function summarize(steps: Step[], remaining: Stock) {
  let amount = 0, economic = 0, fees = 0, tries = 0, ceiling = 0, guaranteed = 0;
  const goods = steps[0].goods.map(g => ({ ...g, amount: 0, buy: 0, cost: 0 }));
  for (const s of steps) {
    amount += s.gold ?? Infinity;
    economic += s.value ?? Infinity;
    fees += s.fees;
    tries += s.tries;
    ceiling += s.ceiling;
    guaranteed += s.guaranteed;
    s.goods.forEach((g,i) => {
      goods[i].amount += g.amount;
      goods[i].buy += g.buy;
      goods[i].cost += g.cost;
    });
  }
  const [stone, fusion, aid] = goods;
  const gold = Number.isFinite(amount) ? Math.round(amount) : null;
  const describe = (g: Goods) => g.name + " " + Math.round(g.amount).toLocaleString("ko-KR") + "개";
  return {
    steps, remaining, goods, gold, value: Number.isFinite(economic) ? Math.round(economic) : null,
    tries, fees: Math.round(fees), guaranteed, ceiling: Math.round(ceiling),
    detail: "평균 " + tries.toFixed(1) + "회 · " + [stone, fusion, aid].map(describe).join(" · ")
      + " · 재련비 " + Math.round(fees).toLocaleString("ko-KR") + " G"
  };
}

const energyOf = (index: number, settings: Refining) => Math.min(100, Math.max(0, settings.energy[index] ?? 0));

export type RefinementCost = ReturnType<typeof summarize>;
export function refineCosts(row: Target, market: Market, owned: boolean,
  settings = initialRefining, strategy: Strategy = "best") {
  const steps: Step[] = [];
  const remaining: Stock = {...settings.stock};
  const priced = { ...market, prices: { ...market.prices, ...settings.prices } };
  const results: RefinementCost[] = [];
  for (let step = row.from; step < row.to; step++) {
    const energy = step === row.from ? energyOf(row.index, settings) : 0;
    const result = solve(row.index, step, priced, remaining, energy, owned, strategy);
    steps.push(result);
    for (const g of result.goods) {
      remaining[g.name] = Math.max(0, (remaining[g.name] ?? 0) - (g.amount - g.buy));
    }
    results.push(summarize(steps.slice(), {...remaining}));
  }
  return results;
}

export function refineCost(row: Target, market: Market, owned: boolean,
  settings = initialRefining, strategy: Strategy = "best") {
  return refineCosts(row, market, owned, settings, strategy).at(-1)!;
}

/** Every press of one stage. Stages before it are taken the recommended way, so all three start from the same materials. */
export function stageAttempts(row: Target, market: Market, owned: boolean, settings: Refining) {
  const step = row.to - 1;
  const stock = step > row.from ? refineCost({ ...row, to: step }, market, owned, settings).remaining : settings.stock;
  const priced = { ...market, prices: { ...market.prices, ...settings.prices } };
  const energy = step === row.from ? energyOf(row.index, settings) : 0;
  const play = (strategy: Strategy) => {
    const attempts: Attempt[] = [];
    const result = solve(row.index, step, priced, stock, energy, owned, strategy, attempts);
    const boosted = attempts.filter(a => a.boosted).length;
    return { ...result, attempts, most: [result.stones * attempts.length, result.fusions * attempts.length, result.boost * boosted] };
  };
  return { best: play("best"), none: play("none"), always: play("always") };
}
export type StageAttempts = ReturnType<typeof stageAttempts>["best"];

export type AttemptRow = { start: number; end: number; boosted: boolean; energy: number; chance: number; done: number; cost: number };
/** Attempts as at most `limit` rows. Neighbours share a row only when they are pressed the same way. */
export function attemptRows(attempts: Attempt[], limit: number): AttemptRow[] {
  const alike = (a: Attempt, b: Attempt) => a.boosted === b.boosted && a.chance === b.chance;
  for (let size = 1; ; size++) {
    const rows: AttemptRow[] = [];
    for (const a of attempts) {
      const last = rows.at(-1);
      if (last && last.end - last.start + 1 < size && alike(attempts[last.end - 1], a)) {
        last.end = a.no;
        last.done = a.done;
        last.cost += a.cost;
      } else rows.push({ start: a.no, end: a.no, boosted: a.boosted, energy: a.energy, chance: a.chance, done: a.done, cost: a.cost });
    }
    if (rows.length <= limit || size >= attempts.length) return rows;
  }
}

export function bestCosts(row: Target, market: Market, owned: boolean, settings: Refining) {
  return refineCosts(row, market, owned, settings);
}
