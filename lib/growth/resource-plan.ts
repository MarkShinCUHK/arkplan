import { allTargets, type Comparison, evaluate } from "./cost";
import { cores, supplies, type Refining } from "./refine";
import { powerPlanner, suggest, total } from "./plan";
import type { Market, Profile } from "./types";
import { finish, type Work } from "./work";

const spends = (row: Comparison) => row.kind === "refine" || row.kind === "phase" || row.kind === "option";

// Reprice each selected slot once against the stock left by earlier slots.
// Manually entered total costs replace a purchase and do not spend inventory.
export function allocate(profile: Profile, market: Market, items: Comparison[], owned: boolean, settings: Refining) {
  const before: Record<string, Refining> = {};
  let current = settings;
  const rows = items.map(row => {
    if (!spends(row) || row.manual) return row;
    before[row.id] = current;
    const updated = evaluate(profile, market, row, owned, undefined, current);
    current = { ...current, stock: updated.remaining! };
    return updated;
  });
  return {rows, before, remaining:current};
}

type Plan = ReturnType<typeof allocate>;

export const stockPlan = (...args: Parameters<typeof planStock>) => finish(planStock(...args));

export function* planStock(profile: Profile, market: Market, eligible: Comparison[], pinned: Comparison[],
  settings: Refining, owned: boolean, limit: number, target: number | null, auto: boolean): Work<Plan> {
  const fixed = allocate(profile, market, pinned, owned, settings);
  const start = total(profile, fixed.rows);
  if (!auto || start.missing || start.gold > limit || (target !== null && start.power >= target)) return fixed;

  const required = new Set(pinned.map(r=>r.id));
  const groups = new Map<string,Comparison[]>();
  const others: Comparison[] = [];
  const manual: Record<string,number> = {};
  for (const row of eligible) {
    if (required.has(row.id)) continue;
    if (!spends(row)) others.push(row);
    else {
      if (row.manual && row.gold !== null) manual[row.id+":"+row.to] = row.gold;
      const group = groups.get(row.id) ?? [];
      group.push(row);
      groups.set(row.id, group);
    }
  }
  const bases = Array.from(groups.values(), g=>g[0]);
  const solve = (rows:Comparison[]) => target === null
    ? suggest(profile,rows,fixed.rows,limit)
    : powerPlanner(profile,rows,fixed.rows)?.cheapest(target) ?? fixed.rows;
  const goals = new Map<string, number>();
  let best = fixed, score = start;

  // Try several stock allocations. Each pass reserves the last pass's
  // consumption in order, then runs the ordinary budget / inverse search.
  const passes = 4;
  for (let pass=0;pass<passes;pass++) {
    // Four parts a pass, and one more for the conservative pass at the end.
    let part = pass*4;
    const done = () => ++part/(passes*4+1);
    let current = fixed.remaining;
    const choices = others.slice();
    for (const base of bases) {
      const group = allTargets(profile, market, base, owned, manual, current);
      choices.push(...group);
      const reservation = group.find(r=>r.to===goals.get(r.id));
      if (reservation && !reservation.manual) current = {...current, stock:reservation.remaining!};
    }
    yield done();
    const proposal = solve(choices);
    yield done();
    const wanted = proposal.filter(r=>!required.has(r.id) && spends(r));
    const byOrder = bases.flatMap(r=>wanted.filter(p=>p.id===r.id));
    for (const order of [byOrder,byOrder.slice().reverse()]) {
      yield done();
      const allocated = allocate(profile,market,[...pinned,...order],owned,settings);
      const subtotal = total(profile, allocated.rows);
      if (subtotal.missing || subtotal.gold>limit) continue;
      const filled = target===null ? suggest(profile,others,allocated.rows,limit) :
        powerPlanner(profile,others,allocated.rows)?.cheapest(target);
      if (!filled) continue;
      const result = total(profile,filled);
      if (target===null ? result.percent>score.percent || (result.percent===score.percent && result.gold<score.gold)
        : result.power>=target && (score.power<target || result.gold<score.gold)) {
        best = {...allocated,rows:filled};
        score = result;
      }
    }
    if (goals.size===wanted.length && wanted.every(r=>goals.get(r.id)===r.to)) break;
    goals.clear();
    for (const r of wanted) goals.set(r.id,r.to);
  }

  // A conservative pass with the remaining stock assigned to just one slot
  // avoids returning an empty plan after optimistic multi-slot prices collide.
  if (score.gold===start.gold || (target!==null && score.power<target)) {
    const zero = {...fixed.remaining,stock:{}};
    const baseline = bases.map(r=>allTargets(profile,market,r,owned,manual,zero));
    const preferred = bases.findIndex(r=>goals.has(r.id));
    const first = Math.max(0,preferred);
    if (bases.length) baseline[first] = allTargets(profile,market,bases[first],owned,manual,fixed.remaining);
    const proposal = solve([...others,...baseline.flat()]);
    const ordered = proposal.filter(r=>!required.has(r.id)).sort((a,b)=>
      Number(b.id===bases[first]?.id)-Number(a.id===bases[first]?.id));
    const filled = allocate(profile,market,[...pinned,...ordered],owned,settings);
    const check = total(profile,filled.rows);
    if (!check.missing && check.gold<=limit && (target===null ? check.percent>score.percent :
      check.power>=target && (score.power<target || check.gold<score.gold))) best=filled;
  }
  return best;
}

export function finiteStock(settings: Refining, owned:boolean) {
  // Owning everything covers stones, fusion and cores. Fire and needles stay counted.
  const counted = owned ? supplies.slice(3) : [...supplies, ...cores];
  return counted.some(k=>!!settings.stock[k]);
}
