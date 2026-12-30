// Generated from lostark-score 6bf048287b6cdfba0ea4ab1b77ce7cf47e2100f9 by scripts/sync-score.mjs
import { gridParts, ownMain, type Build, type HiddenState } from './build';
import { BUILD_RULES } from './buildRules';

/** 175 is card collection, 160 the pet, 335 both. */
export type MissingStats = 0 | 160 | 175 | 335;

export interface ProfileEvidence {
  build: Build;
  /** Only applied when inverting profile AP. Never part of permanent CP. */
  vitalityBuff?: 0 | 6000;
  basic: number;
  final: number;
  rosterLevel: number;
  vitalityOffset: number | null;
  healthRate: number;
  extraHealth: boolean;
  missingStats: MissingStats;
  /** The offsets missingStats was read from, to compare card collections between siblings. */
  offsets?: readonly number[];
  /** Potion amounts that the stat tooltips state, in the order of offsets. */
  potions?: readonly (number|null)[];
  /** Collection counts by their official Korean name. The roster shares them. */
  collectibles?: Readonly<Record<string,number>>;
  /** From petInactive. The pet book bonuses can be missing from AP as well. */
  petInactive?: boolean;
  /** From petStatAbsent: weaker than petInactive, whatever the displayed health is. */
  petStatAbsent?: boolean;
}

/**
 * Find stat lines that the profile dropped. Offsets are combat stats less passive
 * points, in crit/spec/haste/prowess order. Without card collection the offsets are
 * exactly the potion caps (28, 32 or 36), so 175 is a sync gap and not a young roster.
 * 160 means the pet line is absent. It does not say whether CP lost it too: that
 * needs AP and health, see resolveRoster. Permanent health is 1.4 or 2.
 */
export function missingStatBonus(offsets: readonly number[], healthRate: number,
  potions?: readonly (number|null)[]): MissingStats {
  if (offsets.length!==4 || !offsets.every(Number.isFinite)) throw new RangeError('Invalid combat offsets');
  const stated=cardStats(offsets,potions);
  if (stated && stated.every(n=>n===0)) return petHealthAbsent(healthRate) && petStatAbsent(offsets) ? 335 : 175;
  const lines=offsets.slice(0,3);
  // 36 is a cap only when lines repeat it. Mixed with 32 it is a young roster on its way.
  const capped=Math.max(lines.filter(n=>n===28 || n===32).length,lines.filter(n=>n===36).length);
  const petHealthGone=petHealthAbsent(healthRate);
  // The pet can raise any line, prowess included.
  if (!stated && (capped===3 || (capped>=2 && [28,32,36,40].includes(offsets[3])))) return petHealthGone && offsets.every(n=>n<=40) ? 335 : 175;
  return offsets.every(n=>n>=40 && n<=90) && petHealthGone ? 160 : 0;
}

/** No pet health in this percentage. */
function petHealthAbsent(healthRate:number): boolean {
  return healthRate<.05 || Math.abs(healthRate-6)<.05 || (healthRate>2.05 && healthRate<3) ||
    // Only a 12% food over a profile that lost its roster effects. Flat health of up to 2700 is left.
    (healthRate>12.05 && healthRate<12.85) || Math.abs(healthRate-8)<.05;
}

/**
 * Card collection in crit, spec and haste, from the potion amounts the stat tooltips
 * state. A finished collection gives 44, 43 and 45. Prowess states 0 whatever was drunk,
 * so it cannot be split. Null when a tooltip is missing or the lines do not add up.
 */
export function cardStats(offsets: readonly number[], potions?: readonly (number|null)[]): number[] | null {
  if (!potions || offsets.length!==4 || potions.length<3 || staleStats(offsets)) return null;
  const rest=offsets.slice(0,3).map((n,i)=>potions[i]==null ? NaN : n-potions[i]!);
  if (!rest.every(Number.isFinite)) return null;
  const top=Math.max(...offsets), index=offsets.indexOf(top);
  if (index<3 && !petStatAbsent(offsets)) {
    // The raised line keeps about as many card points as the other two.
    const others=rest.filter((_,i)=>i!==index), like=(others[0]!+others[1]!)/2;
    const pet=PET_STATS.find(n=>Math.abs(rest[index]!-n-like)<=9);
    if (pet==null) return null;
    rest[index]-=pet;
  }
  return rest.every(n=>n>=0 && n<=45) ? rest : null;
}

/** Health percentages seen without the flat 12000: permanent, pet and food parts. */
const HEALTH_RATES=[0,1.4,2,5,6,6.4,7,8,11,12,12.4,13,15];
/** A lesser pet gives 1 to 4 instead of 5, on top of a permanent 2. */
const LESSER_PET=[3,4];

/**
 * Split displayed health into a percentage and the flat 12000 buff, which comes with
 * 6000 main stat. The flat part is only assumed when no known percentage explains
 * the total alone. baseHealth must include flat health from equipment.
 */
export function healthEvidence(health:number, healthPct:number, baseHealth:number): {healthRate:number; extraHealth:boolean} {
  const total=health/(1+healthPct/100);
  const plain=Math.round((total/baseHealth-1)*1000)/10;
  if ([...HEALTH_RATES,...LESSER_PET].some(r=>Math.abs(r-plain)<.05)) return {healthRate:plain,extraHealth:false};
  const rate=HEALTH_RATES.find(r=>Math.abs(total/(1+r/100)-baseHealth-12000)<100);
  return rate==null ? {healthRate:plain,extraHealth:false} : {healthRate:rate,extraHealth:true};
}

/** Displayed stats below the allocated passive points belong to another loadout or time. */
export function staleStats(offsets: readonly number[]): boolean {
  return offsets.some(n=>n<0);
}

/** Combat stat a pet can add, from the official odds table. 160 is the legendary maximum. */
export const PET_STATS=[160,130,100,70,40] as const;

/**
 * The combat stat the summoned pet raises, read from the same offsets as
 * missingStatBonus: index 0..3 is crit/spec/haste/prowess. Null when no line stands
 * out by a known amount, which includes a pet that is not summoned.
 */
