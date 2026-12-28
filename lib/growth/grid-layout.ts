import { evaluateBuild, type Build, type HiddenState } from "../score/experimental";
import { gridParts } from "../score/build";
import type { Comparison } from "./cost";
import { bonus, family, gridId, readCore, stageAt } from "./grid-gems";
import { gemKinds, useful } from "./grid-roll";
import { gridModel, projectPlan, withGrid, type GridBuild } from "./projection";
import type { SolverAxis, SolverInput, SolverOption, SolverPick, SolverResult } from "./grid-solve";
import type { GridCore, GridGem, Profile, Role } from "./types";

export const coreGrades = ["영웅", "전설", "유물", "고대"] as const;
export type CoreGrade = typeof coreGrades[number];
export const supplies:Record<CoreGrade,number> = {"영웅":9,"전설":12,"유물":15,"고대":17};
const points:Record<CoreGrade,number[]> = {"영웅":[10],"전설":[10,14],"유물":[10,14,17,18,19,20],"고대":[10,14,17,18,19,20]};
/** Chaos cores with a settled combat power effect, by role. Order cores share one table. */
export const chaosCores:Record<Role,Record<string,string[]>> = {
  dealer:{"해":["현란한 공격","재빠른 공격","안정적인 공격"],"달":["불타는 일격","흡수의 일격","부수는 일격"],"별":["공격","무기"]},
  support:{"해":["신념의 강화","흐르는 마나","불굴의 강화"],"달":["낙인의 흔적","강철의 흔적","치명적인 흔적"],"별":["무기"]}
};

/** A core the player owns besides the equipped one. */
export type OwnedCore = { slot:string; type:string; grade:CoreGrade };
export type OwnedGem = { id:string; family:0|1; type:number; will:number; points:number; effects:GridGem["effects"] };
export type GemPlace = GridGem & { from:{core:number;slot:number} | null; owned:string | null };
export type LayoutCore = {
  core:GridCore; index:number; before:GridCore; changed:boolean;
  used:number; sum:number; gems:GemPlace[]; removed:GridGem[];
};
export type Layout = {
  profile:Profile; gain:number; power:number; exact:boolean; approx:boolean; moves:number;
  cores:LayoutCore[]; spare:GemPlace[]; row?:Comparison;
};

const axes:Record<Role,{names:string[]; axes:SolverInput["axes"]}> = {
  dealer:{names:["공격력","추가 피해","보스 피해"],axes:[65,97,130].map(num=>({num,den:12,round:false})) as SolverInput["axes"]},
  // Same weights as the score engine. A test compares the two.
  support:{names:["아군 공격 강화","아군 피해 강화","낙인력"],
    axes:[[65,6],[21,4],[97,12]].map(([num,den]):SolverAxis=>({num,den,round:true})) as SolverInput["axes"]}
};

export const coreIcon = (slot:string) =>
  "https://cdn-lostark.game.onstove.com/efui_iconatlas/use/use_13_"+(96+(slot.startsWith("혼돈")?3:0)+["해","달","별"].indexOf(slot.at(-1)!))+".png";
export const slotName = (c:GridCore) => c.name.split(" 코어")[0];
export const coreType = (c:GridCore) => c.name.match(/^질서의 (해|달|별) 코어/)?.[1] ?? c.name.split(":").at(-1)!.trim();
export const coreTitle = (c:GridCore) => c.name.split(" : ").at(-1)!;
export const gemKind = (g:Pick<GridGem,"name">) => gemKinds.findIndex(k=>k.names.some(n=>g.name.endsWith(n)));
export const gemLabel = (g:Pick<GridGem,"name">) => g.name.split(" : ").at(-1)!;
export const ownedName = (g:Pick<OwnedGem,"family"|"type">) =>
  (g.family?"혼돈":"질서")+"의 젬 : "+gemKinds[g.type].names[g.family];
export const gemIcon = (g:Pick<OwnedGem,"family"|"type">) =>
  "https://cdn-lostark.game.onstove.com/efui_iconatlas/use/use_13_"+(202+g.family*3+g.type)+".png";

