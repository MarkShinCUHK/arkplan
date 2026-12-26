import { calculateCombatPower, DEFAULT_COEFFICIENTS, roundHalfUp2, type CombatPowerInput,
  type EquipmentSlotSpec, type OptionEffect } from "../score";
import { statsByItem } from "../score/gear";
import { amplification, effectValue, phase } from "./gear-values";
import { kinds, type Roll } from "./infusion";
import { isRelic, isWeapon, slots, type Profile, type Upgrade } from "./types";

const EQUIPPED_COEFFS = {
  ...DEFAULT_COEFFICIENTS,
  useProfileAttackPower: false,
  useProfileBaseAttackPower: false,
};

export const dealerVersion = DEFAULT_COEFFICIENTS.formulaVersion;
export function gemAttack(p: Profile, level: number) {
  return p.gemBasePct?.[level] ?? Math.max(0,level-4)*.2;
}
export function engravingPercent(name: string, book: number, slot: number) {
  const table = DEFAULT_COEFFICIENTS.engravings;
  const grade = table.baseBonusPctByGradeAndName["유물"];
  const base = grade[name] ?? grade.default;
  return base ? base + book*table.perLevelBonusPct + slot*table.perEnhanceLevelBonusPct : 0;
}
export function polishLine(line: {name:string;value:number}): OptionEffect {
  const key = line.name.replace(/\s/g,"");
  return {category:"polishing", name:key, value:line.value, isPercent:key==="무기공격력"};
}
function infusionLines(id:number, roll:Roll, values?:number[]) {
  return roll.effects.map((e,i)=>({
    category:"magic_infusion", name:kinds[e.kind], isPercent:e.kind<2,
    value:values?.[i] ?? effectValue(e,roll.phase,isRelic(id),"dealer")
  }));
}

function build(p:Profile): CombatPowerInput {
  const equipmentSlots = p.gear.map(g=>({
    slotType:slots[g.id].replace(/ [12]$/,""), grade:g.grade, itemLevel:g.level,
    mainStat:g.main,weaponPower:g.attack,attackAmplification:g.amplification,
    slotHoningLevel:g.refine,polishingLevel:g.polish,
    polishingEffects:[
      ...(g.polished?.map(polishLine)??[]),
      ...(g.baseEffectPct?[{category:"extra_effect",name:"장비 기본 효과",value:g.baseEffectPct,isPercent:true}]:[])
    ],
    magicPhaseLevel:g.phase, magicPhaseBonusPct:(isRelic(g.id)?phase.relic:phase.normal)[g.phase],
    magicInfusions:infusionLines(g.id,{phase:g.phase,effects:g.effects??[]},g.effectValues)
  }));
  return {
    ...p.combat, characterName:"",className:p.job,role:"dealer",itemAvgLevel:p.level,equipmentSlots,
    mainStat:p.gear.reduce((s,g)=>s+g.main+(!g.effects?.length?g.extraMain:0),0),
    weaponPower:p.gear.reduce((s,g)=>s+g.attack,0),
    attackAmplification:p.gear.reduce((s,g)=>s+g.amplification,0),
    gems:p.gems.map(g=>({level:g.level,gemType:g.socket==="피해"?"damage":"haste",baseAttackBonusPct:gemAttack(p,g.level)})),
    engravings:p.engravings.map(e=>({name:e.name,grade:"유물",level:e.book,enhanceLevel:e.slot}))
  };
}