export function petEffect(offsets: readonly number[]): {index:number; value:number} | null {
  if (offsets.length!==4 || !offsets.every(Number.isFinite) || staleStats(offsets)) return null;
  const top=Math.max(...offsets), index=offsets.indexOf(top);
  const rest=offsets.filter((_,i)=>i!==index).sort((a,b)=>a-b);
  if (rest[2]-rest[0]>15) return null;
  const value=PET_STATS.find(n=>Math.abs(top-rest[1]-n)<=9);
  return value==null ? null : {index,value};
}

/**
 * No combat stat stands out the way a pet makes it. Health is not consulted: a display
 * that lost its roster effects still carries flat health, which reads as 1.9 to 2.4
 * depending on the class, and more on top of a food.
 */
export function petStatAbsent(offsets: readonly number[]): boolean {
  if (offsets.length!==4 || !offsets.every(Number.isFinite) || staleStats(offsets)) return false;
  const [top,next]=[...offsets].sort((a,b)=>b-a);
  return top-next<30;
}

/**
 * True when the display is awake but carries no pet stat: permanent health is there,
 * so roster effects were loaded, and nothing of the pet is. A display with no health
 * bonus at all is usually only stale, so it stays undecided and returns false.
 */
export function petInactive(offsets: readonly number[], healthRate: number, extraHealth: boolean): boolean {
  if (offsets.length!==4 || !offsets.every(Number.isFinite) || staleStats(offsets) || extraHealth) return false;
  const [top,next]=[...offsets].sort((a,b)=>b-a);
  // Permanent health alone, or with a 6% or 12% food.
  return top-next<30 && [1.4,2,8,14].some(r=>Math.abs(r-healthRate)<.05);
}

export type PetState = 'on' | 'off' | 'unsynced';
export interface RosterResult {
  estimate: HiddenState | null;
  /** Hypotheses near the best score, for ranges. Not a probability distribution. */
  states: HiddenState[];
  /** Pet reading and temporary AP effects that the estimate implies. */
  pet?: PetState;
  /** The pet stat is not on display. The estimate assumes the usual 160 of PET_STATS. */
  petAssumed?: boolean;
  /** True when AP cannot tell an unsummoned pet from a stale stat line. */
  petAmbiguous?: boolean;
  buff?: {main:number; weapon:number; mainPct:number};
  /**
   * Gems that AP still holds, when they differ from the live list. Official CP was recorded with
   * these too. The estimate itself fits the live gems just as well.
   */
  gemsHeld?: Build['gems'];
  /** The nearest state when AP leaves the estimate open. Good for today's power, not for the bonuses in it. */
  guess?: HiddenState;
  /** Score gap to the best state that has another base bonus or main percentage. */
  margin?: number;
}

const priors = BUILD_RULES.roster;

/** Infer the unbuffed roster offset from the class HP coefficient.
 * A feast can move the nearest tenth up one step. Do not interpret a slot
 * multiplier or an implausible class coefficient as a food effect. */
export function profileVitality(baseHealth:number, vitality:number, missing:MissingStats, extraSlots=false) {
  const unknown={vitalityOffset:null,vitalityBuff:0} as const;
  if (extraSlots || !Number.isFinite(baseHealth) || !Number.isFinite(vitality) ||
      baseHealth<=0 || vitality<=0) return unknown;
  const tenth=Math.round(10*baseHealth/vitality);
  for (const vitalityBuff of [0,priors.feastVitality] as const) {
    const rate=(tenth-(vitalityBuff?1:0))/10;
    if (rate<=0) continue;
    const offset=Math.round(baseHealth/rate-vitality)+(missing>=175?335:0)-vitalityBuff;
    if (offset>=1150 && offset<=2900) return {vitalityOffset:offset,vitalityBuff};
  }
  return unknown;
}

/** Usual roster main stat by level, before the vitality gap of 120. A new account starts far lower. */
function mainPrior(level:number) {
  if (level<250) {
    const [i]=priors.youngMain.flatMap(([l],i)=>l<=level ? [i] : []).slice(-1);
    const [l0,m0]=priors.youngMain[i ?? 0]!, [l1,m1]=priors.youngMain[(i ?? 0)+1]!;
    return 120+m0+(m1-m0)*(level-l0)/(l1-l0);
  }
  return 1558+levelStats(level).main;
}

/** Permanent stats from roster level: 5 of either on alternate levels, and the potions among its rewards. */
function levelStats(level:number) {
  const extra=(rows:readonly (readonly [number,number])[])=>sum(rows.map(([at,gain])=>level>=at ? gain : 0));
  return {main:5*Math.floor((level-1)/2)+extra(priors.levelMain),vitality:5*Math.floor(level/2)+extra(priors.levelVitality)};
}

/** Main stat and vitality that the level and the collections of a roster are known to give. */
export function rewardStats(level:number, collectibles:Readonly<Record<string,number>>) {
  const rows=Object.entries(priors.rewards).flatMap(([name,list])=>list.filter(([count])=>(collectibles[name] ?? 0)>=count));
  const own=levelStats(level);
  return {main:own.main+sum(rows.map(r=>r[1])),vitality:own.vitality+sum(rows.map(r=>r[2]))};
}

/** What potions, quests and cards add on top follows vitality closely. */
function restMain(vitality:number) {
  const rows=priors.restMain, i=Math.max(1,Math.min(rows.length-1,rows.findIndex(r=>r[0]>vitality)));
  const [v0,m0,s0]=rows[i-1], [v1,m1,s1]=rows[i], last=rows.at(-1)!;
  if (vitality>=last[0]) return {mean:last[1],sd:last[2]};
  const t=(vitality-v0)/(v1-v0);
  return {mean:m0+(m1-m0)*t,sd:s0+(s1-s0)*Math.max(0,t)};
}

const H0=300, H1=2950;
/** Per-slot floors can move the additive main by a point or two. */
const EDGE=2;

/** One reading of a profile: temporary effects, sync state and missing stats. */
interface Reading {
  dm:number; dw:number; u:number;
  /** Basis points of the roster gene bonus absent from AP, 0 when it is present. */
  asleep:number;
  /** Valid only for a roster whose main percentage gene is absent. */
  noGene?:boolean;
  loss:MissingStats;
  pet:PetState;
  score:number;
}

function sum(values:readonly number[]) { return values.reduce((a,b)=>a+b,0); }
const allMissing=(e:ProfileEvidence)=>e.missingStats===160 || e.missingStats===335;
/** Card collection missing from the display: always restored, in every pet reading. */
const cardLoss=(e:ProfileEvidence)=>e.missingStats>=175 ? 175 : 0;

