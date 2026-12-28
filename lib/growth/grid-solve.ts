// Exact assignment of owned gems to the six Ark Grid cores.
//
// Combat power is a product, so its logarithm is a sum: one constant per core
// stage plus three concave curves (one per gem effect). A tangent to a concave
// curve is never below it, which turns the whole problem into a linear one that
// bounds every arrangement from above. Order and chaos then separate, and each
// half is a three-core set packing solved with gem prices (Lagrangian bounds).
// Every arrangement whose bound reaches the best known value is scored exactly.

export type SolverGem = { will:number; points:number; levels:[number,number,number] };
/** Cumulative effect of a core once `point` is reached. `log` is a log multiplier, `add` basis points on each axis. */
export type SolverStage = { point:number; log:number; add:[number,number,number] };
export type SolverOption = { supply:number; stages:SolverStage[] };
export type SolverSlot = { options:SolverOption[]; min:number; current?:{ option:number; gems:number[] } };
export type SolverAxis = { num:number; den:number; round:boolean };
export type SolverInput = {
  axes:[SolverAxis,SolverAxis,SolverAxis];
  /** One entry for order and one for chaos; gems never cross. */
  families:{ gems:SolverGem[]; slots:SolverSlot[] }[];
};
export type SolverPick = { option:number; gems:number[] };
export type SolverResult = {
  /** Log multiplier of the whole grid. */
  value:number;
  picks:SolverPick[][];
  exact:boolean;
};

type Totals = [number,number,number];
type Sets = { a:Uint8Array; b:Uint8Array; c:Uint8Array; d:Uint8Array; option:Uint8Array; stage:Uint8Array; size:number };
type Pack = { value:number; log:number; add:Totals; levels:Totals; keep:number; picks:SolverPick[] };
type Side = { pool:number[]; gems:SolverGem[]; slots:SolverSlot[]; sets:Sets[]; prices:Float64Array };

const none=255, empty:SolverStage={point:0,log:0,add:[0,0,0]};
const zero=():Totals=>[0,0,0];
const units=(axis:SolverAxis,level:number)=>axis.round ? Math.round(level*axis.num/axis.den) : Math.floor(level*axis.num/axis.den+1e-9);
const log=(bp:number)=>Math.log(1+bp/10000);

export function gridValue(axes:SolverInput["axes"], stageLog:number, add:Totals, levels:Totals) {
  let value=stageLog;
  for (let k=0;k<3;k++) value+=log(add[k]+units(axes[k],levels[k]));
  return value;
}
const stageFor=(option:SolverOption,points:number)=>
  option.stages.reduce((best,s)=>s.point<=points && s.point>=best.point ? s : best,empty);

// At most twelve gems are worn. If twelve others are at least as good in every
// respect, one of them is always free to take this gem's place.
function candidates(gems:SolverGem[], keep:Set<number>, limit:number) {
  const better=(x:SolverGem,y:SolverGem)=>x.will<=y.will && x.points>=y.points && x.levels.every((n,k)=>n>=y.levels[k]);
  return gems.map((_,i)=>i).filter(i=>{
    if (keep.has(i)) return true;
    let n=0;
    for (let j=0;j<gems.length;j++) {
      if (j!==i && better(gems[j],gems[i]) && (!better(gems[i],gems[j]) || j<i) && ++n>=limit) return false;
    }
    return true;
  });
}

function enumerate(gems:SolverGem[], slot:SolverSlot):Sets {
  const rows:number[]=[];
  const n=gems.length;
  slot.options.forEach((option,o)=>{
    const add=(a:number,b:number,c:number,d:number,points:number)=>{
      if (points<slot.min) return;
      let stage=0;
      option.stages.forEach((s,i)=>{ if (s.point<=points) stage=i+1; });
      rows.push(a,b,c,d,o,stage);
    };
    add(none,none,none,none,0);
    for (let a=0;a<n;a++) {
      const w1=gems[a].will, p1=gems[a].points;
      if (w1>option.supply) continue;
      add(a,none,none,none,p1);
      for (let b=a+1;b<n;b++) {
        const w2=w1+gems[b].will, p2=p1+gems[b].points;
        if (w2>option.supply) continue;
        add(a,b,none,none,p2);
        for (let c=b+1;c<n;c++) {
          const w3=w2+gems[c].will, p3=p2+gems[c].points;
          if (w3>option.supply) continue;
          add(a,b,c,none,p3);
          for (let d=c+1;d<n;d++) {
            if (w3+gems[d].will<=option.supply) add(a,b,c,d,p3+gems[d].points);
          }
        }
      }
    }
  });
  const size=rows.length/6;
  const column=(k:number)=>Uint8Array.from({length:size},(_,i)=>rows[i*6+k]);
  return {a:column(0),b:column(1),c:column(2),d:column(3),option:column(4),stage:column(5),size};
}

