// Generated from lostark-score d705ecec7363c21f1e53a037de86489291a669ba by scripts/sync-score.mjs
import { BUILD_RULES as rules } from './buildRules';
import type { RoleCohort } from './types';

/** Inputs are equipment aggregates, not displayed profile attacks.
 * Include extra item effects, polish and infusion in flat stats, but not grid cores.
 * Percentages are percentage points. Fixed damage is already in CP units. */
export interface Build {
  role: RoleCohort;
  /** Combat level, 70 when absent. Below 60 is unsupported. */
  level?: number;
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
  /** Ella stage of an equipped Esther weapon. The +10% slot base effect of stage 4 belongs in weapon already.
   * true means stage 4 and 'lower' stage 3, as rows written before the stages were known have them. */
  esther?: boolean | 'lower' | 1 | 2 | 3 | 4;
  supportLevels: readonly [number,number,number];
  attackPct: number;
  additionalPct: number;
  bossPct: number;
}

export interface HiddenState {
  /** Roster main stat as a level 70 member has it. */
  main: number;
  baseBp: number;
  mainPct: number;
  statBonus: number;
  /** Representative effect of the card collection, in percent. The full 15 when absent. */
  cards?: number;
}

/** Main stat from equipment, less what a member below level 70 still lacks. */
export function ownMain(build:Build): number {
  return build.main-rules.mainPerLevel*(70-(build.level ?? 70));
}

function levelScale(level=70): number {
  if (!Number.isInteger(level) || level>70) throw new RangeError('Unsupported combat level');
  const band=rules.levelBand[level<60 ? level : Math.floor(level/5)*5];
  if (band==null) throw new RangeError('Unsupported combat level');
  return rules.scale70*band;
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
    if (build.role==='supporter' && rules.inactiveForSupporter.has(type)) continue;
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
    } else if (type==='안정적인 공격' && build.role==='dealer') {
      // Shares the gem's additional damage bucket; never apply a second multiplier.
      additional+=points<14 ? 0 : points<17 ? .7 : (ancient?3.5:2.1)+.23*extra;
    } else {
      const order=['해','달','별'].includes(type);
      if (!order && build.role==='supporter' && rules.dealerCores.has(type)) continue;
      const stage=rules.stage[type];
      if (!Array.isArray(stage)) throw new RangeError('Unsupported chaos core');
      const bonus=points<14 ? stage[0] : points<17 ? stage[1] : stage[2]+100*Number(ancient)+rules.pointBonus[extra];
      if (Number.isNaN(bonus)) throw new RangeError('Unsupported core points');
      mult*=bp(bonus);
    }
  }
  return {additional,mult,weapon,weaponPct,flat,attackBp};
}

function engraving(name:string, level:number, enhance:number, role:RoleCohort) {
  if (!Number.isInteger(level) || level<0 || level>4 ||
      !Number.isInteger(enhance) || enhance<0 || enhance>7) throw new RangeError('Unsupported engraving');
  const known=role==='dealer' ? rules.engravings.dealer : rules.engravings.supporter;
  if (known.none.has(name)) return 1;
  const bonus=1500+75*(level+enhance);
  if (known.full.has(name)) return bp(bonus);
  // Level and enhancement round on their own: 788 at 1+0, 863 at 3+0, 976 at 3+3.
  if (role==='dealer' && rules.halfForDealer.has(name)) return bp(750+Math.round(37.5*level)+Math.round(37.5*enhance));
  if (rules.sixth[role].has(name)) return bp(250+Math.round(12.5*level)+Math.round(12.5*enhance));
  throw new RangeError('Unsupported engraving');
}

export function evaluateBuild(build:Build, state:HiddenState) {
  if (build.gems.length>11 || build.books.length>5 || build.cores.length>6)
    throw new RangeError('Invalid equipment count');
  const g=gridParts(build);
  // The game drops the fraction of the finished main stat, as it does for weapon power.
  const main=Math.floor((ownMain(build)+state.main)*(100+build.avatarPct+state.mainPct)/100+1e-7);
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
  let factor=levelScale(build.level)*bp(3*(build.stats+state.statBonus))*bp(gemBp)*bp(build.infusionBp)*g.mult;
  for (const book of build.books) factor*=engraving(book.name,book.level,book.enhance,build.role);
  if (build.esther) {
    const stage=build.esther===true ? 4 : build.esther==='lower' ? 3 : build.esther;
    const bonus=rules.esther[stage];
    if (bonus==null) throw new RangeError('Unsupported Esther stage');
    factor*=bonus;
  }
  if (state.cards!=null) factor*=(1+state.cards/100)/(1+rules.fullCards/100);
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
