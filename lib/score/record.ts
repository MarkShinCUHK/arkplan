// Generated from lostark-score ecc940aeb4a417473518c5a6da22586ef0e985d9 by scripts/sync-score.mjs
import { evaluateBuild, type Build, type HiddenState } from './build';
import { GEM_SETS, gemOf, PET_STATS, petEffect, staleStats, type ProfileEvidence, type RosterResult } from './roster';

/** What was different when the official CP was recorded. */
export type RecordChange = 'pet' | 'gems' | 'roster' | 'stats';
export interface RecordedMoment {
  build: Build;
  state: HiddenState;
  power: number;
  changed: RecordChange[];
}
/** A sibling, with what resolveRoster made of it. */
export interface Mate {
  build:Build; offsets?:readonly number[]; result?:RosterResult;
  /** What resolveRoster makes of this character without its siblings, whose records can be of another day. */
  alone?:RosterResult;
}

/** Official CP has two decimals, and the last one can round either way. */
const EXACT=.0101;

/**
 * The character page mixes data of different moments: equipment and gems are live, while the
 * official CP stays as it was at the last sync. This looks for a moment of the same roster that
 * gives the official figure to the cent: another pet or card reading, gems the roster owns or is
 * likely to have owned, the bonuses a sibling still shows, or combat stats a loadout change left
 * unfinished. Only whole states are tried. Nothing is fitted, so no match is returned as null.
 */
export function recordedMoment(own:Mate, mates:readonly Mate[], official:number): RecordedMoment | null {
  const estimate=own.result?.estimate ?? own.result?.guess, {build}=own;
  type Option<T>={value:T; cost:number; change?:RecordChange};
  const states:Option<HiddenState>[]=estimate ? [{value:estimate,cost:0}] : [];
  const shown=own.offsets ? petEffect(own.offsets)?.value ?? 0 : 0;
  // AP was taken without the pet books, and the official CP with them.
  if (estimate && !shown && estimate.mainPct===0) for (const [mainPct,base] of [[1,100],[.7,70],[.4,40]])
    states.push({value:{...estimate,mainPct,baseBp:estimate.baseBp+base},cost:1,change:'pet'});
  const other=(e:HiddenState)=>!states.some(s=>s.value.baseBp===e.baseBp && s.value.mainPct===e.mainPct && Math.abs(s.value.main-e.main)<=2);
  const alone=own.alone?.estimate;
  if (alone && other(alone)) states.push({value:alone,cost:estimate ? 1 : 0,change:estimate ? 'roster' : undefined});
  for (const mate of mates) {
    const e=mate.result?.estimate;
    if (e && other(e))
      states.push({value:e,cost:estimate ? 2 : 0,change:estimate ? 'roster' : undefined});
  }
  const stats:Option<number>[]=[{value:build.stats,cost:0}];
  if (own.offsets && staleStats(own.offsets)) for (const mate of mates) {
    if (mate.offsets && !staleStats(mate.offsets) && !stats.some(s=>s.value===mate.build.stats))
      stats.push({value:mate.build.stats,cost:1,change:'stats'});
  }
  // Any pet a roster can have, in place of the one on display, with or without the card collection.
  const bonuses=[...new Set([estimate?.statBonus ?? 0,0,175,...[...PET_STATS,0].flatMap(pet=>[pet-shown,pet-shown+175])])];
  const key=(gems:Build['gems'])=>gems.map(g=>g.level).sort((a,b)=>a-b).join();
  const gems:Option<Build['gems']>[]=[], seen=new Set<string>();
  const offer=(value:Build['gems'],cost:number)=>{
    if (seen.has(key(value))) return;
    seen.add(key(value));
    gems.push({value,cost,change:key(value)===key(build.gems) ? undefined : 'gems'});
  };
  // Gems that AP names are evidence of their own, so the live list has to pay instead.
  if (own.result?.gemsHeld) offer(own.result.gemsHeld,0);
  offer(build.gems,own.result?.gemsHeld ? 1 : 0);
  offer([],2);
  for (const mate of mates) for (const list of [mate.build.gems,mate.result?.gemsHeld ?? []]) offer(list,2);
  // One gem taken out, or up to two gems of the list a level lower or higher.
  for (const {value:list} of [...gems]) {
    for (const [i] of list.entries()) offer(list.filter((_,k)=>k!==i),3);
    for (const by of [-1,1]) for (const [i] of list.entries()) {
      const once=list.map((g,k)=>k===i ? gemOf(g.level+by) : g);
      offer(once,2);
      for (const [j] of list.entries()) if (j>i) offer(once.map((g,k)=>k===j ? gemOf(g.level+by) : g),3);
    }
  }
  for (const set of GEM_SETS) if (set.full) offer(set.gems,3);

  let best:RecordedMoment|null=null, least=Infinity;
  for (const s of states) for (const [i,statBonus] of bonuses.entries()) for (const t of stats) for (const g of gems) {
    const cost=s.cost+Number(i>0)+t.cost+g.cost;
    if (cost>=least) continue;
    const state={...s.value,statBonus}, then={...build,stats:t.value,gems:g.value};
    let power:number;
    try { ({power}=evaluateBuild(then,state)); } catch { continue; }
    if (Math.abs(power-official)>EXACT) continue;
    least=cost;
    const changed=[...new Set([i>0 ? 'pet' as const : undefined,s.change,t.change,g.change].filter(c=>c!=null))];
    best={build:then,state,power,changed};
  }
  return best;
}