function values(side:Side, index:number, slope:Totals, axes:SolverInput["axes"]) {
  const {gems,slots}=side, sets=side.sets[index];
  const worth=new Float64Array(256);
  gems.forEach((g,i)=>{ for (let k=0;k<3;k++) worth[i]+=slope[k]*g.levels[k]*axes[k].num/axes[k].den; });
  const core=slots[index].options.map(o=>[empty,...o.stages].map(s=>s.log+s.add.reduce((n,x,k)=>n+x*slope[k],0)));
  const out=new Float64Array(sets.size);
  for (let i=0;i<sets.size;i++) {
    out[i]=core[sets.option[i]][sets.stage[i]]+worth[sets.a[i]]+worth[sets.b[i]]+worth[sets.c[i]]+worth[sets.d[i]];
  }
  return out;
}

const members=(s:Sets,i:number)=>[s.a[i],s.b[i],s.c[i],s.d[i]].filter(g=>g!==none);

type Bound = { total:number; tops:number[]; base:number };
// Dual of the set packing: charge a price for each gem and let the cores choose
// freely. Any prices give a valid upper bound; subgradient steps tighten it.
function price(side:Side, worth:Float64Array[], target:number, rounds:number) {
  const {sets,prices,gems}=side, n=gems.length;
  let best:Bound={total:Infinity,tops:[],base:0}, bestPrices=prices.slice();
  const lambda=new Float64Array(256);
  lambda.set(prices);
  let step=1, stale=0;
  for (let round=0;round<rounds;round++) {
    const used=new Int8Array(n);
    let base=0;
    for (let g=0;g<n;g++) base+=lambda[g];
    const tops=sets.map((s,k)=>{
      const v=worth[k];
      let top=-Infinity, at=0;
      for (let i=0;i<s.size;i++) {
        const x=v[i]-lambda[s.a[i]]-lambda[s.b[i]]-lambda[s.c[i]]-lambda[s.d[i]];
        if (x>top) { top=x; at=i; }
      }
      for (const g of members(s,at)) used[g]++;
      return top;
    });
    const total=base+tops.reduce((a,b)=>a+b,0);
    if (total<best.total-1e-9) { best={total,tops,base}; bestPrices=lambda.slice(); stale=0; }
    else if (++stale>12) { step/=2; stale=0; lambda.set(bestPrices); if (step<1e-3) break; continue; }
    let norm=0;
    for (let g=0;g<n;g++) if (used[g]!==1 && (used[g]>1 || lambda[g]>0)) norm+=(used[g]-1)**2;
    if (!norm || best.total-target<1e-10) break;
    const move=step*Math.max(total-target,1e-6)/norm;
    for (let g=0;g<n;g++) lambda[g]=Math.max(0,lambda[g]+move*(used[g]-1));
  }
  side.prices=bestPrices;
  return best;
}