/** Enumerate explanations of one AP display. Scores are empirical log weights. */
function readings(e:ProfileEvidence, permanentHp:number|null, plain=false): Reading[] {
  const p=priors.reading, hp=e.healthRate, out:Reading[]=[];
  const feast=e.vitalityBuff===priors.feastVitality;
  const food=[11,12,12.4,13,15].some(r=>Math.abs(r-hp)<.05) && !e.extraHealth;
  const buffs:[number,number,number,number][]=feast ?
    [[0,priors.feastWeapon,0,0],[0,priors.feastWeapon,4,p.main4],[0,0,0,p.unlikely]] :
    e.extraHealth ? [[6000,priors.feastWeapon,0,0],[6000,0,0,0],[6000,0,4,p.main4],[6000,0,5,p.main5],[0,0,0,p.unlikely],[0,0,4,p.unlikely]] :
    [[0,0,0,food?p.unlikely:0],[0,0,4,food?0:p.main4],[0,0,5,hp>=14?0:p.main5],
      [0,priors.feastWeapon,0,food?p.unlikely:p.weapon1800],[0,2400,0,food?p.unlikely:p.weapon2400],
      [3000,0,0,p.main3000],[3000,0,4,p.both],[12000,0,0,p.main12000],[12000,0,4,p.main12000],[0,priors.feastWeapon,4,p.both],[3000,priors.feastWeapon,0,p.both]];
  const loss=cardLoss(e), withPet=loss ? 335 : 160;
  for (const [dm,dw,u,buff] of buffs) {
    if (!allMissing(e)) {
      out.push({dm,dw,u,asleep:0,loss,pet:'on',score:buff});
      if (e.petInactive || e.petStatAbsent) out.push({dm,dw,u,asleep:100,loss,pet:'off',score:buff+p.partialGene});
      continue;
    }
    // A sleeping profile drops every roster effect at once, including permanent HP.
    // Unsummoning only removes the pet: permanent HP and the AP bonus remain.
    const foodless=Math.min(hp,Math.abs(hp-6)<.3 ? 0 : hp);
    const kept=permanentHp!=null && permanentHp>=1 ? foodless>=permanentHp-.15 : null;
    const sleep=kept===true || plain ? p.unlikely : 0;
    const off=plain ? 0 : kept===false ? p.contradiction : p.petOff;
    out.push({dm,dw,u,asleep:100,loss:withPet,pet:'unsynced',score:buff+sleep});
    for (const asleep of [70,40]) out.push({dm,dw,u,asleep,loss:withPet,pet:'unsynced',score:buff+sleep+p.partialGene});
    // Rosters without genes have nothing else to drop, so AP looks awake.
    out.push({dm,dw,u,asleep:0,noGene:true,loss:withPet,pet:'unsynced',score:buff+sleep});
    out.push({dm,dw,u,asleep:0,loss,pet:'off',score:buff+off});
    // No pet to restore, but siblings can still show the genes that this AP dropped.
    if (plain) out.push({dm,dw,u,asleep:100,loss,pet:'off',score:buff+p.partialGene});
  }
  return out;
}

interface Center { mean:number; sd:number; tail?:boolean }

function vitalityMean(e:ProfileEvidence, level:number): Center {
  if (e.vitalityOffset!=null && e.collectibles) {
    const known=rewardStats(level,e.collectibles), {mean,sd}=restMain(e.vitalityOffset-known.vitality);
    return {mean:known.main+mean,sd,tail:true};
  }
  // The offset between vitality and main narrows as a roster is completed.
  if (e.vitalityOffset!=null) {
    const v=e.vitalityOffset;
    return {mean:v-Math.min(235,110+.2*Math.max(0,2786-v)),sd:priors.mainSd};
  }
  return {mean:mainPrior(level)-120,sd:3*priors.mainSd};
}

/** A bonus no observed companion and gene pair adds up to is not worth reporting alone. */
export function knownBase(total:number, mainPct:number) {
  return priors.genes[mainPct]!.base.some(([gene])=>priors.companion.has(total-gene));
}

function basePrior(total:number, mainPct:number, level:number) {
  const genes=priors.genes[mainPct]!;
  let p=1e-6;
  for (const [gene,weight] of genes.base) p+=weight*(priors.companion.get(total-gene) ?? 4e-4);
  return Math.log(p*(level<priors.geneLevel ? genes.early : genes.late));
}

/**
 * AP only shows companions and the attack gene of the pet as one sum. Every known way to
 * split it, with the share of rosters that would have it, likeliest first.
 */
export function splitBase(state:Pick<HiddenState,'baseBp'|'mainPct'>): {gene:number; companion:number; share:number}[] {
  const genes=priors.genes[state.mainPct], total=state.baseBp+100;
  const rows=(genes?.base ?? []).flatMap(([gene,weight])=>{
    const seen=priors.companion.get(total-gene);
    return seen==null ? [] : [{gene,companion:total-gene,share:weight*seen}];
  });
  const all=sum(rows.map(r=>r.share));
  return rows.map(r=>({...r,share:r.share/all})).sort((a,b)=>b.share-a.share);
}

/** Main stat a complete roster has beyond its level and collections, from potions, quests and cards. */
export const FULL_REST_MAIN=priors.restMain.at(-1)![1];

type Solved = RosterResult & {
  /** Pet book bonus that the reading says AP dropped. */
  asleep?: number;
  /** Log weight of the reading used, undefined when no reading explains AP. */
  fit?:number;
};

/**
 * One roster shares a single additive main stat, basic attack bonus and main
 * percentage. Every member's two displayed attack integers bound it, given one
 * reading of temporary effects. Score all states jointly; an unexplained member
 * costs a fixed amount instead of vetoing the roster. Observed CP is not an input.
 */
/** A sibling's state this profile may have moved a companion step away from. */
interface Near { total:number; mainPct:number }

type Cell = {main:number; total:number; mainPct:number};
type Prepared = {
  e:ProfileEvidence; b:Build; lo:number; hi:number; amp:number;
  /** Infusion and gems, in percent of basic attack. */
  pct:number;
  list:(Reading & {weapon:number})[];
};

