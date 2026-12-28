import type { Comparison } from "./cost";
import { scoreModel } from "./projection";
import { dealer } from "./dealer";
import { gemName, goalFor, gridId, readCore, requirement, type GridSelection } from "./grid-gems";
import { cuts, gemKinds, outcome, sampler, trialCount, useful } from "./grid-roll";
import type { Market, Profile } from "./types";

export type Criteria = Pick<GridSelection,"next"|"minLevel"|"line"|"minPower">;
export const pheons = [3,6,12];
export type GridOption = {
  selection:GridSelection; grade:number; scored:boolean; coreGain:number; least:number;
  goodLevels:number; noGood:number; loss:number; hits:number; trials:number;
  oneFour:number; oneFive:number;
} & ReturnType<typeof outcome>;
export type Prices = {manual:Record<string,string>; pheon:string};

export function gridOptions(profile:Profile, criteria:Criteria) {
  const choices:GridSelection[]=[];
  profile.grid?.cores.forEach((core,i)=>{
    const r=readCore(core);
    if (!r.valid || (criteria.next && !r.next)) return;
    core.slots.forEach((gem,slot)=>{
      if (!gem && (!criteria.next || slot!==r.count)) return;
      gemKinds.forEach((_,type)=>{
        const s={...criteria,core:i,slot,type};
        if (!requirement(profile,s).error) choices.push(s);
      });
    });
  });
  return choices;
}

// Success masks with the same will and point targets have identical stopping
// and reroll decisions. Reuse the sample distribution, never the power values.
export function* compareGrid(profile:Profile, choices:GridSelection[], trials=trialCount) {
  const samples=new Map<string,ReturnType<ReturnType<typeof sampler>>[]>();
  const results:GridOption[]=[];
  let done=0;
  for (const selection of choices) {
    const {goal,coreGain,scored,error}=goalFor(profile,selection);
    if (goal && coreGain && !error) {
      const key=goal.efficiency+":"+goal.points+":"+goal.distance.join(",");
      let hist=samples.get(key);
      if (!hist) {
        hist=[];
        for (const cut of cuts) {
          const simulate=sampler(goal,cut);
          for (let n=0;n<trials;n+=2000) {
            const sample=simulate(Math.min(trials-n,2000));
            if (sample.n===trials) hist.push(sample);
            yield {done,results};
          }
        }
        samples.set(key,hist);
      }
      const pool=gemKinds[selection.type].pool;
      hist.forEach((sample,grade)=>{
        let gain=0,core=0,goodLevels=0,noGood=0,loss=0,least=Infinity;
        let oneFour=0,oneFive=0;
        sample.histogram.forEach((n,k)=>{
          if (!n) return;
          const a=useful(profile.role,pool[Math.floor(k/100)%4]) ? Math.floor(k/5)%5+1 : 0;
          const b=useful(profile.role,pool[Math.floor(k/25)%4]) ? k%5+1 : 0;
          goodLevels+=n*(a+b);
          if (!a && !b) noGood+=n;
          if (Math.max(a,b)>=4) oneFour+=n;
          if (Math.max(a,b)===5) oneFive+=n;
          core+=n*coreGain[Math.floor(k/400)+1];
          gain+=n*goal.gains[k];
          if (goal.gains[k]<0) loss+=n;
          least=Math.min(least,goal.gains[k]);
        });
        const count=sample.hits || 1;
        results.push({selection,grade,scored,hits:sample.hits,trials,
          oneFour:oneFour/count,oneFive:oneFive/count,
          ...outcome({...sample,gain},null),coreGain:core/count,least,goodLevels:goodLevels/count,noGood:noGood/count,loss:loss/count});
      });
    }
    done++;
    yield {done,results};
  }
  return results;
}

export function priceOf(profile:Profile, market:Market, prices:Prices, s:GridSelection, grade:number) {
  const name=cuts[grade].grade+" "+gemName(profile.grid!.cores[s.core],s.type);
  const override=prices.manual[name];
  const price=override!==undefined && override!=="" ? Number(override) : market.gridPrices?.[name]??null;
  const count=price===0 ? 0 : pheons[grade];
  return {name,price,count,unit:price===null ? null : price+count*Number(prices.pheon)};
}

export function priced(p:Profile,market:Market,prices:Prices,r:GridOption) {
  const price=priceOf(p,market,prices,r.selection,r.grade);
  const gold=price.unit!==null && r.attempts ? Math.round((r.perGem+price.unit)*r.attempts) : null;
  const efficiency=gold!==null && r.gain && r.gain>0 ? gold/r.gain : null;
  return {...r,...price,gold,efficiency};
}

export type Priced=ReturnType<typeof priced>;
export function asPlan(p:Profile,result:Priced):Comparison | undefined {
  if (!result.scored || !result.gain || result.gain<=0 || !result.gold || result.hits<20) return;
  const {selection:s,gold,efficiency}=result;
  const {c,goal,old}=requirement(p,s);
  const model=scoreModel(p);
  const variable=model ? model.before.raw-model.build.fixed : p.power-(dealer(p).before.breakdown.orbFlatCombatPower??0);
  const ratio=1+result.gain/variable;
  if (!Number.isFinite(ratio) || ratio<=1) return;
  const name=c.name.split(" 코어")[0]+" "+(s.slot+1)+"번 · "+cuts[result.grade].grade+" "+gemKinds[s.type].names[c.name.startsWith("혼돈")?1:0];
  return {id:gridId,kind:"core",index:s.core,from:0,to:1,min:1,max:1,name,icon:old?.icon??"",
    gain:result.gain,percent:result.gain/p.power*100,power:p.power+result.gain,level:p.level,
    gridSwap:{ratio,goal,grade:cuts[result.grade].grade,slot:s.slot,pheons:result.count*result.attempts!},
    detail:name+" · 성공 시 평균",gold,value:gold,manual:false,efficiency};
}