/** Rules every finished gem obeys; a misread row breaks one of them. */
export function validGem(g:Pick<OwnedGem,"type"|"will"|"points"|"effects">) {
  const kind=gemKinds[g.type], cost=kind ? kind.base-g.will : 0;
  return !!kind && cost>=1 && cost<=5 && g.points>=1 && g.points<=5 && g.effects.length===2 &&
    g.effects[0].name!==g.effects[1].name &&
    g.effects.every(e=>kind.pool.includes(e.name) && Number.isInteger(e.level) && e.level>=1 && e.level<=5);
}
export const sameGem = (a:Pick<OwnedGem,"family"|"type"|"will"|"points"|"effects">, b:typeof a) =>
  a.family===b.family && a.type===b.type && a.will===b.will && a.points===b.points &&
  a.effects.map(e=>e.name+e.level).sort().join()===b.effects.map(e=>e.name+e.level).sort().join();

export function equippedGems(p:Profile):OwnedGem[] {
  return (p.grid?.cores??[]).flatMap((c,core)=>c.slots.flatMap((g,slot)=>g ? [{
    id:"worn-"+core+"-"+slot,family:family(c) as 0|1,type:gemKind(g),will:g.will,points:g.points,effects:g.effects
  }] : []));
}
/** How many equipped gems also appear in the scanned list, counting duplicates once each. */
export function overlap(worn:OwnedGem[], owned:OwnedGem[]) {
  const left=[...owned];
  return worn.filter(g=>{
    const i=left.findIndex(x=>sameGem(x,g));
    if (i>=0) left.splice(i,1);
    return i>=0;
  }).length;
}

export const layoutReady = (p:Profile) => !!gridModel(p) && !!p.grid?.cores.length &&
  p.grid.cores.every(c=>readCore(c).valid || !c.slots.some(Boolean) || !c.isActive);

// What a core adds at each stage, read from the score engine itself.
function stagesOf(build:Build, state:HiddenState, type:string, grade:string, active:boolean) {
  const base=evaluateBuild({...build,cores:[]},state).basic;
  const list:SolverOption["stages"]=[];
  let unknown=false;
  for (const point of points[grade as CoreGrade]??[]) {
    const core={type,ancient:grade==="고대",points:point,active};
    try {
      const alone={...build,cores:[core]}, parts=gridParts(alone);
      const {basic}=evaluateBuild(alone,state);
      const dealer=build.role==="dealer";
      list.push({point,log:Math.log(parts.mult)+Math.log((basic+(dealer?parts.flat:0))/base),
        add:dealer ? [parts.attackBp,parts.additional*100,0] : [0,0,0]});
    } catch (err) {
      if (!(err instanceof RangeError)) throw err;
      unknown=true;
      const last=list.at(-1);
      if (last) list.push({...last,point});
    }
  }
  return {list,unknown};
}

export type LayoutSetup = {
  input:SolverInput; pools:(OwnedGem & {from:GemPlace["from"]})[][]; order:number[][];
  choices:GridCore[][]; unknown:string[];
};

/** Per family: does the list already hold the equipped gems, because they were taken off before reading it? */
export function holdsWorn(p:Profile, owned:OwnedGem[]):[boolean,boolean] {
  const worn=equippedGems(p);
  return [0,1].map(f=>{
    const mine=worn.filter(g=>g.family===f);
    return mine.length>0 && overlap(mine,owned.filter(g=>g.family===f))>=mine.length*.6;
  }) as [boolean,boolean];
}