type Visit = (rows:number[],value:number)=>number;
const budget=500_000_000;
/** Visits every disjoint choice worth at least the floor returned by `visit`. False if the work limit is hit. */
function search(side:Side, worth:Float64Array[], bound:Bound, floor:number, visit:Visit) {
  const {sets,prices}=side, count=sets.length;
  const reduced=sets.map((s,k)=>{
    const lists:{i:number;x:number;lo:number;hi:number}[]=[];
    const slack=floor-(bound.total-bound.tops[k]);
    for (let i=0;i<s.size;i++) {
      const x=worth[k][i]-prices[s.a[i]]-prices[s.b[i]]-prices[s.c[i]]-prices[s.d[i]];
      if (x<slack-1e-12) continue;
      let lo=0, hi=0;
      for (const g of members(s,i)) if (g<30) lo|=1<<g; else hi|=1<<(g-30);
      lists.push({i,x,lo,hi});
    }
    return lists.sort((a,b)=>b.x-a.x);
  });
  // Branch on the shortest list first; the rest is a bounded nested loop.
  const order=reduced.map((_,k)=>k).sort((a,b)=>reduced[a].length-reduced[b].length);
  const rest=new Array(count+1).fill(0);
  for (let d=count-1;d>=0;d--) rest[d]=rest[d+1]+(reduced[order[d]][0]?.x??-Infinity);
  const rows=new Array<number>(count).fill(0);
  let work=0, limit=floor;
  const walk=(depth:number,sum:number,value:number,lo:number,hi:number):boolean=>{
    if (depth===count) {
      if (value>=limit-1e-12) limit=Math.max(limit,visit(rows,value));
      return true;
    }
    const k=order[depth];
    for (const r of reduced[k]) {
      if (sum+r.x+rest[depth+1]<limit-1e-12) break;
      if (++work>budget) return false;
      if ((r.lo&lo)||(r.hi&hi)) continue;
      rows[k]=r.i;
      if (!walk(depth+1,sum+r.x,value+worth[k][r.i],lo|r.lo,hi|r.hi)) return false;
    }
    return true;
  };
  return walk(0,bound.base,0,0,0);
}

function describe(side:Side, rows:number[], value:number):Pack {
  const pack:Pack={value,log:0,add:zero(),levels:zero(),keep:0,picks:[]};
  rows.forEach((row,k)=>{
    const s=side.sets[k], slot=side.slots[k], option=s.option[row];
    const stage=s.stage[row] ? slot.options[option].stages[s.stage[row]-1] : empty;
    const gems=members(s,row);
    pack.log+=stage.log;
    for (let x=0;x<3;x++) {
      pack.add[x]+=stage.add[x];
      for (const g of gems) pack.levels[x]+=side.gems[g].levels[x];
    }
    const picks=gems.map(g=>side.pool[g]);
    if (slot.current) {
      pack.keep+=picks.filter(g=>slot.current!.gems.includes(g)).length;
      if (slot.current.option!==option) pack.keep-=.5;
    }
    pack.picks.push({option,gems:picks});
  });
  return pack;
}

const stateKey=(p:Pack)=>p.log.toFixed(12)+"|"+p.add.map(n=>n.toFixed(4))+"|"+p.levels;

/** Greedy start: fill each core with its best remaining set. */
function greedy(side:Side, worth:Float64Array[]) {
  if (!side.sets.length) return {value:0,rows:[]};
  let best=-Infinity, rows:number[]=[];
  for (const start of side.sets.keys()) {
    const used=new Uint8Array(256), pick:number[]=[];
    let value=0;
    for (let n=0;n<side.sets.length;n++) {
      const k=(start+n)%side.sets.length, s=side.sets[k];
      let top=-Infinity, at=-1;
      for (let i=0;i<s.size;i++) {
        if (worth[k][i]>top && !used[s.a[i]] && !used[s.b[i]] && !used[s.c[i]] && !used[s.d[i]]) { top=worth[k][i]; at=i; }
      }
      if (at<0) { value=-Infinity; break; }
      for (const g of members(s,at)) used[g]=1;
      pick[k]=at;
      value+=top;
    }
    if (value>best) { best=value; rows=pick; }
  }
  return {value:best,rows};
}

function best(side:Side, axes:SolverInput["axes"], slope:Totals) {
  const worth=side.sets.map((_,k)=>values(side,k,slope,axes));
  const start=greedy(side,worth);
  if (!Number.isFinite(start.value)) return null;
  const bound=price(side,worth,start.value,240);
  let top=start.value, rows=start.rows;
  const exact=search(side,worth,bound,top,(r,v)=>{ if (v>top) { top=v; rows=[...r]; } return top; });
  return {worth,bound,exact,pack:describe(side,rows,top)};
}

