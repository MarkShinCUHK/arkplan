import type { CombatPowerInput } from "../score";
import { dealer } from "./dealer";
import { evaluateBuild, resolveRoster, profileVitality, missingStatBonus, infusionBp, type Build } from "../score/experimental";
import { isRelic, type Profile, type Upgrade } from "./types";

function normalized(p: Profile, input: CombatPowerInput): Build {
  const orb = input.orbSpec;
  const power = orb?.paradisePower ?? 0;
  const fixed = orb?.season === 3 || orb?.season === 4
    ? 10.8 + power * (orb.season === 3 ? .0000036 : .00000432)
    : 0;
  let flat = orb?.name === "뇌운의 보주" ? 4250 + Math.floor(37 * power / 100000) : 0;
  let main = input.mainStat, weapon = input.weaponPower;
  let weaponPct = 0, infusion = 0, phasePct = 0;
  const polish: [number,number] = [0,0];
  for (const [i,slot] of input.equipmentSlots!.entries()) {
    for (const line of slot.polishingEffects ?? []) {
      switch (line.name) {
        case "장비 기본 효과":
          main += Math.floor((slot.mainStat ?? 0) * line.value / 100);
          weapon += Math.floor((slot.weaponPower ?? 0) * line.value / 100);
          break;
        case "무기공격력": weaponPct += line.value; break;
        case "기본공격력": flat += line.value; break;
        case "힘/민첩/지능": main += line.value; break;
        case "가호": case "극대화": polish[0] += line.value; break;
        case "성흔": case "숙련도": polish[1] += line.value; break;
      }
    }
    const item=p.gear[i];
    phasePct += (item.phase===slot.magicPhaseLevel ? item.phasePct : undefined) ?? slot.magicPhaseBonusPct ?? 0;
    for (const [j,line] of (slot.magicInfusions ?? []).entries()) {
      if (line.name === "기본 공격력") flat += line.value;
      if (line.name === "힘/민첩/지능") main += line.value;
      if (line.name === "스킬 위력" || line.name === "스킬 피해") {
        const grade = item.effects?.[j]?.grade;
        if (grade===undefined) throw new RangeError("Missing infusion grade");
        infusion += infusionBp(isRelic(item.id),slot.magicPhaseLevel!,grade,line.name === "스킬 위력" ? 0 : 1);
      }
    }
  }
  const levels = p.grid!.levels;
  const pct = (name:string) => input.arkGrid?.gemEffects?.find(e=>e.name===name)?.value ?? 0;
  return {
    role:p.role==="support" ? "supporter" : "dealer",
    main,weapon,weaponPct,flat,fixed,polish,phasePct,infusionBp:infusion,
    amplification:input.attackAmplification!,avatarPct:input.avatarMainStatPct!,
    stats:Object.values(input.combatStats!).reduce((a,b)=>a+b,0),
    gems:input.gems!.map(g=>({level:g.level,basePct:g.baseAttackBonusPct!})),
    books:input.engravings!.map(e=>({name:e.name,level:e.level,enhance:e.enhanceLevel!})),
    cores:input.arkGrid!.cores!.map(c=>({
      type:c.name.match(/^질서의 (해|달|별) 코어/)?.[1] ?? c.name.split(":").at(-1)!.trim(),
      ancient:c.grade==="고대",points:c.point,active:c.isActive!==false
    })),
    supportLevels: [levels["아군 공격 강화"]??0,levels["아군 피해 강화"]??0,levels["낙인력"]??0],
    attackPct:pct("공격력"),additionalPct:pct("추가 피해"),bossPct:pct("보스 피해")
  };
}

// Only pre-change evidence is available. Never pick or fit a hidden state by CP.
function prepareProjection(p:Profile, input:CombatPowerInput) {
  const info=p.evidence, basic=input.profileBaseAttackPower, final=input.profileAttackPower;
  if (!info || !basic || !final || !p.grid || !input.arkGrid?.cores || !input.combatStats ||
      input.characterLevel!==70 || p.gemsIncomplete || !info.rosterLevel || !info.baseHealth || !info.health ||
      info.points.length!==4 || info.points.some(n=>n<0) || p.gear.length!==16 ||
      p.gear.some(g=>g.grade==="에스더" || (g.phase>0 && g.effects?.length!==3) ||
        (g.grade==="고대" && g.polish && !g.polished)) ||
      (input.orbSpec && ![3,4,5].includes(input.orbSpec.season??0))) return null;
  const {crit,specialization,swiftness,prowess}=input.combatStats;
  const offsets=[crit,specialization,swiftness,prowess].map((x,i)=>Number(x)-100*info.points[i]);
  const hp=info.health/(1+info.healthPct/100);
  let base=info.baseHealth, vit=0;
  for (const g of p.gear) {
    vit+=g.vitality??0;
    for (const line of g.polished??[]) if (line.name==="최대생명력") base+=line.value;
  }
  const extraHealth=[1.07,1.13].some(rate=>Math.abs(hp/rate-base-12000)<100);
  const healthRate=Math.round((hp/(base+(extraHealth?12000:0))-1)*1000)/10;
  try {
    const missingStats=missingStatBonus(offsets,healthRate);
    const vitality=profileVitality(info.baseHealth,vit,missingStats,p.gear.some(g=>!!g.baseEffectPct));
    const build=normalized(p,input);
    const [{estimate}]=resolveRoster([{build,basic,final,rosterLevel:info.rosterLevel,missingStats,
      healthRate,extraHealth,...vitality}]);
    if (!estimate) return null;
    const before=evaluateBuild(build,estimate);
    // Do not show a comparison for large discrepancies, e.g. stale roster gems.
    const gap=Math.abs(before.power-p.power);
    if (!(p.power>build.fixed) || gap>p.power*.04) return null;
    return {before,estimate};
  } catch (err) {
    if (err instanceof RangeError) return null;
    throw err;
  }
}

// Read-only comparison. It never feeds plan selection, cost or target checks.
export function previewScore(p:Profile, rows:Upgrade[]) {
  if (rows.some(row=>row.gridSwap) || p.gems.some(g=>g.level<7 || g.level>12)) return null;
  const engine=dealer(p);
  const projection=prepareProjection(p,engine.base);
  if (!projection) return null;
  const {before,estimate}=projection;
  try {
    const after=evaluateBuild(normalized(p,engine.change(rows)),estimate);
    const gain=(Math.round(after.power*100)-Math.round(before.power*100))/100;
    return {baseline:before.power, gain, power:Math.round((p.power+gain)*100)/100};
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}