/** The attack interval that both displays allow, and every reading of it. */
export function prepare(profiles:readonly ProfileEvidence[], plain:boolean): Prepared[] {
  const awake=profiles.filter(e=>!allMissing(e));
  // Pet health is 5. Food multiplies on top. Anything between is permanent.
  const base=awake.map(e=>e.healthRate).filter(hp=>[5,6.4,7].some(x=>Math.abs(x-hp)<.05)).map(hp=>hp-5);
  const permanentHp=base.length ? base.sort((a,b)=>a-b)[base.length>>1] : null;
  return profiles.map(e=>{
    const b=e.build, g=gridParts(b), finalMult=1+(g.attackBp+Math.round(b.attackPct*100))/1e4;
    const lo=Math.max(e.basic,e.final/finalMult-g.flat)-priors.displaySlack;
    const hi=Math.min(e.basic+1,(e.final+1)/finalMult-g.flat)+priors.displaySlack;
    const pct=b.phasePct+sum(b.gems.map(x=>x.basePct));
    const list=lo<hi ? readings(e,permanentHp,plain).map(r=>({...r,
      weapon:Math.floor((b.weapon+g.weapon+r.dw)*(1+(b.weaponPct+g.weaponPct)/100)+1e-7)})) : [];
    return {e,b,lo,hi,pct,list,amp:1+b.amplification/BUILD_RULES.amplificationDivisor};
  });
}

// A display that dropped the roster effects holds companions alone. A total that no
// companions add up to still has the pet book in it, so nothing was dropped.
const dropped=(r:Reading,total:number)=>
  (r.asleep || r.noGene) && !priors.companion.has(total-r.asleep) ? priors.reading.unlikely : 0;

/** Roster main stats that give this display under one reading. */
function span(x:Prepared, r:Prepared['list'][number], total:number, mainPct:number, gemPct=0): [number,number]|null {
  if (r.asleep>total || (r.noGene && mainPct)) return null;
  const pct=r.asleep ? total-r.asleep : total, main=(r.asleep ? 0 : mainPct)+x.b.avatarPct+r.u;
  const mult=x.amp*(1+(x.pct+gemPct+pct/100)/100);
  // The finished main stat is whole, so the display allows whole values of it only, and each covers what rounds down to it.
  const inv=(ap:number)=>6/r.weapon*(ap/mult-x.b.flat)**2;
  const own=(whole:number)=>whole*100/(100+main)-ownMain(x.b)-r.dm+(r.loss>=175?350:0);
  let low=Math.ceil(inv(x.lo)), high=Math.floor(inv(x.hi));
  // Both displays together can pin AP between two whole main stats. That is still a match.
  if (low>high) low=high=Math.round((inv(x.lo)+inv(x.hi))/2);
  let from=Math.ceil(own(low)-1e-6), to=Math.ceil(own(high+1)-1e-6)-1;
  if (from>to) from=to=Math.round((own(low)+own(high+1))/2);
  from=Math.max(H0,from); to=Math.min(H1,to);
  return from<=to ? [from,to] : null;
}

/**
 * The likeliest reading of a display at one roster state. gemPct is added to what the gems of the build give.
 * spare is how many points the main stat of the state may be off.
 */
export function explain(x:Prepared, c:Cell, gemPct=0, spare=0): Prepared['list'][number]|null {
  let hit:Prepared['list'][number]|null=null;
  for (const r of x.list) {
    const fit=span(x,r,c.total,c.mainPct,gemPct);
    if (!fit) continue;
    const from=fit[0]-spare, to=fit[1]+spare;
    if (c.main<from-EDGE || c.main>to+EDGE) continue;
    const base=r.score+dropped(r,c.total), score=c.main<from || c.main>to ? base+priors.edge : base;
    if (!hit || score>hit.score) hit={...r,score};
  }
  return hit;
}

/** How far the main stat of a character alone may be from what its vitality and collections suggest. */
const ALONE_REACH=220;

/**
 * Every state that gives both attack displays of one profile, likeliest first, with its most likely main stat. The pet
 * books are bought one by one, so any main percentage goes with any basic attack. A page that lost its roster effects
 * shows companions alone, whatever books there are. Far too many to choose from without the official CP.
 */
export function displayStates(e:ProfileEvidence): {state:HiddenState; from:number; to:number}[] {
  const [x]=prepare([e],false), center=vitalityMean(e,e.rosterLevel), out:{state:HiddenState; from:number; to:number; score:number}[]=[];
  const list=x!.list.filter(r=>r.pet!=='unsynced' || r.asleep===100);
  // The 6000 main stat of a buff also comes with health that cannot be told apart from that of a lesser pet.
  if (!e.extraHealth) list.push(...list.filter(r=>!r.dm && !r.dw && !r.u).map(r=>({...r,dm:6000,score:r.score+priors.reading.unlikely})));
  for (const [key,genes] of Object.entries(priors.genes)) {
    const mainPct=Number(key), age=e.rosterLevel<priors.geneLevel ? genes!.early : genes!.late;
    for (const [gene,weight] of genes!.base) for (const [companion,seen] of priors.companion) for (const r of list) {
      const hidden=r.pet==='unsynced', total=gene+companion;
      if (!hidden && r.asleep && r.asleep!==gene) continue;
      const fit=hidden ? span(x!,{...r,asleep:0},companion,0) : span(x!,r,total,mainPct);
      if (!fit) continue;
      const main=Math.round((fit[0]+fit[1])/2), gap=main-center.mean;
      if (Math.abs(gap)>ALONE_REACH) continue;
      out.push({state:{main,baseBp:total-100,mainPct,statBonus:r.loss},from:fit[0],to:fit[1],
        score:r.score+Math.log(age*weight*seen)-.5*(gap/priors.mainSd)**2});
    }
  }
  return out.sort((a,b)=>b.score-a.score);
}