/** `owned` is added to the equipped gems, except in a family where `replace` says it already holds them. */
export function layoutSetup(p:Profile, owned:OwnedGem[], cores:OwnedCore[], minimum:Record<string,number>, replace=[false,false]):LayoutSetup | null {
  const model=gridModel(p);
  if (!model || !p.grid) return null;
  const {build,state}=model, {names,axes:curves}=axes[p.role];
  const worn=equippedGems(p), unknown=new Set<string>();
  const pools:LayoutSetup["pools"]=[[],[]];
  // A scanned copy of an equipped gem is the same gem, so keep its place.
  const rest=[...owned];
  for (const g of worn) {
    if (replace[g.family]) {
      const i=rest.findIndex(x=>sameGem(x,g));
      if (i<0) continue;
      rest.splice(i,1);
    }
    const [,core,slot]=g.id.split("-").map(Number);
    pools[g.family].push({...g,from:{core,slot}});
  }
  for (const g of rest) pools[g.family].push({...g,from:null});

  const order:number[][]=[[],[]], choices:GridCore[][]=p.grid.cores.map(c=>[c]);
  p.grid.cores.forEach((c,i)=>order[family(c)].push(i));
  for (const own of cores) {
    const i=p.grid.cores.findIndex(c=>slotName(c)===own.slot);
    if (i<0) continue;
    const old=p.grid.cores[i], order=!family(old);
    if (own.grade===old.grade && (order || own.type===coreType(old))) continue;
    choices[i].push({name:order ? old.name : own.slot+" 코어 : "+own.type,grade:own.grade,point:0,
      supply:supplies[own.grade],isActive:order ? old.isActive : true,
      stages:points[own.grade].map(point=>({point,text:""})),slots:[null,null,null,null]});
  }
  const input:SolverInput={axes:curves,families:order.map((indexes,f)=>({
    gems:pools[f].map(g=>({will:g.will,points:g.points,levels:names.map(name=>
      g.effects.reduce((n,e)=>n+(e.name===name ? e.level : 0),0)) as [number,number,number]})),
    slots:indexes.map(i=>({
      min:minimum[slotName(p.grid!.cores[i])]??0,
      options:choices[i].map(c=>{
        const {list,unknown:miss}=stagesOf(build,state,coreType(c),c.grade,c.isActive);
        if (miss) unknown.add(coreTitle(c));
        return {supply:c.supply,stages:list};
      }),
      current:{option:0,gems:pools[f].flatMap((g,n)=>g.from?.core===i ? [n] : [])}
    }))
  }))};
  return {input,pools,order,choices,unknown:[...unknown]};
}

export function currentPicks({input}:LayoutSetup):SolverPick[][] {
  return input.families.map(f=>f.slots.map(s=>s.current!));
}

const toGem = (g:LayoutSetup["pools"][number][number], p:Profile):GemPlace => {
  const old=g.from && p.grid!.cores[g.from.core].slots[g.from.slot];
  return {name:old?.name??ownedName(g),icon:old?.icon??gemIcon(g),will:g.will,points:g.points,effects:g.effects,
    from:g.from,owned:g.from ? null : g.id};
};