/** Null when a minimum point requirement cannot be met with these gems. */
export function solveGrid({axes,families}:SolverInput):SolverResult | null {
  const sides=families.map(({gems,slots}):Side=>{
    const worn=new Set(slots.flatMap(s=>s.current?.gems??[]));
    const pool=candidates(gems,worn,slots.length*4);
    if (pool.length>60) pool.length=60;
    const list=pool.map(i=>gems[i]);
    const shared=new Map<string,Sets>();
    const sets=slots.map(slot=>{
      const key=JSON.stringify([slot.min,slot.options]);
      if (!shared.has(key)) shared.set(key,enumerate(list,slot));
      return shared.get(key)!;
    });
    return {pool,gems:list,slots,sets,prices:new Float64Array(256)};
  });
  const capped=families.some(({gems,slots},i)=>sides[i].pool.length===60 &&
    candidates(gems,new Set(slots.flatMap(s=>s.current?.gems??[])),slots.length*4).length>60);
  const offset=axes.map(a=>a.round ? .5 : 0);
  const at=(k:number,packs:Pack[])=>offset[k]+packs.reduce((n,p)=>n+p.add[k]+p.levels[k]*axes[k].num/axes[k].den,0);
  const score=(packs:Pack[])=>{
    const add=zero(), levels=zero();
    let sum=0;
    for (const p of packs) {
      sum+=p.log;
      for (let k=0;k<3;k++) { add[k]+=p.add[k]; levels[k]+=p.levels[k]; }
    }
    return gridValue(axes,sum,add,levels);
  };

  // Move the tangent to the solution it produces until it stops improving.
  let point:Totals=[250,400,500], winner:Pack[] | null=null, value=-Infinity, exact=!capped;
  for (let round=0;round<8;round++) {
    const slope=point.map(t=>1/(10000+t)) as Totals;
    const found=sides.map(side=>best(side,axes,slope));
    if (found.some(f=>!f)) return null;
    const packs=found.map(f=>f!.pack), now=score(packs);
    if (now>value+1e-12) { value=now; winner=packs; }
    const next=[0,1,2].map(k=>at(k,packs)) as Totals;
    if (next.every((t,k)=>Math.abs(t-point[k])<1e-6)) break;
    point=next;
  }
  if (!winner) return null;

  // Certify: score everything whose tangent bound still reaches the winner.
  point=[0,1,2].map(k=>at(k,winner!)) as Totals;
  const slope=point.map(t=>1/(10000+t)) as Totals;
  const base=point.reduce((n,t,k)=>n+log(t)-slope[k]*(t-offset[k]),0);
  const found=sides.map(side=>best(side,axes,slope)!);
  const tops=found.map(f=>f.pack.value);
  const total=tops.reduce((a,b)=>a+b,0);
  const lists=sides.map((side,i)=>{
    const floor=value-base-(total-tops[i])-1e-10, states=new Map<string,Pack>();
    const complete=search(side,found[i].worth,found[i].bound,floor,(rows,v)=>{
      const pack=describe(side,rows,v), key=stateKey(pack), old=states.get(key);
      if (!old || pack.keep>old.keep) states.set(key,pack);
      return floor;
    });
    exact=exact && complete && found[i].exact;
    return [...states.values()].sort((a,b)=>b.value-a.value);
  });
  let keep=winner.reduce((n,p)=>n+p.keep,0);
  const combine=(chosen:Pack[],sum:number,depth:number)=>{
    if (depth===lists.length) {
      const now=score(chosen), kept=chosen.reduce((n,p)=>n+p.keep,0);
      if (now>value+1e-11 || (now>value-1e-11 && kept>keep)) { value=Math.max(value,now); winner=[...chosen]; keep=kept; }
      return;
    }
    const rest=lists.slice(depth+1).reduce((n,l)=>n+(l[0]?.value??0),0);
    for (const p of lists[depth]) {
      if (base+sum+p.value+rest<value-1e-10) break;
      combine([...chosen,p],sum+p.value,depth+1);
    }
  };
  combine([],0,0);
  return {value,picks:winner.map(p=>p.picks),exact};
}

/** Score a given arrangement with the same rules, for the current grid. */
export function scoreGrid({axes,families}:SolverInput, picks:SolverPick[][]) {
  const add=zero(), levels=zero();
  let sum=0;
  families.forEach(({gems,slots},f)=>slots.forEach((slot,k)=>{
    const {option,gems:worn}=picks[f][k];
    const stage=slot.options[option] ? stageFor(slot.options[option],worn.reduce((n,g)=>n+gems[g].points,0)) : empty;
    sum+=stage.log;
    for (let x=0;x<3;x++) {
      add[x]+=stage.add[x];
      for (const g of worn) levels[x]+=gems[g].levels[x];
    }
  }));
  return gridValue(axes,sum,add,levels);
}