function solve(profiles: readonly ProfileEvidence[], plain:boolean, anchor?:number, step?:Near, gene?:number): Solved[] {
  if (!profiles.length) return [];
  const level=Math.max(...profiles.map(e=>e.rosterLevel));
  const width=H1-H0+1, prep=prepare(profiles,plain);
  const live=prep.filter(x=>x.list.length);
  if (!live.length) return profiles.map(()=>({estimate:null,states:[]}));
  const prior=new Float64Array(width);
  const known=live.filter(x=>x.e.vitalityOffset!=null);
  const centers=(known.length?known:live).map(x=>vitalityMean(x.e,level)).sort((a,b)=>a.mean-b.mean);
  const center:Center=anchor==null ? centers[centers.length>>1] : {mean:anchor,sd:step ? priors.stepSd : priors.anchorSd};
  const [share,far]=priors.restTail;
  for (let i=0;i<width;i++) {
    const gap=H0+i-center.mean, near=-.5*(gap/center.sd)**2;
    prior[i]=center.tail ? Math.log((1-share)*Math.exp(near)+share*center.sd/far*Math.exp(-.5*(gap/far)**2)) : near;
  }

  const cells:(Cell & {score:number})[]=[];
  let top=-Infinity;
  const acc=new Float64Array(width), best=new Float64Array(width);
  for (const mainPct of [1,.7,.4,0]) for (let total=0;total<=264;total++) {
    if (step && (mainPct!==step.mainPct || Math.abs(total-step.total)>priors.stepMax)) continue;
    acc.set(prior);
    const bias=step ? 0 : basePrior(total,mainPct,level);
    // The pet book belongs to the roster, so a retried member rarely has another gene.
    const shared=gene==null || gene===mainPct ? 0 : priors.geneShift;
    let any=false;
    for (const x of live) {
      best.fill(priors.outlier);
      for (const r of x.list) {
        const fit=span(x,r,total,mainPct);
        if (!fit) continue;
        any=true;
        const base=r.score+dropped(r,total);
        for (let h=Math.max(0,fit[0]-H0-EDGE);h<=Math.min(width-1,fit[1]-H0+EDGE);h++) {
          const score=H0+h<fit[0] || H0+h>fit[1] ? base+priors.edge : base;
          if (score>best[h]) best[h]=score;
        }
      }
      for (let i=0;i<width;i++) acc[i]+=best[i];
    }
    if (!any) continue;
    for (let i=0;i<width;i++) {
      const score=acc[i]+bias+shared;
      if (score<top-priors.keep) continue;
      if (score>top) top=score;
      cells.push({main:H0+i,total,mainPct,score});
    }
  }
  const near=cells.filter(c=>c.score>=top-priors.keep).sort((a,b)=>b.score-a.score);
  if (!near.length) return profiles.map(()=>({estimate:null,states:[]}));
  let lead=near[0];
  if (live.length<3 && !step) {
    // Alone, many states share one reading and so one CP. Compare readings by their
    // total weight, or a single well-placed state outvotes all of them.
    const mass=new Map<string,{sum:number;best:typeof lead}>();
    const read=(c:typeof lead)=>live.map(x=>explain(x,c));
    const explained=read(lead).filter(Boolean).length;
    for (const c of near) {
      const hits=read(c);
      if (hits.filter(Boolean).length<explained) continue;
      const key=hits.map(r=>r ? [r.dm,r.dw,r.u,r.asleep,r.loss].join() : '-').join('|');
      const m=mass.get(key), weight=Math.exp(c.score-top);
      if (!m) mass.set(key,{sum:weight,best:c});
      else {
        m.sum+=weight;
        if (!knownBase(m.best.total,m.best.mainPct) && knownBase(c.total,c.mainPct)) m.best=c;
      }
    }
    lead=[...mass.values()].sort((a,b)=>b.sum-a.sum)[0].best;
  }
  const tied=near.filter(c=>c.total===lead.total && c.mainPct===lead.mainPct &&
    Math.abs(c.main-lead.main)<=6 && c.score>=lead.score-.12).sort((a,b)=>a.main-b.main);
  const pick=tied[(tied.length-1)>>1];
  const rival=near.find(c=>c.total!==pick.total || c.mainPct!==pick.mainPct);

  return prep.map(x=>{
    const state=(c:{main:number;total:number;mainPct:number},loss:number):HiddenState=>
      ({main:c.main,baseBp:c.total-100,mainPct:c.mainPct,statBonus:loss});
    // Basic and final AP disagree, so this display is useless, but siblings still fix the state.
    if (!x.list.length) return live.length<3 ? {estimate:null,states:[]} : {estimate:state(pick,x.e.missingStats),states:[]};
    const hit=explain(x,pick);
    // Siblings may fix the permanent state even if this AP has an unknown effect.
    // Few members cannot. AP still fixes the power of today, but not where the bonus comes from.
    if (live.length<3 && (!hit || (!step && !knownBase(pick.total,pick.mainPct))))
      return {estimate:null,states:[],guess:state(pick,hit?.loss ?? x.e.missingStats)};
    // A sleeping profile can also lose permanent stats we cannot itemize.
    const loss=hit?.loss ?? x.e.missingStats;
    const states=near.slice(0,400).flatMap(c=>{ const r=explain(x,c); return r ? [state(c,r.loss)] : []; });
    const ambiguous=allMissing(x.e) && !!hit && !hit.asleep;
    if (ambiguous) states.push(state(pick,cardLoss(x.e)),state(pick,cardLoss(x.e)+160));
    return {estimate:state(pick,loss),states,fit:hit?.score,asleep:hit?.asleep,pet:hit?.pet ?? (allMissing(x.e) ? 'unsynced' : 'on'),petAmbiguous:ambiguous,petAssumed:loss%175===160,
      buff:hit ? {main:hit.dm,weapon:hit.dw,mainPct:hit.u} : undefined,
      margin:rival ? pick.score-rival.score : priors.keep};
  });
}

/**
 * Snapshots of one roster can straddle a companion upgrade, and two completed
 * rosters can look identical. Members the joint state explains poorly are solved
 * again near the same main stat, together first and then alone. AP evidence only.
 * Set whole when no other member of the roster exists or could be read.
 */
