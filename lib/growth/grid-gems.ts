import { DEFAULT_COEFFICIENTS } from "../score";
import { projectGrid, scoreModel } from "./projection";
import { dealer } from "./dealer";
import { gemKinds, prepareGoal, useful } from "./grid-roll";
import type { GridCore, GridGem, Profile, Role } from "./types";

export type GridSelection = {
  core:number; slot:number; type:number; next:boolean; minLevel:number; line:string; minPower?:number;
};
export const gridId = "grid-gem";
export const family = (c:GridCore) => c.name.startsWith("혼돈") ? 1 : 0;
export const gemName = (c:GridCore,type:number) =>
  (family(c)?"혼돈":"질서")+"의 젬 : "+gemKinds[type].names[family(c)];
export const stageAt = (core:GridCore, sum:number) =>
  core.stages.reduce((max,s)=>s.point<=sum ? Math.max(max,s.point) : max,0);

export function readCore(core:GridCore) {
  let used=0, sum=0, count=0;
  for (const g of core.slots) {
    if (!g || !g.will || used+g.will>core.supply) break;
    used+=g.will;
    sum+=g.points;
    count++;
  }
  const next=core.stages.find(s=>s.point>sum);
  const valid=core.isActive && core.supply>0 && !!core.stages.length && core.point===stageAt(core,sum) &&
    core.slots.every((g,i)=>!g || (i<count && g.points>0 && g.points<=5 && g.effects.length===2));
  return {used,sum,count,next,valid};
}

function levels(g:GridGem | null, role:Role) {
  return g?.effects.reduce((n,e)=>n+(useful(role,e.name)?e.level:0),0) ?? 0;
}

export function requirement(p:Profile, s:GridSelection) {
  const c=p.grid!.cores[s.core], r=readCore(c), old=c.slots[s.slot], type=gemKinds[s.type];
  const goal=s.next && r.next ? r.next.point : c.point;
  const remaining=r.sum-(old?.points??0);
  const will=c.supply-r.used+(old?.will??0);
  const efficiency=Math.max(1,type.base-will), points=Math.max(1,goal-remaining);
  const error=!r.valid || s.slot>r.count ? "활성 슬롯을 확인할 수 없습니다." :
    s.next && !r.next ? "현재 등급의 마지막 단계입니다." :
    points>5 ? "이 슬롯은 "+points+"P가 필요합니다. 한 젬은 최대 5P까지 가능합니다." :
    efficiency>5 ? "의지력이 "+(efficiency-5)+" 부족합니다. 기본 의지력이 더 낮은 젬이나 다른 슬롯을 고르세요." : "";
  return {c,r,old,type,goal,remaining,will,efficiency,points,error,oldLevels:levels(old,p.role)};
}

// The armory rounds down the aggregate percentage once, not each gem.
const units:Record<string,number>={"공격력":65,"추가 피해":97,"보스 피해":130};
export function bonus(name:string,level:number) {
  return Math.floor(units[name]*level/12)/100;
}
function canScore(p:Profile,c:GridCore) {
  if (!p.combat?.arkGrid || !p.grid) return false;
  if (scoreModel(p)) return true;
  if (p.role!=="dealer") return false;
  const coeffs=DEFAULT_COEFFICIENTS.arkGrid;
  const supported = Object.entries(coeffs.corePointBonusByType??{}).some(([key,grades])=>c.name.includes(key) && grades[c.grade]) ||
    Object.entries(coeffs.coreAdditiveEffectsByType??{}).some(([key,t])=>c.name.includes(key) && t.byGradeAndPoint[c.grade]) ||
    /: (공격|무기)$/.test(c.name);
  return supported && Object.keys(units).every(name=>{
    const percent = p.combat?.arkGrid?.gemEffects?.find(e=>e.name===name)?.value ?? 0;
    return percent===bonus(name,p.grid!.levels[name]??0);
  });
}

