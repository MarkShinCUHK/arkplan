// Generated from lostark-score 83f05c442deef8067cb533ef1faf3f124b7908a7 by scripts/sync-score.mjs
import { BUILD_RULES as rules } from './buildRules';
import type { RoleCohort } from './types';

/** Level 70 only. Inputs are equipment aggregates, not displayed profile attacks.
 * Include extra item effects, polish and infusion in flat stats, but not grid cores.
 * Percentages are percentage points. Fixed damage is already in CP units. */
export interface Build {
  role: RoleCohort;
  main: number;
  weapon: number;
  weaponPct: number;
  amplification: number;
  avatarPct: number;
  flat: number;
  phasePct: number;
  stats: number;
  gems: readonly {level:number; basePct:number}[];
  books: readonly {name:string; level:number; enhance:number}[];
  cores: readonly {type:string; points:number; ancient:boolean; active:boolean}[];
  infusionBp: number;
  /** Maximize/proficiency for dealer; protection/stigma for support. */
  polish: readonly [number,number];
  fixed: number;
  supportLevels: readonly [number,number,number];
  attackPct: number;
  additionalPct: number;
  bossPct: number;
}

export interface HiddenState {
  main: number;
  baseBp: number;
  mainPct: number;
  statBonus: number;
}

const bp = (value:number) => 1 + value / 10000;
const cents = (value:number) => Math.floor(value * 100 + 1e-8);

export function infusionBp(relic:boolean, phase:number, grade:number, kind:0|1): number {
  const raw = rules.infusion[Number(relic)]?.[kind]?.[grade];
  if (raw == null || !Number.isInteger(phase) || phase < 1 || phase > 11)
    throw new RangeError('Unsupported infusion');
  return Math.floor(raw * (85 + 15 * phase) * (kind === 0 ? 135 : 100) / 10000);
}

export function gridParts(build:Build) {
  let additional=0, mult=1, weapon=0, weaponPct=0, flat=0, attackBp=0;
  for (const {type,points,ancient,active} of build.cores) {
    if (!Number.isInteger(points) || points<0 || points>20) throw new RangeError('Invalid core points');
    if (!active || points < 10) continue;
    if (build.role==='dealer' && rules.inactiveForDealer.has(type)) continue;
    const extra = Math.max(0, points-17);
    const rank = points < 17 ? 0 : ancient ? 3 : 2;
    if (type==='무기') {
      weapon+=1300*(1+rank);
      weaponPct+=points<14 ? 0 : .75*(1+rank)+.23*extra;
      if (build.role==='supporter') {
        const bonus=points<14 ? 10 : points<17 ? 21 :
          rules.weaponSupport[Number(ancient)][extra];
        mult*=bp(bonus);
      }
    } else if (type==='공격') {
      flat+=900*(1+rank);
      attackBp+=points<14 ? 0 : 55*(1+rank)+16*extra;
    } else if (type==='불굴의 강화' && build.role==='supporter' && ancient && points===17) {
      mult*=bp(rules.indomitableAncient17);
    } else if (type==='안정적인 공격' && build.role==='dealer') {
      // Shares the gem's additional damage bucket; never apply a second multiplier.
      additional+=points<14 ? 0 : points<17 ? .7 : (ancient?3.5:2.1)+.23*extra;
    } else {
      const order=['해','달','별'].includes(type);
      if (!order && build.role==='supporter' && rules.dealerCores.has(type)) continue;
      const stage=rules.stage[type];
      if (!Array.isArray(stage)) throw new RangeError('Unsupported chaos core');
      mult*=bp(points<14 ? stage[0] : points<17 ? stage[1] :
        stage[2]+100*Number(ancient)+rules.pointBonus[extra]);
    }
  }
  return {additional,mult,weapon,weaponPct,flat,attackBp};
}

function engraving(name:string, level:number, enhance:number, role:RoleCohort) {
  if (!rules.engravings.has(name) || !Number.isInteger(level) || level<0 || level>4 ||
      !Number.isInteger(enhance) || enhance<0 || enhance>7) throw new RangeError('Unsupported engraving');
  if (name==='선수필승' || (role==='supporter' && rules.inactiveForSupport.has(name))) return 1;
  if (name==='승부사') return level===4 && !enhance ? 1.03 : 1;
  const bonus=1500+75*(level+enhance);
  return bp(name==='마나의 흐름' && role==='dealer' ? bonus/2 : bonus);
}

export function evaluateBuild(build:Build, state:HiddenState) {
  if (build.gems.length>11 || build.books.length!==5 || build.cores.length>6)
    throw new RangeError('Invalid equipment count');
  const g=gridParts(build);
  const main=(build.main+state.main)*(1+(build.avatarPct+state.mainPct)/100);
  const weapon=Math.floor((build.weapon+g.weapon)*(1+(build.weaponPct+g.weaponPct)/100)+1e-7);
  let gemBp=0, gemPct=0;
  for (const gem of build.gems) {
    if (!Number.isFinite(rules.gem[gem.level])) throw new RangeError('Unsupported gem level');
    gemBp+=rules.gem[gem.level];
    gemPct+=gem.basePct;
  }
  const basic=(Math.sqrt(main*weapon/6)+build.flat)*(1+build.amplification/rules.amplificationDivisor)
    *bp(100*(1+build.phasePct+gemPct)+state.baseBp);
  let attack=basic;
  let factor=rules.scale70*bp(3*(build.stats+state.statBonus))*bp(gemBp)*bp(build.infusionBp)*g.mult;
  for (const book of build.books) factor*=engraving(book.name,book.level,book.enhance,build.role);
  for (const value of build.polish) factor*=bp(2*value);
  if (build.role==='supporter') {
    for (const [i,[num,den]] of rules.supportWeights.entries()) {
      factor*=bp(Math.round(build.supportLevels[i]*num/den));
    }
  } else if (build.role==='dealer') {
    attack=(basic+g.flat)*bp(g.attackBp+Math.round(build.attackPct*100));
    factor*=(1+build.bossPct/100)*(1+(build.additionalPct+g.additional)/100);
  } else throw new RangeError('Unknown role');
  const raw=attack*factor+build.fixed;
  if (!(main>0 && weapon>0 && raw>0 && Number.isFinite(raw))) throw new RangeError('Invalid build');
  return {basic,attack,factor,raw,power:cents(raw)/100};
}

/** Evaluate each candidate across both loadouts. Do not cross-pair the extremes. */
export function projectBuild(before:Build, after:Build, states:readonly HiddenState[]) {
  if (before.role!==after.role || !states.length) throw new RangeError('Incompatible comparison');
  const starts=new Set<number>(), ends=new Set<number>(), deltas=new Set<number>();
  for (const state of states) {
    const a=cents(evaluateBuild(before,state).raw);
    const b=cents(evaluateBuild(after,state).raw);
    starts.add(a); ends.add(b); deltas.add(b-a);
  }
  const unique=(values:Set<number>)=>values.size===1 ? [...values][0]/100 : null;
  return {before:unique(starts),after:unique(ends),delta:unique(deltas),
    minDelta:Math.min(...deltas)/100,maxDelta:Math.max(...deltas)/100};
}