export function resolveRoster(all: readonly ProfileEvidence[], whole=false): RosterResult[] {
  // One sibling with an unsupported core must not hide the rest of the roster.
  const usable=all.filter(e=>{ try { gridParts(e.build); return true; } catch { return false; } });
  if (usable.length<all.length) {
    const solved=usable.length ? resolveRoster(usable,whole) : [];
    return all.map(e=>solved[usable.indexOf(e)] ?? {estimate:null,states:[]});
  }
  const profiles=flagCards(all);
  // A roster that shows no pet anywhere has none summoned: its displays are literal, at any
  // level. 116 of 117 such members kept an official CP without the pet.
  // One profile alone cannot tell, unless the caller knows that it is the whole roster.
  const plain=profiles.every(allMissing) &&
    (whole || profiles.length>1 || profiles.every(e=>e.rosterLevel<priors.petLevel));
  let out=solve(profiles,plain);
  const poor=(r:Solved)=>r.fit==null || r.fit<=priors.poorFit;
  if (profiles.length>1) {
    const main=out.find(r=>r.estimate)?.estimate?.main;
    const retry=(ids:number[])=>{
      if (!ids.length || main==null) return;
      const good=out.find((r,i)=>r.estimate && !poor(r) && !ids.includes(i))?.estimate;
      const next=solve(ids.map(i=>profiles[i]),plain,main,undefined,good?.mainPct);
      ids.forEach((id,k)=>{
        const was=out[id].fit ?? priors.outlier, now=next[k].fit ?? priors.outlier;
        if (next[k].estimate && now>=priors.goodFit && now>was+priors.gainFit) out[id]=next[k];
      });
    };
    const bad=()=>out.flatMap((r,i)=>poor(r) ? [i] : []);
    const first=bad();
    if (first.length>1) {
      retry(first);
      // Return to the majority group anything the second state explains no better.
      const rest=profiles.flatMap((_,i)=>first.includes(i) ? [] : [i]);
      if (rest.length>1 && first.length>1) {
        const again=solve(rest.map(i=>profiles[i]),plain,main);
        rest.forEach((id,k)=>{ if (again[k].estimate) out[id]=again[k]; });
      }
    }
    for (const id of bad()) retry([id]);
    // Snapshots minutes apart can still straddle one companion step. The main stat
    // and genes stay shared, so AP alone names the step.
    const shared=out.find(r=>r.estimate && !poor(r))?.estimate;
    if (shared) for (const id of bad()) {
      const [next]=solve([profiles[id]],plain,shared.main,{total:shared.baseBp+100,mainPct:shared.mainPct});
      // A rare buff one step away beats an AP that the shared state cannot explain at all,
      // unless the pet line is missing: those displays have too many readings already.
      const enough=out[id].fit==null && !allMissing(profiles[id]) ? priors.rareFit : priors.goodFit;
      if (next.estimate && (next.fit ?? priors.outlier)>=enough) out[id]=next;
    }
  }
  out=followSiblings(out);
  // The pet effect is bought for the whole roster. When every awake sibling is without
  // it, a sleeping one has no pet to restore either.
  const awake=profiles.filter(e=>!allMissing(e));
  if (awake.length>1 && awake.every(e=>e.petInactive || e.petStatAbsent)) out=out.map((r,i)=>{
    const loss=cardLoss(profiles[i]);
    return !r.estimate || r.estimate.statBonus===loss ? r :
      {...r,pet:'off',petAssumed:false,estimate:{...r.estimate,statBonus:loss}};
  });
  // The other way round: a display that lost its pet book as well is out of sync, and a
  // sibling with a pet on display shows that the roster still has the effect.
  if (awake.some(e=>!e.petInactive && !e.petStatAbsent)) out=out.map((r,i)=>
    // With every effect missing, 'off' means the book is in AP and only the pet is not.
    !r.estimate || allMissing(profiles[i]) || !(profiles[i].petInactive || profiles[i].petStatAbsent) || r.pet!=='off' ? r :
      {...r,pet:'unsynced',petAssumed:true,estimate:{...r.estimate,statBonus:cardLoss(profiles[i])+160}});
  // An assumed pet is the usual 160, unless every sibling shows the same lesser one.
  const pets=new Set(awake.flatMap(e=>petEffect(e.offsets ?? [])?.value ?? []));
  const [lesser]=pets;
  if (awake.length>1 && pets.size===1 && lesser!==160) out=out.map(r=>
    r.estimate && r.petAssumed ? {...r,estimate:{...r.estimate,statBonus:r.estimate.statBonus-160+lesser!}} : r);
  out=heldGems(profiles,shareMain(profiles,out));
  // An AP that no sibling state explains was taken on another day. Its own reading stands then.
  if (profiles.length>1) out=out.map((r,i)=>{
    if (r.estimate) return r;
    const [alone]=solve([profiles[i]],plain);
    return alone.estimate && (alone.fit ?? priors.outlier)>=priors.goodFit ? alone : r;
  });
  return shareCards(profiles,out).map(({fit:_,asleep:__,...rest})=>rest);
}

/**
 * The additive main stat is one figure per roster. A member solved apart from the others
 * settles a few points off it, because its AP is an integer and because an unfinished card
 * collection hides less than the 350 a card-less display is credited with.
 */
function shareMain(profiles:readonly ProfileEvidence[], out:Solved[]): Solved[] {
  const count=new Map<number,number>();
  for (const r of out) if (r.estimate) count.set(r.estimate.main,(count.get(r.estimate.main) ?? 0)+1);
  const [first,second]=[...count].sort((a,b)=>b[1]-a[1]);
  if (!first || first[1]<2 || second?.[1]===first[1]) return out;
  return out.map((r,i)=>{
    const over=r.estimate ? r.estimate.main-first[0] : NaN;
    // Few cards are worth less than the 350 credited, down to nothing.
    const gap=cardGap(profiles,i), most=gap!=null && gap<175 ? 350 : priors.mainSlack;
    return over>=-priors.mainSlack && over<=most ? {...r,estimate:{...r.estimate!,main:first[0]}} : r;
  });
}

export const gemOf=(level:number)=>({level,basePct:BUILD_RULES.gemAttack[level] ?? 0});
/** Sets a character is likely to wear: up to 11 gems of one level or of two neighbouring ones. */
export const GEM_SETS=[11,10,9,8,7,6,5,4,3,2,1].flatMap(n=>[6,7,8,9,10,11,12].flatMap(level=>
  Array.from({length:level===12 ? 1 : n},(_,up)=>{
    const gems=Array.from({length:n},(_,i)=>gemOf(level+Number(i>=n-up)));
    return {gems,full:n===11,bp:Math.round(100*sum(gems.map(g=>g.basePct)))};
  }))).filter(set=>set.bp>0);

/**
 * The API lists gems live, but AP and official CP keep the gems of the last sync. One set of gems
 * often moves through a whole roster, so several members can show a list they were not recorded
 * with. The set that closes the gap to the siblings' state names the old gems, from AP alone.
 */