export function swapGain(p:Profile, s:GridSelection, points:number, effects:GridGem["effects"]) {
  const {c,old,remaining}=requirement(p,s);
  const engine=dealer(p);
  const base=engine.base;
  const level={...p.grid!.levels};
  for (const e of old?.effects??[]) level[e.name]=(level[e.name]??0)-e.level;
  for (const e of effects) level[e.name]=(level[e.name]??0)+e.level;
  const gemEffects=base.arkGrid!.gemEffects!.filter(e=>!units[e.name]);
  for (const name of Object.keys(units)) {
    gemEffects.push({category:"ark_grid",name,value:bonus(name,level[name]??0),isPercent:true});
  }
  const point=stageAt(c,remaining+points);
  if (scoreModel(p)) {
    const pct=(name:string)=>gemEffects.find(e=>e.name===name)?.value??0;
    return projectGrid(p,s.core,point,level,pct("공격력"),pct("추가 피해"),pct("보스 피해")) ?? NaN;
  }
  const cores=base.arkGrid!.cores!.map((core,i)=>i===s.core ? {...core,point} : core);
  const ctx={...base.attackContext};
  // Chaos Star attack bonuses are in the attack context, not the core multiplier.
  for (const stage of c.stages) {
    if (stage.point<=c.point || stage.point>point) continue;
    const text=stage.text.replaceAll(",","");
    if (c.name.endsWith(": 공격")) {
      ctx.finalFlat=(ctx.finalFlat??0)+Number(text.match(/공격력이\s*(\d+)\s*증가/)?.[1]??0)+Number(text.match(/추가로\s*(\d+)\s*증가/)?.[1]??0);
      ctx.finalPct=(ctx.finalPct??0)+Number(text.match(/공격력이\s*([\d.]+)%/)?.[1]??0);
    } else if (c.name.endsWith(": 무기") && text.includes("무기 공격력")) {
      ctx.weaponFlat=(ctx.weaponFlat??0)+Number(text.match(/(?:공격력이?|추가로)\s*(\d+)\s*증가/)?.[1]??0);
      ctx.weaponPct=(ctx.weaponPct??0)+Number(text.match(/무기 공격력이?\s*([\d.]+)%/)?.[1]??0);
    }
  }
  return engine.compare({...base,arkGrid:{cores,gemEffects},attackContext:ctx}).gain;
}

export function goalFor(p:Profile, s:GridSelection) {
  const {c,type,efficiency,points,error,oldLevels,remaining}=requirement(p,s);
  let scored=canScore(p,c);
  if (error) return {scored,error};
  const cache=new Map<string,number>();
  const coreGain=Array.from({length:6},(_,point)=>point>=points && scored ?
    swapGain(p,s,point,requirement(p,s).old?.effects??[]) : 0);
  if (coreGain.some(n=>!Number.isFinite(n))) {
    scored=false;
    coreGain.fill(0);
  }
  const goal=prepareGoal({efficiency,points,gain(point,i,j,a,b){
    const effects=[{name:type.pool[i],level:a},{name:type.pool[j],level:b}];
    const good=effects.filter(e=>useful(p.role,e.name));
    const sum=good.reduce((v,e)=>v+e.level,0);
    const level=s.line==="any" ? Math.max(0,...good.map(e=>e.level)) :
      s.line==="both" ? (good.length===2 ? Math.min(a,b) : 0) :
      s.line ? good.find(e=>e.name===s.line)?.level??0 : sum;
    if (level<s.minLevel) return -Infinity;
    const stage=stageAt(c,remaining+point);
    if (!scored) return stage>c.point || sum>oldLevels ? 0 : -Infinity;
    const key=stage+":"+good.map(e=>e.name+e.level).sort().join(",");
    if (!cache.has(key)) cache.set(key,swapGain(p,s,point,effects));
    const gain=cache.get(key)!;
    return gain>=(s.minPower??0.01) ? gain : -Infinity;
  }});
  return {scored,goal,coreGain,error:goal.possible ? "" : "목표를 충족할 수 없습니다."};
}
