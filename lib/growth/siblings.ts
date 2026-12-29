import { matchesOfficial, scoreModel, withRosterEvidence } from "./projection";
import type { Collected, Profile } from "./types";

export type RosterCheck = { resolved:Profile; collection?:Collected[] };

// One display rounds away the split between main stat and attack %, so siblings are always read.
// Three were as good as the whole roster for whoever already fits the official power. The others need up to two more.
const siblingLimit=3, extraSiblings=2;

async function readSiblings(names:string[], signal:AbortSignal) {
  const results=await Promise.allSettled(names.map(async name=>{
    const response=await fetch("/api/growth?name="+encodeURIComponent(name)+"&profileOnly=1",{signal});
    if (!response.ok) return null;
    return ((await response.json()) as {profile:Profile}).profile;
  }));
  // After a timeout, whichever siblings did arrive still count.
  return results.flatMap(r=>r.status==="fulfilled" && r.value ? [r.value] : []);
}

/** Reads the siblings and solves the profile with them. */
export async function checkRoster(p:Profile, signal:AbortSignal): Promise<RosterCheck> {
  const res=await fetch("/api/growth/roster?name="+encodeURIComponent(p.name),{signal});
  if (!res.ok) return {resolved:p};
  const {names,lower=[],collection}=await res.json() as {names:string[]; lower?:string[]; collection?:Collected[]};
  const collectibles=collection && Object.fromEntries(collection.map(c=>[c.name,c.count]));
  const resolve=(siblings:Profile[], count:number)=>withRosterEvidence(p,siblings,{whole:siblings.length===count,collectibles});
  const siblings=await readSiblings(names.slice(0,siblingLimit),signal);
  const resolved=resolve(siblings,names.length);
  const more=[...names.slice(siblingLimit),...lower].slice(0,extraSiblings);
  if (matchesOfficial(resolved) || !more.length || signal.aborted) return {resolved,collection};
  const extra=await readSiblings(more,signal);
  const again=extra.length ? resolve([...siblings,...extra],names.length+lower.length) : resolved;
  return {resolved:scoreModel(again) ? again : resolved,collection};
}