function heldGems(profiles:readonly ProfileEvidence[], out:Solved[]): Solved[] {
  const good=(r:Solved)=>!!r.estimate && r.fit!=null && r.fit>priors.poorFit && knownBase(r.estimate.baseBp+100,r.estimate.mainPct);
  const level=Math.max(...profiles.map(e=>e.rosterLevel));
  const prior=(e:HiddenState)=>basePrior(e.baseBp+100,e.mainPct,level);
  const count=new Map<string,{state:HiddenState;n:number;prior:number}>();
  for (const r of out) if (good(r)) {
    const e=r.estimate!, k=e.baseBp+'/'+e.mainPct, c=count.get(k);
    if (c) c.n++; else count.set(k,{state:e,n:1,prior:prior(e)});
  }
  const states=[...count.values()], likely=Math.max(...states.map(c=>c.prior));
  const shared=states.filter(c=>c.prior>=likely-3).sort((a,b)=>b.n-a.n)[0]?.state;
  if (!shared) return out;
  // Siblings that agree have settled the attack gene. Without another main gene, a member below what that
  // gene alone gives would have lost it and companions at once, and lower gems are the simpler story.
  const [book]=splitBase(shared), agreed=(count.get(shared.baseBp+'/'+shared.mainPct)?.n ?? 0)>2;
  const below=(e:HiddenState)=>agreed && book!=null && book.share>.9 && e.mainPct===shared.mainPct && e.baseBp+100<book.gene;
  // A bonus that companions and pet books hardly ever add up to is a gem difference in disguise.
  const open=out.flatMap((r,i)=>r.estimate && (r.fit==null || below(r.estimate) || prior(r.estimate)<prior(shared)-3) ? [i] : []);
  if (!open.length) return out;
  const prep=prepare(open.map(i=>profiles[i]),false);
  const fit=(main:number)=>prep.map((x,k)=>{
    const cell={main,total:shared.baseBp+100,mainPct:shared.mainPct};
    const {gems}=x.b, own=sum(gems.map(g=>g.basePct)), seen=new Map<number,{set:typeof GEM_SETS[number];read:Prepared['list'][number]}>();
    for (const set of GEM_SETS) {
      // The same total from fewer gems is the odder story, and the full sets come first.
      const shift=Math.round(set.bp-100*own);
      if (seen.has(set.bp) || !shift) continue;
      // Fusing moves a whole list in steps of a level. A round 100 is the pet book, not gems.
      if (gems.length===11 && (shift%20 || (shift===-100 && out[open[k]].fit!=null))) continue;
      const read=explain(x,cell,set.bp/100-own);
      if (read && read.score>=priors.rareFit) seen.set(set.bp,{set,read});
    }
    return seen;
  });
  // Cards that a display lacks are credited in full, so its main stat can be a few points off.
  const tries=shared.statBonus>=175 ? [0,-4,4].map(d=>fit(shared.main+d)) : [fit(shared.main)];
  const fits=tries.sort((a,b)=>sum(b.map(f=>f.size))-sum(a.map(f=>f.size)))[0]!;
  // Displays under food are weaker evidence. They count once three members agree.
  const votes=(bp:number)=>{
    const reads=fits.flatMap(f=>f.get(bp)?.read.score ?? []), sure=reads.filter(s=>s>=priors.goodFit).length;
    return sure && reads.length>2 ? reads.length : sure;
  };
  const spans:[number,number][]=[];
  const solved=out.map((r,i)=>{
    const k=open.indexOf(i);
    if (k<0) return r;
    const empty=!profiles[i].build.gems.length;
    const rank=[...fits[k]!].map(([bp,hit])=>({bp,...hit,votes:votes(bp)}))
      .filter(h=>h.votes>1 || ((h.set.full || empty) && h.read.score>=priors.loneGems))
      .sort((a,b)=>b.votes-a.votes || Number(b.set.full)-Number(a.set.full) || b.read.score-a.read.score);
    const [hit,next]=rank;
    if (!hit || (next && next.votes===hit.votes && next.set.full===hit.set.full && hit.read.score-next.read.score<1)) return r;
    const own=sum(prep[k]!.b.gems.map(g=>g.basePct));
    const wide=span(prep[k]!,hit.read,shared.baseBp+100,shared.mainPct,hit.bp/100-own);
    if (wide && hit.votes>2) spans.push(wide);
    return {...r,estimate:{...shared,statBonus:hit.read.loss},states:[{...shared,statBonus:hit.read.loss}],fit:hit.read.score,
      gemsHeld:hit.set.gems,pet:hit.read.pet,petAmbiguous:false,petAssumed:hit.read.loss%175===160,
      buff:{main:hit.read.dm,weapon:hit.read.dw,mainPct:hit.read.u}};
  });
  // Three members with the same old gems name the main stat better than a display credited with its cards.
  const from=Math.max(...spans.map(x=>x[0])), to=Math.min(...spans.map(x=>x[1]));
  if (shared.statBonus<175 || spans.length<3 || from>to || (shared.main>=from && shared.main<=to)) return solved;
  const main=shared.main<from ? from : to;
  return solved.map(r=>r.estimate?.main===shared.main ?
    {...r,estimate:{...r.estimate,main},states:r.states.map(e=>e.main===shared.main ? {...e,main} : e)} : r);
}

/** Combat stats on display without the pet, and the roster's figure when its members agree. */
function permanentStats(e:ProfileEvidence): number|null {
  if (!e.offsets || staleStats(e.offsets)) return null;
  // petEffect wants close lines. Young potions differ more, but a pet still stands out.
  const [top,,mid]=[...e.offsets].sort((a,b)=>b-a);
  const pet=petEffect(e.offsets)?.value ?? PET_STATS.find(n=>Math.abs(top-mid-n)<=9) ?? 0;
  return e.offsets.reduce((sum,n)=>sum+n,0)-pet;
}
function rosterStats(profiles:readonly ProfileEvidence[]): number|null {
  const full=new Set(profiles.flatMap(e=>{ const n=e.missingStats<175 ? permanentStats(e) : null; return n==null || n<=160 ? [] : [n]; }));
  return full.size===1 ? [...full][0] : null;
}

/**
 * Potions of a young roster need not sit on a cap, so missingStatBonus cannot name every
 * card-less display. No line above 40 without the pet, next to siblings that show a whole
 * collection more, is one.
 */