function prepare(p: Profile) {
  const base = build(p);
  const before = calculateCombatPower(base, EQUIPPED_COEFFS);
  const gearIndex = new Map(p.gear.map((g,i)=>[g.id,i]));
  const gemIndex = new Map(p.gems.map((g,i)=>[g.id,i]));
  function change(rows:Upgrade[]) {
    const equipmentSlots = [...base.equipmentSlots!];
    const gems = [...base.gems!], engravings = [...base.engravings!];
    const next = {...base,equipmentSlots,gems,engravings};
    let levels = 0;
    for (const row of new Map(rows.map(r=>[r.id,r])).values()) {
      const {kind,index,to} = row;
      if (kind==="slot" || kind==="book") {
        engravings[index] = {...engravings[index],[kind==="slot"?"enhanceLevel":"level"]:to};
      } else if (kind==="gem") {
        const i = gemIndex.get(index)!;
        gems[i] = {...gems[i],level:to,baseAttackBonusPct:gemAttack(p,to)};
      } else {
        const i = gearIndex.get(index)!;
        const g = p.gear[i], slot = {...equipmentSlots[i]};
        equipmentSlots[i] = slot;
        if (kind==="refine") {
          const amp = (isWeapon(index)?amplification.weapon:amplification.armor)[to];
          next.attackAmplification! += amp-g.amplification;
          slot.attackAmplification=amp;
          slot.slotHoningLevel=to;
        } else if (kind==="polish") {
          const steps=to-g.polish;
          levels+=steps*5;
          slot.itemLevel=g.level+steps*5;
          slot.polishingLevel=to;
          const known=statsByItem[[slot.slotType,g.grade,slot.itemLevel].join(":")];
          const scale=1.15**(steps/5);
          slot.mainStat=known?.[0]??Math.round(g.main*scale);
          slot.weaponPower=known?.[1]??Math.round(g.attack*scale);
          next.weaponPower+=slot.weaponPower-g.attack;
          next.mainStat+=slot.mainStat-g.main;
        } else {
          slot.magicPhaseLevel=to;
          slot.magicPhaseBonusPct=(isRelic(index)?phase.relic:phase.normal)[to];
          slot.magicInfusions=infusionLines(index,{phase:to,effects:g.effects??[]});
        }
      }
    }
    if (levels) next.itemAvgLevel=Math.floor((p.gear.reduce((s,g)=>s+g.level,0)+levels)*100/p.gear.length)/100;
    return next;
  }

  // Scale observed CP (minus flat orb bonus) by the modeled equipped-stat ratio.
  // Eliminates Open API Stats["공격력"] unexposed mainStat% inflation (dMS).
  function compare(next:CombatPowerInput) {
    const after=calculateCombatPower(next, EQUIPPED_COEFFS);
    const orbBefore=before.breakdown.orbFlatCombatPower??0;
    const orbAfter=after.breakdown.orbFlatCombatPower??0;
    const multBefore=before.unroundedVisibleTotal-orbBefore;
    const multAfter=after.unroundedVisibleTotal-orbAfter;
    const powerRaw=multBefore>0?Math.max(0,p.power-orbBefore)*(multAfter/multBefore)+orbAfter:p.power;
    const power=roundHalfUp2(powerRaw);
    const gain=roundHalfUp2(power-p.power);
    return {gain,power,
      percent:p.power>0?(powerRaw-p.power)*100/p.power:0,level:next.itemAvgLevel??p.level};
  }
  function roll(id:number, r:Roll) {
    const slot=gearIndex.get(id)!;
    const equipmentSlots=[...base.equipmentSlots!];
    equipmentSlots[slot]={...equipmentSlots[slot],magicPhaseLevel:r.phase,
      magicPhaseBonusPct:(isRelic(id)?phase.relic:phase.normal)[r.phase],magicInfusions:infusionLines(id,r)};
    return compare({...base,equipmentSlots}).gain;
  }
  function polish(next:OptionEffect,old?:OptionEffect) {
    const extra:EquipmentSlotSpec={slotType:"연마 비교",polishingEffects:old?[next,{...old,value:-old.value}]:[next]};
    return compare({...base,equipmentSlots:[...base.equipmentSlots!,extra]}).gain;
  }
  return {base,before,change,compare,roll,polish};
}
const cache=new WeakMap<Profile, ReturnType<typeof prepare>>();
export function dealer(p:Profile) {
  let result=cache.get(p);
  if (!result) { result=prepare(p); cache.set(p,result); }
  return result;
}
