import type { Comparison } from "./cost";
import { estimate } from "./power";
import { isProgress, type Profile } from "./types";

type Path = { rows: Comparison[]; cost:number; power:number; gain:number };
type Step = { path:Path; rate:number; round:number };
const width = 160;

// Keep the complete search on small inputs. Large searches retain a spread of
// nondominated plans, rescoring the whole loadout instead of multiplying gains.
function compact(items:Path[], keep?:(path:Path)=>boolean) {
  items.sort((a,b)=>a.cost-b.cost || b.gain-a.gain);
  let best:Path[]=[];
  for(const path of items) {
    if (!best.length || path.gain>best[best.length-1].gain) best.push(path);
  }
  if(keep) best=best.filter(keep);
  if(best.length<=width) return best;
  return Array.from({length:width},(_,i)=>best[Math.round(i*(best.length-1)/(width-1))]);
}

export function dealerPlans(p:Profile, rows:Comparison[], selected:Comparison[], budget:number) {
  const pinned=new Set(selected.map(r=>r.id));
  const groups=new Map<string,Comparison[]>();
  for(const r of rows) {
    if(isProgress(r.kind)||pinned.has(r.id)||r.gold===null||r.value===null||r.gold>budget) continue;
    const group=groups.get(r.id)??[];
    group.push(r);
    groups.set(r.id,group);
  }
  const cost=selected.reduce((n,r)=>n+(r.gold??0),0);
  function evaluate(rows:Comparison[],cost:number):Path {
    const result=estimate(p,rows);
    return {rows,cost,power:result.power,gain:result.percent};
  }
  // Put one slot at another stage, or leave it unchanged without a row.
  function change(path:Path,id:string,row?:Comparison) {
    const old=path.rows.find(r=>r.id===id);
    const rows=path.rows.filter(r=>r.id!==id);
    if(row) rows.push(row);
    return evaluate(rows,path.cost-(old?.gold??0)+(row?.gold??0));
  }
  const initial=evaluate(selected,cost);
  const choices=Array.from(groups.values()).sort((a,b)=>a.length-b.length);
  const exact=choices.reduce((n,g)=>n*(g.length+1),1)<=10000;

  // Paths that miss the target even with every later slot at its best are dropped.
  function search(limit:number,target?:number) {
    let paths=[initial];
    const rest=choices.map(g=>g.reduce((a,b)=>b.gain>a.gain?b:a));
    for(const [i,group] of choices.entries()) {
      const next=paths.slice();
      for(const path of paths) for(const row of group) {
        const cost=path.cost+row.gold!;
        if(cost<=limit) next.push(evaluate([...path.rows,row],cost));
      }
      const later=rest.slice(i+1);
      paths=exact?next:compact(next,target===undefined?undefined:
        path=>path.power>=target||estimate(p,[...path.rows,...later]).power>=target);
    }
    return paths.sort((a,b)=>a.cost-b.cost||b.gain-a.gain);
  }

  // Buy the cheapest remaining gain first. Only the leading slot is rescored,
  // since buying elsewhere barely moves the order.
  function climb(start:Path,limit:number) {
    const path=[start];
    const leading=new Map<string,Step>();
    function leader(id:string,round:number) {
      const now=path[path.length-1];
      const from=now.rows.find(r=>r.id===id);
      let best:Step|undefined;
      for(const row of groups.get(id)!) {
        if(row.to<=(from?.to??row.from)) continue;
        const next=change(now,id,row);
        const cost=next.cost-now.cost, gain=next.gain-now.gain;
        if(next.cost>limit||gain<=0) continue;
        const rate=cost>0?gain/cost:Infinity;
        if(!best||rate>best.rate||(rate===best.rate&&next.gain>best.path.gain)) best={path:next,rate,round};
      }
      if(best) leading.set(id,best); else leading.delete(id);
    }
    for(const id of groups.keys()) leader(id,0);
    for(let round=0;leading.size;) {
      const [id,step]=Array.from(leading).reduce((a,b)=>b[1].rate>a[1].rate?b:a);
      if(step.round===round) { path.push(step.path); round++; }
      leader(id,round);
    }
    return path;
  }

  // Drop whatever the target does not need, largest saving first.
  function trim(path:Path,target:number):Path {
    let best=path;
    for(const row of path.rows) {
      if(pinned.has(row.id)) continue;
      for(const lower of [undefined,...groups.get(row.id)!.filter(r=>r.gold!<row.gold!)]) {
        if(path.cost-row.gold!+(lower?.gold??0)>=best.cost) continue;
        const next=change(path,row.id,lower);
        if(next.power>=target) best=next;
      }
    }
    return best===path ? path : trim(best,target);
  }

  // Selected rows stay first; the rest read from cheapest to dearest gain.
  function finish(path:Path) {
    return [...selected,...path.rows.filter(r=>!pinned.has(r.id))
      .sort((a,b)=>(a.efficiency??Infinity)-(b.efficiency??Infinity))];
  }

  const paths=exact||Number.isFinite(budget)?search(budget):[];
  const rising=exact?[]:climb(initial,budget);
  let best=[...paths,...rising].reduce((a,b)=>b.gain>a.gain?b:a);
  if(!exact) best=climb(best,budget).at(-1)!;
  return {
    best:finish(best),maximum:best.power,exact,
    cheapest(target:number) {
      if(!Number.isFinite(target)) return null;
      if(target<=initial.power) return selected;
      if(exact) {
        const found=paths.find(r=>r.power>=target);
        return found?finish(found):null;
      }
      const first=[...rising,best].find(r=>r.power>=target);
      if(!first) return null;
      // A known price caps the next search, so its samples land where they matter.
      let found=trim(first,target);
      for(let pass=0;pass<2;pass++) {
        const next=search(found.cost,target).find(r=>r.power>=target);
        const cheaper=next&&trim(next,target);
        if(!cheaper||cheaper.cost>=found.cost) break;
        found=cheaper;
      }
      return finish(found);
    }
  };
}