function flagCards(all:readonly ProfileEvidence[]): readonly ProfileEvidence[] {
  // A new account has no card collection to lose, and its potions sit on their first cap.
  const profiles=all.map(e=>e.missingStats>=175 && e.rosterLevel<priors.cardLevel ?
    {...e,missingStats:(e.missingStats-175) as MissingStats,vitalityOffset:e.vitalityOffset==null ? null : e.vitalityOffset-335} : e);
  const full=rosterStats(profiles);
  if (full==null) return profiles;
  return profiles.map(e=>{
    const own=e.missingStats<175 ? permanentStats(e) : null;
    return own==null || own>160 || full-own<160 || full-own>175 ? e :
      {...e,missingStats:(e.missingStats+175) as MissingStats};
  });
}

/** Combat stats that the cards of a card-less display are worth, by its siblings. */
function cardGap(profiles:readonly ProfileEvidence[], i:number): number|null {
  const e=profiles[i]!, own=e.missingStats>=175 ? permanentStats(e) : null;
  if (own==null) return null;
  // Equal potions leave only cards between two displays, however few there are.
  const drunk=(p:ProfileEvidence)=>p.potions?.slice(0,3).join();
  const rest=drunk(e)==null ? [] : profiles.flatMap(p=>{
    const n=p.missingStats<175 && drunk(p)===drunk(e) ? permanentStats(p) : null;
    return n==null ? [] : [n];
  });
  const shown=rest.length ? Math.max(...rest) : rosterStats(profiles);
  if (shown==null) return null;
  // Potions can also be drunk between two displays, so otherwise only a small gap is about cards.
  const gap=shown-own;
  return gap>(rest.length ? 0 : 159) && gap<=175 ? gap : null;
}

/** A finished collection gives 350 main stat and 175 combat stats. */
export const MAIN_PER_CARD_STAT=2;

/** What a young roster has usually collected, when no sibling shows how much this one has. */
export function youngCards(e:ProfileEvidence): number|null {
  const rows=priors.youngCards, last=rows.length-1;
  if (e.missingStats<175 || e.rosterLevel>=rows[last]![0]!) return null;
  const at=rows.findIndex(([level])=>e.rosterLevel<level!);
  if (at<1) return at ? null : rows[0]![1]!;
  const [a,b]=[rows[at-1]!,rows[at]!];
  return Math.round(a[1]!+(b[1]!-a[1]!)*(e.rosterLevel-a[0]!)/(b[0]!-a[0]!));
}

/**
 * 175 is the finished card collection. A roster a few cards short of it lacks less, and
 * its awake members show how much: combat stats without the pet, less the potion caps
 * that the card-less display still has.
 */
function shareCards(profiles:readonly ProfileEvidence[], out:Solved[]): Solved[] {
  return out.map((r,i)=>{
    const shown=cardGap(profiles,i), gap=shown ?? youngCards(profiles[i]!);
    if (gap==null || gap===175 || !r.estimate) return r;
    const short=175-gap;
    // AP alone settled the main stat of a lone young roster, with a finished collection added to it.
    const main=shown==null ? MAIN_PER_CARD_STAT*short : 0;
    const less=(e:HiddenState)=>e.statBonus>=175 ? {...e,main:e.main-main,statBonus:e.statBonus-short} : e;
    return {...r,estimate:less(r.estimate),states:r.states.map(less)};
  });
}

/** Steps of the pet book for basic attack, in basis points. */
const ATTACK_BOOKS=[0,40,70,100];
/**
 * A member solved apart from the others can settle on its own reading of an unusual AP.
 * When three siblings, and more than half of them, share a state that its AP allows as
 * well, the shared state is the simpler story. A state its AP rules out is left alone:
 * companions do differ between displays taken at different times.
 */
function followSiblings(out:Solved[]): Solved[] {
  const key=(e:HiddenState)=>e.baseBp+'/'+e.mainPct;
  // Asleep, AP shows neither pet book. Where no awake sibling has the main one, there was none to drop.
  const awake=out.filter(r=>r.estimate && r.pet!=='unsynced' && r.fit!=null && r.fit>priors.poorFit);
  if (awake.length && awake.every(r=>r.estimate!.mainPct===0)) out=out.map(r=>{
    const e=r.estimate;
    if (!e || r.pet!=='unsynced' || !e.mainPct || r.asleep==null) return r;
    const state={...e,baseBp:e.baseBp-r.asleep,mainPct:0,statBonus:e.statBonus-e.statBonus%175};
    return {...r,estimate:state,states:[state],pet:'off',petAssumed:false,petAmbiguous:false};
  });
  // The books are bought one by one and in steps. Asleep, AP shows neither, so the awake siblings tell
  // how much of the attack book the roster has, which can be nothing, and which main book it is.
  const shown=new Map<string,{state:HiddenState;n:number}>();
  for (const r of awake) if (r.pet==='on' && !r.asleep) {
    const id=key(r.estimate!), seen=shown.get(id);
    if (seen) seen.n++; else shown.set(id,{state:r.estimate!,n:1});
  }
  const full=[...shown.values()].reduce((n,x)=>n+x.n,0), most=[...shown.values()].find(x=>2*x.n>full)?.state;
  if (most?.mainPct) out=out.map(r=>{
    const e=r.estimate;
    if (!e || !r.asleep || key(e)===key(most) || !ATTACK_BOOKS.includes(most.baseBp-e.baseBp+r.asleep)) return r;
    const state={...e,baseBp:most.baseBp,mainPct:most.mainPct};
    return {...r,estimate:state,states:[state],margin:0};
  });
  return out.map((r,i)=>{
    if (!r.estimate) return r;
    const others=out.flatMap((o,j)=>j!==i && o.estimate ? [o.estimate] : []);
    const same=others.find(e=>{ const n=others.filter(o=>key(o)===key(e)).length; return n>=3 && 2*n>others.length; });
    if (!same || key(same)===key(r.estimate)) return r;
    const own=r.states.filter(e=>key(e)===key(same))
      .sort((a,b)=>Number(a.statBonus!==r.estimate!.statBonus)-Number(b.statBonus!==r.estimate!.statBonus) ||
        Math.abs(a.main-same.main)-Math.abs(b.main-same.main))[0];
    // The effects on display belong to the reading that was dropped.
    return own ? {...r,estimate:own,buff:undefined,margin:0} : r;
  });
}
