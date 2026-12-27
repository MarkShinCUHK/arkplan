// Generated from lostark-score 83f05c442deef8067cb533ef1faf3f124b7908a7 by scripts/sync-score.mjs
import { gridParts, type Build, type HiddenState } from './build';
import { BUILD_RULES } from './buildRules';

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
  missingStats: 0 | 160 | 175;
}

/** Combat stats less passive point allocations, in crit/spec/haste/prowess order. */
export function missingStatBonus(offsets: readonly number[], healthRate: number): 0|160|175 {
  if (offsets.length!==4 || !offsets.every(Number.isFinite)) throw new RangeError('Invalid combat offsets');
  if (offsets.every(n=>n>=28) && offsets.filter(n=>n>=30 && n<=36).length>=2) return 175;
  return offsets.every(n=>n>=40 && n<=90) && (healthRate===0 || healthRate===6) ? 160 : 0;
}

interface Candidate extends HiddenState {
  penalty: number;
  conservative: number;
}

const priors = BUILD_RULES.roster;

/** Infer the unbuffed roster offset from the class HP coefficient.
 * A feast can move the nearest tenth up one step. Do not interpret a slot
 * multiplier or an implausible class coefficient as a food effect. */
export function profileVitality(baseHealth:number, vitality:number, missing:0|160|175, extraSlots=false) {
  const unknown={vitalityOffset:null,vitalityBuff:0} as const;
  if (extraSlots || !Number.isFinite(baseHealth) || !Number.isFinite(vitality) ||
      baseHealth<=0 || vitality<=0) return unknown;
  const tenth=Math.round(10*baseHealth/vitality);
  for (const vitalityBuff of [0,priors.feastVitality] as const) {
    const rate=(tenth-(vitalityBuff?1:0))/10;
    if (rate<=0) continue;
    const offset=Math.round(baseHealth/rate-vitality)+(missing===175?335:0)-vitalityBuff;
    if (offset>=1450 && offset<=2900) return {vitalityOffset:offset,vitalityBuff};
  }
  return unknown;
}

function mainPrior(level:number) {
  return 1608+5*Math.floor((level-1)/2)+(level>=375?25:0)+(level>=400?50:0);
}

// The two displayed integers restrict the same basic attack to an intersection.
// Solve for additive main stat; never use observed CP to select a solution.
function candidates(e:ProfileEvidence, withoutStat=false, partial=false, epsilon=0): Candidate[] {
  const {build:b, basic, final, healthRate:hp, missingStats:loss}=e;
  const sleeping=loss===160;
  const v=e.vitalityOffset;
  const max=mainPrior(e.rosterLevel);
  const min=v==null ? max-500 : Math.max(max-500,v-360);
  const hi=v==null ? max+30 : Math.min(max+30,v+25);
  const {weapon, weaponPct, flat, attackBp}=gridParts(b);
  const finalMult=1+(attackBp+Math.round(b.attackPct*100))/1e4;
  const lo=Math.max(basic,final/finalMult-flat)-epsilon;
  const end=Math.min(basic+1,(final+1)/finalMult-flat)+epsilon;
  if (!(lo<end)) return [];
  const pct=b.phasePct+b.gems.reduce((sum,g)=>sum+g.basePct,0)+(sleeping?0:1);
  const amp=1+b.amplification/BUILD_RULES.amplificationDivisor;
  const buffs=hp>=14 && !e.extraHealth ? [5] : hp>=10.5 ? [4] :
    (hp>=6.8 && hp<=7.2) || hp===2 || hp===6.4 || (hp===0 && sleeping) ? [0,4,5] : [0,4];
  const pets=withoutStat ? [1] : sleeping ? [0] : partial ? [.4,.7] : priors.partialHp.has(hp) ? [1,.7,.4,0] : [1];
  const changes=e.vitalityBuff===priors.feastVitality ? [[0,priors.feastWeapon]] :
    e.extraHealth?[[6000,0],[6000,1800]]:[[0,0],[0,1800],[3000,0],[0,2400],[3000,1800]];
  const values:Candidate[]=[];
  for (const [dm,dw] of changes) for (const u of buffs) for (const pet of pets) {
    if ((dm===3000 && u && u!==4) || (hp<14 && u===5 && (dw||dm))) continue;
    const w=Math.floor((b.weapon+weapon+dw)*(1+(b.weaponPct+weaponPct)/100)+1e-7);
    const m=b.main+dm-(loss===175?350:0);
    const scale=6/((1+(b.avatarPct+pet+u)/100)*w);
    for (let baseBp=-60;baseBp<=132;baseBp+=2) {
      const mult=amp*(1+(pct+baseBp/100)/100);
      const inv=(ap:number)=>scale*(ap/mult-b.flat)**2-m;
      const upper=Math.min(hi,Math.ceil(inv(end))-1);
      for (let main=Math.max(min,Math.ceil(inv(lo)));main<=upper;main++) {
        const prior=v==null?max-65:Math.min(max,v-150);
        const clean=baseBp<0?baseBp+100:baseBp;
        const rarity=clean===108 && e.rosterLevel===400 ? 0 : priors.frequentBp.has(clean) ? 0 : priors.otherBp.has(clean) ? .36 : 1.45;
        const penalty=(partial ? 1.15:0)+(epsilon ? .35:0)+Math.abs(main-prior)/100+Math.abs(clean-50)/100+rarity+
          (dm===3000 ? .8:0)+(dw===2400 ? .65 : dw ? .3:0)+(u===5&&hp<14 ? .65:0)+
          (baseBp<0 && !withoutStat ? 1:0)+(pet!==1 && !sleeping ? .15:0)+
          (withoutStat ? .2:0)+(main>max ? .6:0)-(main===max ? .15:0);
        // The original ranking remains the fallback for no-bonus profiles.
        // A rarity prior learned from buffed characters is unreliable here.
        const conservative=Math.abs(main-(v==null ? max-90 : prior))/100+Math.abs(baseBp-50)/75+
          (dm===3000 ? .8:0)+(dw===2400 ? .65 : dw ? .2:0)+(u===5&&hp<14 ? .65:0)+(baseBp<0?2:0);
        values.push({main,baseBp,mainPct:sleeping?1:pet,statBonus:loss,penalty,conservative});
        // With no active stat buff the profile does not identify the pet tier.
        // Only admit a reduced tier if a sibling independently supports it.
        if (sleeping && baseBp>=40) {
          values.push({main,baseBp:baseBp-100,mainPct:.7,statBonus:loss,penalty:penalty+2,conservative:conservative+2});
        }
      }
    }
  }
  return values;
}

