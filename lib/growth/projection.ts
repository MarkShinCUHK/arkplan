import type { CombatPowerInput, OptionEffect } from "../score";
import { dealer, type NaesilDelta } from "./dealer";
import { DEFAULT_COEFFICIENTS } from "../score";
import { amplification, effectValue, phase } from "./gear-values";
import { statsByItem } from "../score/gear";
import type { Roll } from "./infusion";
import type { Mix } from "./options";
import {
  borrowedState, cardStats, evaluateBuild, exactState, healthEvidence, infusionBp, missingStatBonus, petEffect, petInactive, petStatAbsent, PET_STATS,
  profileVitality, recordedMoment, resolveRoster, splitBase, staleStats, stateFromPower, youngCards, type Build, type HiddenState, type Mate, type ProfileEvidence
} from "../score/experimental";
import { BUILD_RULES } from "../score/buildRules";
import { isRelic, isWeapon, type Profile, type Upgrade } from "./types";

/** Basic attack that the orb adds. Only one kind of orb gives it. */
function orbFlat(orb: CombatPowerInput["orbSpec"]) {
  return orb?.name === "뇌운의 보주" ? 4250 + Math.floor(37 * (orb.paradisePower ?? 0) / 100000) : 0;
}

/** mixes: the average lines of items whose infusion is rolled again, by their place in the equipment. */
function normalized(p: Profile, input: CombatPowerInput & {mixes?:Record<number,Mix>}): Build {
  const orb = input.orbSpec;
  const esther = p.gear.find(g=>g.grade==="에스더");
  const ella = esther && (esther.ella ?? (esther.baseEffectPct ? 4 : undefined));
  if (esther && !ella) throw new RangeError("Missing Esther stage");
  const power = orb?.paradisePower ?? 0;
  const fixed = orb?.season === 3 || orb?.season === 4
    ? 10.8 + power * (orb.season === 3 ? .0000036 : .00000432)
    : 0;
  let flat = orbFlat(orb);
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
        case "무기공격력":
          if (line.isPercent) weaponPct += line.value;
          else weapon += line.value;
          break;
        case "기본공격력": flat += line.value; break;
        case "힘/민첩/지능": main += line.value; break;
        case "가호": case "극대화": polish[0] += line.value; break;
        case "성흔": case "숙련도": polish[1] += line.value; break;
      }
    }
    const item=p.gear[i];
    phasePct += (item.phase===slot.magicPhaseLevel ? item.phasePct : undefined) ?? slot.magicPhaseBonusPct ?? 0;
    const mix=input.mixes?.[i];
    for (const kind of [0,1] as const) mix?.[kind].forEach((n,grade)=>infusion+=n*infusionBp(isRelic(item.id),slot.magicPhaseLevel!,grade,kind));
    for (const [j,line] of (slot.magicInfusions ?? []).entries()) {
      if (line.name === "기본 공격력") flat += line.value;
      if (line.name === "힘/민첩/지능") main += line.value;
      if (!mix && (line.name === "스킬 위력" || line.name === "스킬 피해")) {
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
    level:input.characterLevel,esther:esther ? ella as 1|2|3|4 : false,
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

const refined=new Set(["무기","투구","상의","하의","장갑","견갑"]);
/** What the build loses when one piece of gear goes back up to two refines or three advanced refines. */
function earlierRefines(p:Profile, slots:NonNullable<CombatPowerInput["equipmentSlots"]>) {
  return p.gear.flatMap((g,i)=>{
    const {slotType}=slots[i];
    if (!refined.has(slotType)) return [];
    const amps=isWeapon(g.id) ? amplification.weapon : amplification.armor;
    return [
      ...[1,2].filter(n=>n<=g.refine).map(steps=>({main:0,weapon:0,amplification:amps[g.refine-steps]-g.amplification,steps})),
      ...[1,2,3].filter(n=>n<=g.polish).flatMap(steps=>{
        const was=statsByItem[[slotType,g.grade,g.level-5*steps].join(":")];
        return was ? [{main:was[0]-g.main,weapon:was[1]-g.attack,amplification:0,steps}] : [];
      })
    ];
  });
}

/** Whether the page lists everything the build is made of. */
function complete(p:Profile, input:CombatPowerInput) {
  const points=p.evidence?.points;
  return !!p.grid && !!input.arkGrid?.cores && !!input.combatStats && !!input.characterLevel && !p.gemsIncomplete &&
    points?.length===4 && points.every(n=>n>=0) && p.gear.length===16 &&
    !p.gear.some(g=>(g.phase>0 && !g.bare && g.effects?.length!==3) || (g.grade==="고대" && g.polish && !g.polished)) &&
    (!input.orbSpec || [3,4,5].includes(input.orbSpec.season??0));
}

const statOffsets=(p:Profile, {crit,specialization,swiftness,prowess}:NonNullable<CombatPowerInput["combatStats"]>)=>
  [crit,specialization,swiftness,prowess].map((x,i)=>Number(x)-100*p.evidence!.points[i]);

// Only pre-change evidence enters the solver. The official CP only settles the pet, the cards and the gems of the record, see petFromPower and record.
function evidence(p: Profile): Sibling | null {
  const info=p.evidence, input=dealer(p).base;
  const basic=input.profileBaseAttackPower, final=input.profileAttackPower;
  if (!info || !basic || !final || !info.rosterLevel || !info.baseHealth || !info.health || !complete(p,input)) return null;
  const offsets=statOffsets(p,input.combatStats!);
  if (staleStats(offsets)) return null;
  let base=info.baseHealth, vit=0;
  for (const g of p.gear) {
    vit+=g.vitality??0;
    for (const line of g.polished??[]) if (line.name==="최대생명력") base+=line.value;
  }
  const {healthRate,extraHealth}=healthEvidence(info.health,info.healthPct,base);
  const {potions}=info, missingStats=missingStatBonus(offsets,healthRate,potions);
  return {
    build:normalized(p,input),power:p.power,orbFlat:orbFlat(input.orbSpec),
    refines:earlierRefines(p,input.equipmentSlots!),basic,final,rosterLevel:info.rosterLevel,offsets,potions,missingStats,
    healthRate,extraHealth,petInactive:petInactive(offsets,healthRate,extraHealth),
    petStatAbsent:petStatAbsent(offsets),
    ...profileVitality(info.baseHealth,vit,missingStats,p.gear.some(g=>!!g.baseEffectPct))
  };
}

export type PetChoice = "on" | "off";
type Projection = { build:Build; state:HiddenState; before:ReturnType<typeof evaluateBuild> };
type Reading = { ambiguous:false; auto:Projection; stale?:Omit<Stale,"power"> } | { ambiguous:true; on:Projection; off:Projection };

// A pet is worth over 2% of power, so a reading this close to the official figure settles it.
const petMatch=.003;
/** Further from the official power than this, a calculation needs a reason before it is shown. */
const trusted=.04;
/** Whether two figures of two decimals are the same one. */
const same=(a:number,b:number)=>Math.abs(a-b)<.005;

/** The pet reading that reproduces the official power, for a profile that displays no pet stat. */
function petFromPower(p:Profile, input:ProfileEvidence, estimate:HiddenState): HiddenState | null {
  const missing=input.missingStats;
  if (!input.petInactive && !input.petStatAbsent && missing!==160 && missing!==335) return null;
  const cards=missing>=175 ? youngCards(input) ?? 175 : 0;
  // Siblings may have named an exact card worth. That reading competes too.
  const [best]=[estimate.statBonus,cards,cards+160].map(statBonus=>{
    const state={...estimate,statBonus};
    return {state,error:Math.abs(evaluateBuild(input.build,state).power-p.power)/p.power};
  }).sort((a,b)=>a.error-b.error);
  if (best.error<=petMatch) return best.state;
  // Some rosters have a lesser pet. So many values need an exact match.
  return PET_STATS.map(pet=>({...estimate,statBonus:cards+pet}))
    .find(state=>exactState(input.build,state,p.power)) ?? null;
}

/** What a character shows, with its official power, orb and earlier refines, which only name the moment of a record. */
type Sibling = ProfileEvidence & {power:number; orbFlat:number; refines:ReturnType<typeof earlierRefines>};

/**
 * The moment of the roster that gives the official power to the cent. The siblings come first: gems, orbs and
 * bonuses that their own records name are what this character can have been recorded with.
 */
function record(p:Profile, inputs:Sibling[], results:ReturnType<typeof resolveRoster>) {
  const all=inputs.map((e,i):Mate=>({build:e.build,offsets:e.offsets,result:results[i],profile:e,power:e.power,
    orbFlat:e.orbFlat,refines:e.refines}));
  const [own,...mates]=all;
  for (const mate of mates) mate.alone=resolveRoster([mate.profile!])[0];
  for (const mate of mates) {
    const state=mate.result!.estimate ?? mate.result!.guess;
    try {
      if (state && exactState(mate.build,state,mate.power!)) continue;
    } catch (err) {
      // A sibling with something unknown on still shares its bonuses, but its own record says nothing.
      if (err instanceof RangeError) continue;
      throw err;
    }
    mate.moment=recordedMoment(mate,all.filter(m=>m!==mate),mate.power!) ?? undefined;
  }
  return recordedMoment(own,mates,p.power);
}
type Moment = NonNullable<ReturnType<typeof record>>;

/** Cards and potions stay, and a page can list them late, so what the official power says about them holds today. */
const aboutCards=({changed:[only,...rest]}:Moment)=>!rest.length && (only==="cards" || only==="stats");

const worn:Partial<Record<Moment["changed"][number],string>>={gems:"보석",grid:"아크 그리드",books:"각인",avatar:"아바타",orb:"보주",gear:"재련"};
/**
 * Equipment is listed live, but the official power keeps what it was recorded with. When another set
 * gives that figure to the cent, it says nothing about today, and today's set has to be calculated.
 */
function otherGear({changed}:Moment, held:boolean) {
  const names=changed.flatMap(c=>worn[c] ?? []);
  return names.length ? names : held ? ["보석"] : null;
}
/** Companions and pets only grow, so a record with less of them than the roster shows is an earlier one. */
function fewerCompanions({changed,state}:Moment, today:HiddenState) {
  if (!changed.every(c=>c==="roster" || c==="pet")) return null;
  if (state.baseBp>today.baseBp || state.mainPct>today.mainPct || state.statBonus>today.statBonus) return null;
  return [changed.includes("roster") ? "동료 · 펫" : "펫"];
}
type Stale = NonNullable<Profile["recorded"]>;

/**
 * Siblings can have been recorded on another day, with other companions or pet books. When their shared
 * state misses the official power and this character's own display gives it to the cent, that one stands.
 */
function ownDay(p:Profile, input:ProfileEvidence & {collectibles?:Record<string,number>}, exact:(state:HiddenState|null)=>boolean) {
  const [{estimate}]=resolveRoster([input]);
  return estimate && ([estimate,petFromPower(p,input,estimate)].find(exact) ?? null);
}

/**
 * Several changes at once leave no figure to recognise an old record by. When two siblings settle the bonuses to the
 * last digit and today's gear is worth clearly more than the official power, the character has grown since. Less than
 * that is no growth: gems or a grid can be with a sibling for the moment.
 */
function outgrown(p:Profile, inputs:Sibling[], results:ReturnType<typeof resolveRoster>, today:HiddenState) {
  if (evaluateBuild(inputs[0].build,today).power<=p.power*(1+trusted)) return false;
  return inputs.filter((e,i)=>{
    const state=results[i].estimate;
    if (!i || !state || state.baseBp!==today.baseBp || state.mainPct!==today.mainPct) return false;
    try { return !!exactState(e.build,state,e.power); } catch (err) {
      if (err instanceof RangeError) return false;
      throw err;
    }
  }).length>1;
}

type RosterFacts = {
  /** The roster has no further sibling, so a pet that nobody shows is really absent. */
  whole?: boolean;
  /** Collection counts by official name. Their rewards place the hidden main stat. */
  collectibles?: Record<string,number>;
};

// Keep the character's permanent bonuses identical in both interpretations.
// For example a missing card collection gives 175/335, not 0/160.
function readProfile(p: Profile, others:Sibling[]=[], {whole,collectibles}:RosterFacts={}): Reading | null {
  try {
    const input=evidence(p);
    if (!input) return null;
    const inputs=[input,...others].map(e=>({...e,collectibles})), results=resolveRoster(inputs,whole);
    const [result]=results, {estimate}=result;
    // AP leaves the main stat of the roster open by a few points. The official power settles which one it is.
    const project=(read:HiddenState, build=input.build)=>{
      const state=exactState(build,read,p.power) ?? read;
      return {build,state,before:evaluateBuild(build,state)};
    };
    const exact=(state:HiddenState|null)=>!!state && !!exactState(input.build,state,p.power);
    const settled=estimate && petFromPower(p,input,estimate);
    // Nobody else shows the companions and pet books of this roster. The official power tells them apart.
    const alone=others.length || exact(settled ?? estimate) ? null : stateFromPower(input.build,inputs[0],p.power);
    if (alone) return {ambiguous:false,auto:project(alone)};
    if (!estimate) {
      // The displays leave more than one answer. A moment of the siblings that gives the official power picks one.
      const then=others.length ? record(p,inputs,results) : null;
      if (!then || then.fitted) return null;
      const auto=project(then.state), changed=otherGear(then,!!result.gemsHeld);
      if (same(auto.before.power,p.power)) return {ambiguous:false,auto};
      return changed && {ambiguous:false,stale:{changed},auto};
    }
    const near=(state:HiddenState)=>Math.abs(evaluateBuild(input.build,state).power-p.power)<=p.power*petMatch;
    const own=others.length && !exact(settled ?? estimate) ? ownDay(p,{...input,collectibles},exact) : null;
    if (own) return {ambiguous:false,auto:project(own)};
    if ((others.length || whole) && !exact(settled ?? estimate)) {
      const then=record(p,inputs,results);
      if (then && aboutCards(then)) return {ambiguous:false,auto:project(then.state,{...input.build,stats:then.build.stats})};
      const changed=then && others.length && (then.shared || !near(settled ?? estimate)) ?
        otherGear(then,!!result.gemsHeld) ?? fewerCompanions(then,estimate) : null;
      // When the whole roster shows AP of before, only the record names the bonuses it has today.
      const {baseBp,mainPct}=then?.shared ? then.state : estimate;
      const statBonus=then && otherGear(then,!!result.gemsHeld) ? then.state.statBonus : estimate.statBonus;
      if (then && changed) return {ambiguous:false,stale:{changed,...then.fitted && {fitted:true}},auto:project({...estimate,baseBp,mainPct,statBonus})};
      const today=settled ?? (result.petAmbiguous ? null : estimate);
      if (today && outgrown(p,inputs,results,today)) return {ambiguous:false,stale:{changed:["장비"],fitted:true},auto:project(today)};
    }
    if (settled) return {ambiguous:false,auto:project(settled)};
    if (!result.petAmbiguous) return {ambiguous:false,auto:project(estimate)};
    const options=result.states.filter(s=>s.main===estimate.main && s.baseBp===estimate.baseBp &&
      s.mainPct===estimate.mainPct).sort((a,b)=>a.statBonus-b.statBonus);
    const off=options[0], on=options.at(-1);
    if (!off || !on || off.statBonus===on.statBonus) return null;
    return {ambiguous:true,on:project(on),off:project(off)};
  } catch (err) {
    if (err instanceof RangeError) return null;
    throw err;
  }
}

/**
 * A page without attack power says nothing about the bonuses that the roster shares. What most siblings agree on
 * stands in for it, as long as the official power bears it out.
 */
function borrowed(p:Profile, others:Sibling[], {collectibles}:RosterFacts): Reading | null {
  try {
    const input=dealer(p).base;
    if (!others.length || input.profileBaseAttackPower || !complete(p,input)) return null;
    const results=resolveRoster(others.map(e=>({...e,collectibles})));
    const found=borrowedState({build:normalized(p,input),offsets:statOffsets(p,input.combatStats!)},
      others.map((e,i)=>({build:e.build,offsets:e.offsets,result:results[i]})));
    if (!found) return null;
    const state=exactState(found.build,found.state,p.power) ?? found.state, before=evaluateBuild(found.build,state);
    return Math.abs(before.power-p.power)<=p.power*petMatch ? {ambiguous:false,auto:{...found,state,before}} : null;
  } catch (err) {
    if (err instanceof RangeError) return null;
    throw err;
  }
}

type Stats=NonNullable<CombatPowerInput["combatStats"]>;
/**
 * A page can show the combat stats of another passive setup than the points it lists. What the stats show beyond
 * the points is the same for the whole roster, so a sibling completes them. Null when the page agrees with itself.
 */
function freshStats(p:Profile, offsets:readonly number[], potions?:readonly (number|null)[]): Profile | null {
  const info=p.evidence, shown=p.combat?.combatStats;
  if (!info || !shown || info.points.length!==4) return null;
  if (!staleStats(statOffsets(p,shown))) return null;
  const [c,s,h,m]=info.points.map((n,i)=>100*n+offsets[i]);
  const combatStats:Stats={...shown,crit:c,specialization:s,swiftness:h,prowess:m};
  return {...p,evidence:{...info,potions:potions && [...potions]},combat:{...p.combat,combatStats}};
}

/** Whether this profile holds enough evidence for its siblings to sharpen the hidden bonuses. */
export function usesRoster(p:Profile) {
  if (p.gemsIncomplete) return false;
  try {
    // Which figures complete the stats does not matter for whether the rest can be read.
    const input=dealer(p).base;
    return !!evidence(freshStats(p,[0,0,0,0]) ?? p) || (!input.profileBaseAttackPower && complete(p,input));
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

const sameState=(a:HiddenState,b:HiddenState)=>a.main===b.main && a.baseBp===b.baseBp &&
  a.mainPct===b.mainPct && a.statBonus===b.statBonus && a.cards===b.cards;

/** Solve with the siblings and what the roster shares. Returns the same profile when they change nothing. */
export function withRosterEvidence(p:Profile, siblings:Profile[], roster:RosterFacts={}) {
  const names=new Set([p.name]);
  const inputs:Sibling[]=[];
  for (const other of siblings) {
    // Each page keeps the roster level of its own last login, so siblings can show different ones.
    if (names.has(other.name) || other.server!==p.server) continue;
    names.add(other.name);
    try {
      const row=evidence(other);
      if (row) inputs.push(row);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  if (!inputs.length && !roster.whole && !roster.collectibles) return p;
  const mate=inputs.find(e=>e.missingStats===0) ?? inputs[0], fresh=mate && freshStats(p,mate.offsets!,mate.potions);
  if (fresh) {
    const read=readProfile(fresh,inputs,roster) ?? borrowed(fresh,inputs,roster);
    // The rest of such a page can be of another day as well. Only the official power tells.
    if (!read || read.ambiguous || read.stale || Math.abs(read.auto.before.power-p.power)>p.power*petMatch) return p;
    readings.set(fresh,read);
    return fresh;
  }
  const result=readProfile(p,inputs,roster) ?? borrowed(p,inputs,roster);
  if (!result) return p;
  const own=reading(p);
  if (own && !own.ambiguous && !result.ambiguous && !result.stale && sameState(own.auto.state,result.auto.state)) return p;
  const updated={...p};
  if (!result.ambiguous && result.stale) Object.assign(updated,{power:result.auto.before.power,recorded:{power:p.power,...result.stale}});
  readings.set(updated,result);
  return updated;
}

// Plans change often but a loaded profile is immutable. Solve it once.
const readings=new WeakMap<Profile,Reading|null>();
function reading(p: Profile) {
  if (p.gemsIncomplete || p.gems.some(g=>g.level<1 || g.level>12)) return null;
  if (!readings.has(p)) readings.set(p,readProfile(p));
  return readings.get(p);
}

/** Whether today's build gives the official power, so more siblings have nothing to add. */
export function matchesOfficial(p: Profile) {
  const model=scoreModel(p);
  return !!model && !p.recorded && !needsPetChoice(p) && same(model.before.power,p.power);
}

/** Permanent roster bonuses that the solver read from attack power, or null without a solution. cards is the representative effect in %. */
export function hiddenBonuses(p: Profile) {
  const model=scoreModel(p);
  if (!model) return null;
  const {main,baseBp,mainPct,cards=BUILD_RULES.fullCards}=model.state;
  // Only official power shows the card effect, and only when everything else fits to the cent.
  const settled=same(model.before.power,p.power);
  return {main,base:baseBp+100,mainPct,split:splitBase(model.state),cards:settled ? cards : null};
}

/** What the four combat stats show beyond passive points: potions, card collection and the pet. */
export function statSources(p: Profile) {
  const stats=p.combat?.combatStats, info=p.evidence;
  if (!stats || info?.points.length!==4 || info.points.some(n=>n<0)) return null;
  const offsets=[stats.crit,stats.specialization,stats.swiftness,stats.prowess].map((n,i)=>Number(n)-100*info.points[i]);
  if (staleStats(offsets) || !offsets.every(Number.isFinite)) return null;
  return {potions:info.potions?.slice(0,3) ?? [],cards:cardStats(offsets,info.potions),pet:petEffect(offsets)};
}

export function needsPetChoice(p: Profile) {
  return reading(p)?.ambiguous===true;
}

// Keep the answer on this loaded snapshot, never on the account or next search.
export function withPetChoice(p:Profile, choice:PetChoice):Profile {
  const result=reading(p);
  if (!result?.ambiguous) return p;
  const selected={...p};
  readings.set(selected,{ambiguous:false,auto:result[choice]});
  return selected;
}

export function scoreModel(p: Profile) {
  const result=reading(p);
  if (!result || result.ambiguous) return null;
  const model=result.auto;
  if (!(p.power>model.build.fixed) || Math.abs(model.before.power-p.power)>p.power*trusted) return null;
  return model;
}

// Floor each in-game display before subtracting. A stochastic gem swap is a
// conditional mean, and only affects the non-fixed component.
function compare(p:Profile, model:Projection, next:Build, level=p.level, gridRatio=1) {
  const {before,state}=model;
  const after=evaluateBuild(next,state);
  const nextCents=gridRatio===1 ? Math.round(after.power*100) :
    Math.round(after.power*100)+Math.round((after.raw-next.fixed)*(gridRatio-1)*100);
  const gain=(nextCents-Math.round(before.power*100))/100;
  return {gain,power:Math.round((p.power+gain)*100)/100,percent:gain*100/p.power,level};
}

export function projectPlan(p:Profile, rows:Upgrade[]) {
  const model=scoreModel(p);
  if (!model) return null;
  if (!rows.length) return {gain:0,power:p.power,percent:0,level:p.level};
  const next=dealer(p).change(rows);
  try {
    return compare(p,model,normalized(p,next),next.itemAvgLevel,next.gridRatio);
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

export function previewScore(p:Profile, rows:Upgrade[]) {
  const result=projectPlan(p,rows);
  return result && {baseline:scoreModel(p)!.before.power,gain:result.gain,power:result.power};
}

export function projectRoll(p:Profile, id:number) {
  const model=scoreModel(p);
  const gear=p.gear.find(g=>g.id===id);
  if (!model || !gear) return null;
  const relic=isRelic(id), phases=relic ? phase.relic : phase.normal;
  const {build}=model;
  const values=gear.effectValues;
  return (next:Roll)=>{
    const b={...build,phasePct:build.phasePct-(gear.phasePct??phases[gear.phase])+phases[next.phase]};
    function apply(roll:Roll,sign:number) {
      roll.effects.forEach((e,i)=>{
        if (e.kind===0 || e.kind===1) b.infusionBp+=sign*infusionBp(relic,roll.phase,e.grade,e.kind);
        if (e.kind===2 || e.kind===3) {
          const value=(sign<0 ? values?.[i] : undefined) ?? effectValue(e,roll.phase,relic,"dealer");
          if (e.kind===2) b.flat+=sign*value;
          else b.main+=sign*value;
        }
      });
    }
    apply({phase:gear.phase,effects:gear.effects??[]},-1);
    apply(next,1);
    return compare(p,model,b).gain;
  };
}

export function projectPolish(p:Profile, old?:OptionEffect) {
  const model=scoreModel(p);
  if (!model) return null;
  return (option:OptionEffect)=>{
    const b={...model.build,polish:[...model.build.polish] as [number,number]};
    function apply(line:OptionEffect, sign:number) {
      const n=sign*line.value;
      switch(line.name) {
        case "무기공격력": if (line.isPercent) b.weaponPct+=n; else b.weapon+=n; break;
        case "기본공격력": b.flat+=n; break;
        case "힘/민첩/지능": b.main+=n; break;
        case "가호": case "극대화": b.polish[0]+=n; break;
        case "성흔": case "숙련도": b.polish[1]+=n; break;
        case "무력화피해": case "최대마나": case "최대생명력": break;
        default: return false;
      }
      return true;
    }
    if ((old && !apply(old,-1)) || !apply(option,1)) return null;
    return compare(p,model,b).gain;
  };
}

export function projectGrid(p:Profile, index:number, points:number, levels:Record<string,number>,
  attackPct:number, additionalPct:number, bossPct:number) {
  const model=scoreModel(p);
  if (!model) return null;
  const cores=model.build.cores.map((core,i)=>i===index ? {...core,points} : core);
  const supportLevels:[number,number,number]=[levels["아군 공격 강화"]??0,levels["아군 피해 강화"]??0,levels["낙인력"]??0];
  try {
    return compare(p,model,{...model.build,cores,supportLevels,attackPct,additionalPct,bossPct}).gain;
  } catch (err) {
    if (err instanceof RangeError) return null;
    throw err;
  }
}

/** Aggregates the engine needs from a rearranged grid. */
export type GridBuild = Pick<Build,"cores"|"supportLevels"|"attackPct"|"additionalPct"|"bossPct">;

// Typical permanent bonuses. The ranking of grids barely depends on them: only
// the flat values of the chaos star core are weighed against basic attack.
const typical:HiddenState={main:2400,baseBp:56,mainPct:1,statBonus:0};

/** The solved model, or typical bonuses when this profile lacks the evidence to solve them. */
export function gridModel(p:Profile) {
  const model=scoreModel(p);
  if (model) return {...model,approx:false};
  try {
    const build=normalized(p,dealer(p).base);
    return {build,state:typical,before:evaluateBuild(build,typical),approx:true};
  } catch (err) {
    if (err instanceof RangeError) return null;
    throw err;
  }
}

/** The same character wearing another grid, with the solved hidden bonuses kept. */
export function withGrid(p:Profile, changed:Pick<Profile,"grid"|"combat">, grid:GridBuild) {
  const model=gridModel(p);
  if (!model) return null;
  const build={...model.build,...grid};
  try {
    const before=evaluateBuild(build,model.state);
    const ratio=(before.raw-build.fixed)/(model.before.raw-model.build.fixed);
    if (model.approx) {
      const gain=Math.round((p.power-build.fixed)*(ratio-1)*100)/100;
      return {profile:{...p,...changed,power:Math.round((p.power+gain)*100)/100} as Profile,gain,ratio,approx:true};
    }
    const gain=(Math.round(before.power*100)-Math.round(model.before.power*100))/100;
    const profile:Profile={...p,...changed,power:Math.round((p.power+gain)*100)/100};
    readings.set(profile,{ambiguous:false,auto:{build,state:model.state,before}});
    return {profile,gain,ratio,approx:false};
  } catch (err) {
    if (err instanceof RangeError) return null;
    throw err;
  }
}

export function projectNaesil(p:Profile, delta:NaesilDelta) {
  const m=scoreModel(p);
  if (!m) return p.role==="dealer" ? dealer(p).simulateNaesil(delta) : null;
  const b={...m.build};
  b.main+=delta.mainFlatDelta??0;
  b.stats+=delta.combatStatDelta??0;
  b.attackPct+=delta.arkGridAtkPctDelta??0;
  b.additionalPct+=delta.arkGridAddPctDelta??0;
  b.bossPct+=delta.arkGridBossPctDelta??0;
  if (delta.orb!==undefined) {
    const old=p.combat?.orbSpec, target=delta.orb;
    const thunder=(orb:CombatPowerInput["orbSpec"])=>orb?.name==="뇌운의 보주"
      ? 4250+Math.floor(37*(orb.paradisePower??0)/100000) : 0;
    b.flat+=thunder(target)-thunder(old);
    const divisor=target && DEFAULT_COEFFICIENTS.orb?.fixedDamageDivisorByName[target.name];
    b.fixed=target && old?.name===target.name && old.fixedDamage===target.fixedDamage ? m.build.fixed :
      target && divisor ? (target.fixedDamage??0)/divisor : 0;
  }
  const state={...m.state,baseBp:m.state.baseBp+100*(delta.baseAtkPctDelta??0),
    mainPct:m.state.mainPct+(delta.mainStatPctDelta??0)};
  try {
    return compare(p,{...m,state},b);
  } catch (err) {
    if (err instanceof RangeError) return null;
    throw err;
  }
}
