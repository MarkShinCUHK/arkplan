import { calculateCombatPower, calibrate, DEFAULT_COEFFICIENTS, roundHalfUp2, type CombatPowerInput,
  type EquipmentSlotSpec, type OptionEffect } from "../score";
import { amplification, effectValue, phase } from "./gear-values";
import { kinds, type Roll } from "./infusion";
import { optionsOf, type Mix } from "./options";
import { polishAt } from "./polish-stages";
import { openedLine, tuningOf } from "./tune";
import { isRelic, isWeapon, slots, type Profile, type Upgrade } from "./types";

const EQUIPPED_COEFFS = {
  ...DEFAULT_COEFFICIENTS,
  useProfileAttackPower: false,
  useProfileBaseAttackPower: false,
};

export type CoreMilestone = { grade: string; point: number; bonusPct: number; label: string };
const coreGradeOrder = ["전설", "유물", "고대"];

export function coreSteps(name: string): CoreMilestone[] {
  const byType = DEFAULT_COEFFICIENTS.arkGrid.corePointBonusByType ?? {};
  const addMap = DEFAULT_COEFFICIENTS.arkGrid.coreAdditiveEffectsByType ?? {};
  let bestKey = "";
  let gradeTable: Record<string, Record<string, number>> | undefined;
  for (const key of Object.keys(byType)) {
    if (name.includes(key) && key.length > bestKey.length) {
      bestKey = key;
      gradeTable = byType[key];
    }
  }
  if (!gradeTable) {
    for (const key of Object.keys(addMap)) {
      if (name.includes(key) && key.length > bestKey.length) {
        bestKey = key;
        gradeTable = addMap[key].byGradeAndPoint;
      }
    }
  }
  if (!gradeTable) return [];
  const raw: CoreMilestone[] = [];
  for (const grade of coreGradeOrder) {
    const pts = gradeTable[grade];
    if (!pts) continue;
    for (const [pt, val] of Object.entries(pts).sort((a, b) => Number(a[0]) - Number(b[0]))) {
      if (grade==="전설" && Number(pt)>14) continue;
      raw.push({ grade, point: Number(pt), bonusPct: val, label: `${grade} ${pt}P` });
    }
  }
  // Keep strictly increasing milestones so every step up improves Combat Power.
  const out: CoreMilestone[] = [];
  for (const m of raw) {
    const prev = out.at(-1);
    if (!prev || m.bonusPct > prev.bonusPct + 1e-9) out.push(m);
  }
  return out;
}

export function currentCoreStep(name: string, grade: string, point: number): number {
  const steps = coreSteps(name);
  if (!steps.length) return -1;
  const rank = coreGradeOrder.indexOf(grade);
  let idx = 0;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const sr = coreGradeOrder.indexOf(s.grade);
    if (sr < rank || (sr === rank && s.point <= point)) idx = i;
  }
  return idx;
}

export type InferredExtras = {
  unexpBaseAtkPct: number;
  apiMainStatInflationPct: number | null;
  petHint: string;
};