// Siblings vote for a neighborhood of main stats, not a single common attack %.
// The pool is a set of hypotheses, not a probability distribution.
export function resolveRoster(profiles: readonly ProfileEvidence[]) {
  const pools=profiles.map(e=>{
    const pool=candidates(e);
    // If restoring 160 has no plausible AP solution, consider a profile
    // where those stats were never allocated. Do not consult observed CP.
    if (e.missingStats===160 && !pool.some(c=>c.baseBp>=0 && c.baseBp<=102 && c.penalty<priors.normalLimit)) {
      for (const c of candidates({...e,missingStats:0},true)) {
        const net=100+c.baseBp;
        if (c.baseBp<0 && c.penalty<priors.noStatLimit && (net%10===4 || net%10===0)) pool.push(c);
      }
    }
    if (e.healthRate===7 && e.missingStats!==160) {
      const alt=candidates(e,false,true);
      if (!pool.length)pool.push(...alt);
      else if(profiles.length>1)pool.push(...alt.filter(c=>c.penalty<=2.4));
    }
    if (!pool.length)pool.push(...candidates(e,false,false,priors.displaySlack));
    return pool;
  });
  return pools.map((all,i)=>{
    const pool=all.filter(c=>c.statBonus!==160 || c.mainPct===1 ||
      pools.some((others,j)=>j!==i && others.some(o=>o.statBonus!==160 &&
        o.main===c.main && o.mainPct===c.mainPct && o.baseBp===c.baseBp)));
    if (profiles.length===1 && pool.length && profiles[i].missingStats===0) {
      const prior=pool.reduce((a,b)=>a.conservative<=b.conservative ? a:b);
      if (prior.mainPct===0) for (const c of pool) c.penalty=c.conservative;
    }
    function merit(c:Candidate) {
      let score=-c.penalty;
      for (const [j,others] of pools.entries()) {
        if (i===j) continue;
        let vote=0;
        for (const other of others) {
          const dh=Math.abs(c.main-other.main);
          const db=Math.abs(c.baseBp-other.baseBp);
          if (dh<=14) vote=Math.max(vote,8-.32*dh+(db===0?4:db<=20?1:0)+
            (dh===0 && db===0 && c.mainPct===other.mainPct ? 2:0)-.1*other.penalty);
        }
        score+=vote;
      }
      return score;
    }
    const ranked=pool.map(c=>({c,score:merit(c)})).sort((a,b)=>b.score-a.score);
    if (!ranked.length) return {estimate:null,states:[]};
    const chosen=ranked[0].c;
    const close=pool.filter(c=>c.baseBp===chosen.baseBp && c.mainPct===chosen.mainPct &&
      Math.abs(c.main-chosen.main)<=6 && merit(c)>=ranked[0].score-.12).sort((a,b)=>a.main-b.main);
    const strip=({main,baseBp,mainPct,statBonus}:Candidate)=>({main,baseBp,mainPct,statBonus});
    // Bound the prior only as a tie breaker. An AP-consistent state may exceed it.
    const near=mainPrior(profiles[i].rosterLevel);
    const center=close.find(c=>c.main===near) ?? close[Math.floor((close.length-1)/2)];
    // AP buffs can mimic a permanent main-stat bonus. Require independent
    // evidence from two siblings with identical additive stats and base BP.
    const reduced=pools.filter((others,j)=>j!==i && others.some(c=>
      c.main===center.main && c.baseBp===center.baseBp && c.mainPct===0));
    if (center.mainPct===1 && reduced.length>=2) {
      const aligned={...strip(center),mainPct:0};
      return {estimate:aligned,states:[...pool.map(strip),aligned]};
    }
    return {estimate:strip(center),states:pool.map(strip)};
  });
}