/** Turn solver indexes back into cores and gems, and price the result with the full engine. */
export function applyLayout(p:Profile, setup:LayoutSetup, result:SolverResult):Layout | null {
  const cores:LayoutCore[]=[];
  const spare:GemPlace[]=[];
  setup.order.forEach((indexes,f)=>{
    const pool=setup.pools[f], used=new Set<number>();
    indexes.forEach((index,k)=>{
      const {option,gems}=result.picks[f][k];
      const before=p.grid!.cores[index], choice=setup.choices[index][option];
      gems.forEach(n=>used.add(n));
      // Gems that stay keep their slot; newcomers fill the gaps.
      const slots:(GemPlace | null)[]=[null,null,null,null];
      const placed=gems.map(n=>toGem(pool[n],p));
      const stay=placed.filter(g=>g.from?.core===index);
      stay.forEach(g=>{ slots[g.from!.slot]=g; });
      placed.filter(g=>!stay.includes(g)).sort((a,b)=>a.will-b.will).forEach(g=>{ slots[slots.indexOf(null)]=g; });
      const list=slots.filter(g=>g!==null);
      const sum=list.reduce((n,g)=>n+g.points,0);
      cores.push({index,before,changed:option>0,sum,used:list.reduce((n,g)=>n+g.will,0),gems:list,
        removed:before.slots.filter((g,slot):g is GridGem=>!!g && !stay.some(x=>x.from!.slot===slot)),
        core:{...choice,point:0,slots:[...list,null,null,null,null].slice(0,4)}});
    });
    pool.forEach((g,n)=>{ if (!used.has(n)) spare.push(toGem(g,p)); });
  });
  cores.sort((a,b)=>a.index-b.index);
  for (const c of cores) c.core.point=stageAt(c.core,c.sum);

  const levels:Record<string,number>={};
  for (const c of cores) for (const g of c.gems) for (const e of g.effects) levels[e.name]=(levels[e.name]??0)+e.level;
  const {names}=axes.dealer;
  const pct=(name:string)=>bonus(name,levels[name]??0);
  const old=p.combat?.arkGrid?.gemEffects??[];
  const grid:GridBuild={
    cores:cores.map(({core})=>({type:coreType(core),ancient:core.grade==="고대",points:core.point,active:core.isActive})),
    supportLevels:[levels["아군 공격 강화"]??0,levels["아군 피해 강화"]??0,levels["낙인력"]??0],
    attackPct:pct("공격력"),additionalPct:pct("추가 피해"),bossPct:pct("보스 피해")
  };
  const next=withGrid(p,{
    grid:{cores:cores.map(c=>c.core),levels},
    combat:{...p.combat!,arkGrid:{
      cores:cores.map(({core:c})=>({name:c.name,point:c.point,grade:c.grade,isActive:c.isActive})),
      gemEffects:[...old.filter(e=>!names.includes(e.name)),
        ...names.map(name=>({category:"ark_grid",name,value:pct(name),isPercent:true}))]
    }}
  },grid);
  if (!next) return null;
  const moves=cores.reduce((n,c)=>n+c.gems.filter(g=>g.from?.core!==c.index).length,0);
  const layout:Layout={...next,power:next.profile.power,exact:result.exact,moves,cores,spare};
  const changed=cores.filter(c=>c.changed).length;
  if (next.gain<=0 || next.approx) return layout;
  const row=planRow(p,next.ratio,{
    name:"보유 젬 재배치",detail:"보유 젬 "+moves+"개 이동"+(changed?" · 코어 "+changed+"개 교체":""),gold:0,value:0,grade:"",goal:0,slot:0,pheons:0
  });
  if (row) { layout.row=row; layout.gain=row.gain; layout.power=row.power; }
  return layout;
}

type RowInput = {name:string;detail:string;gold:number;value:number;grade:string;goal:number;slot:number;pheons:number};
function planRow(p:Profile, ratio:number, r:RowInput):Comparison | undefined {
  const {name,detail,gold,value,...cut}=r;
  const row:Comparison={id:gridId,kind:"core",index:-1,from:0,to:1,min:1,max:1,name,icon:gemIcon({family:0,type:0}),
    gain:0,percent:0,power:p.power,level:p.level,gridSwap:{...cut,ratio,layout:true},detail,gold,value,manual:false,efficiency:null};
  const plan=projectPlan(p,[row]);
  if (!plan || plan.gain<=0) return;
  return {...row,gain:plan.gain,percent:plan.percent,power:plan.power,efficiency:gold ? gold/plan.gain : null};
}

/** A cut compared on the rearranged grid only makes sense together with the rearrangement. */
export function stackCut(p:Profile, layout:Layout, cut:Comparison):Comparison | undefined {
  if (!cut.gridSwap || !layout.row) return cut;
  return planRow(p,layout.row.gridSwap!.ratio*cut.gridSwap.ratio,{
    ...cut.gridSwap,name:"재배치 + "+cut.name,detail:layout.row.detail+" 뒤 가공",gold:cut.gold??0,value:cut.value??0
  });
}

export const usefulLevels = (role:Role, g:Pick<GridGem,"effects">) =>
  g.effects.reduce((n,e)=>n+(useful(role,e.name) ? e.level : 0),0);
