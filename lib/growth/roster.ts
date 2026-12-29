import type { Market, Profile } from "./types";
import { candidates, estimate } from "./power";
import { gemCost } from "./gems";

export type SharedUpgrade = ReturnType<typeof sharedUpgrades>["rows"][number];

/** Slots that take the same step for the same characters at the same price read as one line. */
export function groupShared(rows: SharedUpgrade[]) {
  const lines = new Map<string, SharedUpgrade & { slots: number }>();
  for (const row of rows) {
    const key = [row.from, row.to, row.cost.gold, ...row.users.map(u => u.name + u.gain).sort()].join("|");
    const line = lines.get(key);
    if (line) line.slots++;
    else lines.set(key, { ...row, slots: 1 });
  }
  return [...lines.values()];
}

// A shared slot can power different skills on different characters. Only
// aggregate matching snapshots; never infer a link just from the gem level.
export function sharedUpgrades(main: Profile, others: Profile[], market: Market, reuse: boolean, deepCraft = false) {
  const names = new Set<string>();
  const profiles = [main, ...others].filter(p=>{
    if (names.has(p.name) || p.server!==main.server || p.gemsIncomplete ||
      !p.rosterSlots || !main.rosterSlots || p.rosterSlots.some((v,i)=>v!==main.rosterSlots![i])) return false;
    names.add(p.name);
    return true;
  });
  const active = new Map<number,Profile[]>();
  for (const p of profiles) for (const g of p.gems) {
    if (g.source!=="roster" || g.level!==p.rosterSlots?.[g.id] || g.level>=12) continue;
    const chars=active.get(g.id)??[];
    if (!chars.includes(p)) chars.push(p);
    active.set(g.id,chars);
  }
  const rows = Array.from(active).flatMap(([index, chars])=>{
    const owner = chars[0];
    const base = candidates(owner).find(r=>r.kind==="gem" && r.index===index);
    if (!base) return [];
    return Array.from({length:base.max-base.from},(_,i)=>{
      const row={...base,to:base.min+i};
      const cost=gemCost(owner,market,row,reuse,deepCraft);
      const users=chars.map(p=>({name:p.name,gain:estimate(p,[row]).gain}));
      const gain=Math.round(users.reduce((s,c)=>s+c.gain,0)*100)/100;
      return {index,from:row.from,to:row.to,users,gain,cost,
        efficiency:cost.gold!==null && gain>0 ? cost.gold/gain : Infinity};
    });
  }).sort((a,b)=>a.efficiency-b.efficiency || b.gain-a.gain);
  return {profiles,rows};
}
