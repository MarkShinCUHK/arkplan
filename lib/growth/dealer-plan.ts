import type { Comparison } from "./cost";
import { dealer } from "./dealer";
import { isProgress, type Profile } from "./types";

type Path = { rows: Comparison[]; cost:number; power:number; gain:number };
const width = 160;

// Keep the complete search on small inputs. Large searches retain a spread of
// nondominated plans, rescoring the whole loadout instead of multiplying gains.
function compact(items:Path[]) {
  items.sort((a,b)=>a.cost-b.cost || b.gain-a.gain);
  const best:Path[]=[];
  for(const path of items) {
    if (!best.length || path.gain>best[best.length-1].gain) best.push(path);
  }
  if(best.length<=width) return best;
  return Array.from({length:width},(_,i)=>best[Math.round(i*(best.length-1)/(width-1))]);
}

export function dealerPlans(p:Profile, rows:Comparison[], selected:Comparison[], budget:number) {
  const model=dealer(p);
  const pinned=new Set(selected.map(r=>r.id));
  const groups=new Map<string,Comparison[]>();
  for(const r of rows) {
    if(isProgress(r.kind)||pinned.has(r.id)||r.gold===null||r.value===null||r.gold>budget) continue;
    const group=groups.get(r.id)??[];
    group.push(r);
    groups.set(r.id,group);
  }
  const cost=selected.reduce((n,r)=>n+(r.gold??0),0);
  function evaluate(rows:Comparison[],cost:number) {
    const result=model.compare(model.change(rows));
    return {rows,cost,power:result.power,gain:result.percent};
  }
  const initial=evaluate(selected,cost);
  const choices=Array.from(groups.values()).sort((a,b)=>a.length-b.length);
  const exact=choices.reduce((n,g)=>n*(g.length+1),1)<=10000;
  let paths=[initial];
  for(const group of choices) {
    const next=paths.slice();
    for(const path of paths) for(const row of group) {
      const cost=path.cost+row.gold!;
      if(cost<=budget) next.push(evaluate([...path.rows,row],cost));
    }
    paths=exact?next:compact(next);
  }
  paths.sort((a,b)=>a.cost-b.cost||b.gain-a.gain);
  const best=paths.reduce((a,b)=>b.gain>a.gain?b:a);
  return {
    best:best.rows,maximum:best.power,exact,
    cheapest(target:number) {
      if(!Number.isFinite(target)) return null;
      if(target<=initial.power) return selected;
      return paths.find(r=>r.power>=target)?.rows??null;
    }
  };
}