export type NaesilDelta = {
  baseAtkPctDelta?: number;
  mainStatPctDelta?: number;
  mainFlatDelta?: number;
  combatStatDelta?: number;
  arkGridBossPctDelta?: number;
  arkGridAddPctDelta?: number;
  arkGridAtkPctDelta?: number;
  orb?: { name: string; paradisePower?: number; fixedDamage?: number } | null;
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
export function polishLine(line: {name:string;value:number;isPercent?:boolean}): OptionEffect {
  const key = line.name.replace(/\s/g,"");
  return {category:"polishing", name:key, value:line.value, isPercent:line.isPercent ?? (key==="무기공격력")};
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

function addEffects(slot:EquipmentSlotSpec, lines:{name:string;value:number}[]) {
  slot.polishingEffects=[...slot.polishingEffects??[],...lines.map(polishLine)];
}

function prepare(p: Profile) {
  const base = build(p);
  const before = calculateCombatPower(base, EQUIPPED_COEFFS);
  const gearIndex = new Map(p.gear.map((g,i)=>[g.id,i]));
  const gemIndex = new Map(p.gems.map((g,i)=>[g.id,i]));
  function change(rows:Upgrade[]) {
    const equipmentSlots = [...base.equipmentSlots!];
    const gems = [...base.gems!], engravings = [...base.engravings!];
    const cores = base.arkGrid?.cores ? [...base.arkGrid.cores] : undefined;
    const avatarPct = p.avatarSlots?.length === 4 ? p.avatarSlots.map(a => a.pct) : undefined;
    let avatarChanged = false;
    const mixes: Record<number,Mix> = {};
    const next = {...base,equipmentSlots,gems,engravings,gridRatio:1,mixes,
      ...(cores ? {arkGrid:{...base.arkGrid,cores}} : {})};
    let levels = 0;
    for (const row of new Map(rows.map(r=>[r.id,r])).values()) {
      const {kind,index,to} = row;
      if (row.gridSwap) {
        next.gridRatio=row.gridSwap.ratio;
      } else if (kind==="slot" || kind==="book") {
        engravings[index] = {...engravings[index],[kind==="slot"?"enhanceLevel":"level"]:to};
      } else if (kind==="gem") {
        const i = gemIndex.get(index)!;
        gems[i] = {...gems[i],level:to,baseAttackBonusPct:gemAttack(p,to)};
      } else if (kind==="avatar") {
        if (avatarPct && index >= 0 && index < avatarPct.length) {
          avatarPct[index] = to;
          avatarChanged = true;
        } else {
          next.avatarMainStatPct = to;
        }
      } else if (kind==="core" && cores && cores[index]) {
        const steps = coreSteps(cores[index].name);
        const step = steps[to];
        if (step) cores[index] = {...cores[index], grade: step.grade, point: step.point};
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
          const {grade,polish,level,stats}=polishAt(g,to);
          levels+=level-g.level;
          slot.grade=grade;
          slot.itemLevel=level;
          slot.polishingLevel=polish;
          const scale=1.15**((level-g.level)/25);
          slot.mainStat=stats?.[0]??Math.round(g.main*scale);
          slot.weaponPower=stats?.[1]??Math.round(g.attack*scale);
          next.weaponPower+=slot.weaponPower-g.attack;
          next.mainStat+=slot.mainStat-g.main;
          // Only ancient items have effects. Those not opened yet count as their average.
          if (grade==="고대") for (let line=grade===g.grade?g.polish+1:1;line<=polish;line++)
            addEffects(slot,openedLine(index,line,p.role==="support"));
        } else if (kind==="tune") {
          for (const line of tuningOf(p,index).slice(0,to)) addEffects(slot,line.change);
        } else if (kind==="option") {
          mixes[i]=optionsOf(p,index)!.stages[to-1].mix;
        } else {
          slot.magicPhaseLevel=to;
          slot.magicPhaseBonusPct=(isRelic(index)?phase.relic:phase.normal)[to];
          slot.magicInfusions=infusionLines(index,{phase:to,effects:g.effects??[]});
        }
      }
    }
    // Last, because the lines grow with the phase.
    for (const [i,mix] of Object.entries(mixes)) {
      const slot=equipmentSlots[+i], {id}=p.gear[+i];
      slot.magicPhaseLevel=Math.max(1,slot.magicPhaseLevel??0);
      slot.magicInfusions=mix.map((amounts,kind)=>({category:"magic_infusion",name:kinds[kind],isPercent:kind<2,
        value:amounts.reduce((sum,n,grade)=>sum+n*effectValue({kind,grade},slot.magicPhaseLevel!,isRelic(id),"dealer"),0)}));
    }
    if (avatarChanged && avatarPct) next.avatarMainStatPct = avatarPct.reduce((sum, v) => sum + v, 0);
    if (levels) next.itemAvgLevel=Math.floor((p.gear.reduce((s,g)=>s+g.level,0)+levels)*100/p.gear.length)/100;
    return next;
  }

  // Scale observed CP (minus flat orb bonus) by the modeled equipped-stat ratio.
  // Eliminates Open API Stats["공격력"] unexposed mainStat% inflation (dMS).
  function compare(next:CombatPowerInput & {gridRatio?:number}) {
    const after=calculateCombatPower(next, EQUIPPED_COEFFS);
    const orbBefore=before.breakdown.orbFlatCombatPower??0;
    const orbAfter=after.breakdown.orbFlatCombatPower??0;
    const multBefore=before.unroundedVisibleTotal-orbBefore;
    // A stochastic swap contributes its conditional mean, excluding the fixed orb.
    const multAfter=(after.unroundedVisibleTotal-orbAfter)*(next.gridRatio??1);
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
  function infer(): InferredExtras {
    let unexpBaseAtkPct = 0;
    let apiMainStatInflationPct: number | null = null;
    try {
      const cal = calibrate(base, p.power, EQUIPPED_COEFFS);
      unexpBaseAtkPct = Math.round(cal.inferredParameter * 10000) / 100;
      const apiAtk = p.combat?.profileAttackPower;
      if (apiAtk && apiAtk > 0) {
        const calibrated = calculateCombatPower(base, EQUIPPED_COEFFS, cal);
        const eqAtk = calibrated.effectiveBaseAttackPower;
        if (eqAtk > 0) {
          let agAtkPct = 0;
          for (const eff of base.arkGrid?.gemEffects ?? []) {
            if (eff.name.replace(/\s/g, "") === "공격력" && eff.isPercent !== false) agAtkPct += eff.value;
          }
          const finalMult = 1 + ((base.attackContext?.finalPct ?? 0) + agAtkPct) / 100;
          const finalFlat = base.attackContext?.finalFlat ?? 0;
          const basicEq = eqAtk / finalMult - finalFlat;
          const basicApi = apiAtk / finalMult - finalFlat;
          if (basicEq > 0 && basicApi > 0) {
            const amp = 1 + (base.attackAmplification ?? 0) / DEFAULT_COEFFICIENTS.attackAmplificationDivisor;
            const totalBasePct = calibrated.visibleBaseAttackPctBonus + cal.inferredParameter;
            const orbRule = base.orbSpec?.name?.includes("뇌운")
              ? DEFAULT_COEFFICIENTS.orb?.flatBaseAtkByName?.["뇌운의 보주"] : undefined;
            const orbFlat = orbRule
              ? Math.floor(orbRule.base + orbRule.perParadisePower * (base.orbSpec?.paradisePower ?? 0) + 1e-9)
              : 0;
            let flatExtra = orbFlat;
            for (const sl of base.equipmentSlots ?? []) {
              for (const ln of [...(sl.polishingEffects ?? []), ...(sl.magicInfusions ?? [])]) {
                if (ln.name.replace(/\s/g, "") === "기본공격력" && ln.isPercent === false) flatExtra += ln.value;
              }
            }
            const pureEq = basicEq / (amp * (1 + totalBasePct)) - flatExtra;
            const pureApi = basicApi / (amp * (1 + totalBasePct)) - flatExtra;
            if (pureEq > 0 && pureApi > 0) {
              const avatar = base.avatarMainStatPct ?? 0;
              const dms = ((pureApi / pureEq) ** 2 - 1) * (100 + avatar);
              apiMainStatInflationPct = Math.round(dms * 100) / 100;
            }
          }
        }
      }
    } catch {
      unexpBaseAtkPct = 0;
    }
    const petHint = unexpBaseAtkPct < 0.35 ? "끓어오르는 힘 미보유 추정"
      : unexpBaseAtkPct < 0.65 ? "희귀 이상 추정 (동료 포함)"
      : unexpBaseAtkPct < 0.95 ? "희귀·영웅 또는 동료 합산 추정"
      : "전설 가능 (동료 합산)";
    return { unexpBaseAtkPct, apiMainStatInflationPct, petHint };
  }
  function simulateNaesil(delta: NaesilDelta) {
    const inferred = infer();
    const cal = {
      couplingMode: "base_atk_pct" as const,
      inferredParameter: inferred.unexpBaseAtkPct / 100,
      observedCombatPower: p.power
    };
    const nextCtx = { ...(base.attackContext ?? {}) };
    nextCtx.basePct = (nextCtx.basePct ?? 0) + (delta.baseAtkPctDelta ?? 0);
    nextCtx.mainFlat = (nextCtx.mainFlat ?? 0) + (delta.mainFlatDelta ?? 0);
    const cs = { ...(base.combatStats ?? {}) };
    if (delta.combatStatDelta) cs.prowess = (cs.prowess ?? 0) + delta.combatStatDelta;
    const gemEffects = (base.arkGrid?.gemEffects ?? []).map(eff => ({ ...eff }));
    const addGemEffect = (targetName: string, deltaVal: number | undefined) => {
      if (!deltaVal) return;
      const existing = gemEffects.find(eff => eff.name.replace(/\s/g, "") === targetName.replace(/\s/g, ""));
      if (existing) existing.value += deltaVal;
      else gemEffects.push({ category: "ark_grid", name: targetName, value: deltaVal, isPercent: true });
    };
    addGemEffect("보스 피해", delta.arkGridBossPctDelta);
    addGemEffect("추가 피해", delta.arkGridAddPctDelta);
    addGemEffect("공격력", delta.arkGridAtkPctDelta);
    const next: CombatPowerInput = {
      ...base,
      avatarMainStatPct: Math.max(0, (base.avatarMainStatPct ?? 0) + (delta.mainStatPctDelta ?? 0)),
      attackContext: nextCtx,
      combatStats: cs,
      arkGrid: { ...(base.arkGrid ?? {}), gemEffects },
      ...(delta.orb !== undefined ? { orbSpec: delta.orb } : {})
    };
    const baseCal = calculateCombatPower(base, EQUIPPED_COEFFS, cal);
    const nextCal = calculateCombatPower(next, EQUIPPED_COEFFS, cal);
    const ratio = baseCal.unroundedTotal > 0 ? nextCal.unroundedTotal / baseCal.unroundedTotal : 1;
    const orbBefore = baseCal.breakdown.orbFlatCombatPower ?? 0;
    const orbAfter = nextCal.breakdown.orbFlatCombatPower ?? 0;
    const multBefore = baseCal.unroundedTotal - orbBefore;
    const multAfter = nextCal.unroundedTotal - orbAfter;
    const powerRaw = multBefore > 0 ? Math.max(0, p.power - orbBefore) * (multAfter / multBefore) + orbAfter : p.power;
    const power = roundHalfUp2(powerRaw);
    const gain = roundHalfUp2(power - p.power);
    return { power, gain, percent: p.power > 0 ? (powerRaw - p.power) * 100 / p.power : 0, ratio };
  }
  return {base,before,change,compare,roll,polish,infer,simulateNaesil};
}
const cache=new WeakMap<Profile, ReturnType<typeof prepare>>();
export function dealer(p:Profile) {
  let result=cache.get(p);
  if (!result) { result=prepare(p); cache.set(p,result); }
  return result;
}
