import type { Role } from "./types";

export const cuts = [
  { grade: "고급", turns: 5, rerolls: 0 },
  { grade: "희귀", turns: 7, rerolls: 1 },
  { grade: "영웅", turns: 9, rerolls: 2 }
];
export const trialCount = 50000;
export const cutFee = 900;
export const gemKinds = [
  { names: ["안정", "침식"], base: 8, pool: ["공격력", "추가 피해", "아군 피해 강화", "낙인력"] },
  { names: ["견고", "왜곡"], base: 9, pool: ["공격력", "보스 피해", "아군 피해 강화", "아군 공격 강화"] },
  { names: ["불변", "붕괴"], base: 10, pool: ["추가 피해", "보스 피해", "낙인력", "아군 공격 강화"] }
];
export const useful = (role:Role, name:string) =>
  ["공격력","추가 피해","보스 피해"].includes(name) === (role==="dealer");

// Public processing table: mutually exclusive candidates, then a uniform 1-of-4 roll.
// https://lostark.game.onstove.com/Probability/젬%20가공,%20젬%20융합
const weights = [1165,440,175,45,300];
const increments = [1,2,3,4,-1];
const renameA=20, renameB=21, raise=22, lower=23, hold=24, extra=25;
type Pool = { actions: number[]; cumulative: number[]; total: number };
const pools = new Map<number,Pool>();

export function actionPool(values:number[], fee:number, last:boolean):Pool {
  let key = last ? 3 : fee;
  for (let i=0;i<4;i++) key = key*5+values[i]-1;
  const cached = pools.get(key);
  if (cached) return cached;
  const result:Pool = {actions:[],cumulative:[],total:0};
  function add(action:number, w:number) {
    result.actions.push(action);
    result.cumulative.push(result.total+=w);
  }
  for (let i=0;i<4;i++) {
    for (let j=0;j<5;j++) {
      const next = values[i]+increments[j];
      if (next>=1 && next<=5) add(i*5+j,weights[j]);
    }
  }
  add(renameA,325); add(renameB,325);
  if (!last && fee<2) add(raise,175);
  if (!last && fee>0) add(lower,175);
  add(hold,175);
  if (!last) { add(extra,250); add(extra+1,75); }
  pools.set(key,result);
  return result;
}

function draw(pool:Pool, random:()=>number) {
  const n = random()*pool.total;
  let lo=0, hi=pool.actions.length-1;
  while (lo<hi) {
    const mid=(lo+hi)>>>1;
    if (n<pool.cumulative[mid]) hi=mid;
    else lo=mid+1;
  }
  return pool.actions[lo];
}

export type CutGoal = {
  efficiency:number; points:number;
  // Negative infinity denotes a failed effect or power condition. Zero is valid for odds-only goals.
  gain:(points:number, first:number, second:number, a:number, b:number)=>number;
};
export type Sample = { n:number; hits:number; fee:number; gain:number; turns:number; histogram:Uint32Array };
const keyOf = (p:number, first:number, second:number, a:number, b:number) =>
  ((((p-1)*4+first)*4+second)*5+a-1)*5+b-1;

// Shortest optimistic number of actions to a successful state. Each level can
// jump straight up by at most 4; either name can switch to either unused name.
export function prepareGoal(goal: CutGoal) {
  const gains = new Float64Array(2000).fill(-Infinity);
  const distance = new Uint8Array(2000).fill(99);
  const queue:number[] = [];
  for (let p=goal.points;p<=5;p++) for (let i=0;i<4;i++) for (let j=0;j<4;j++) {
    if (i===j) continue;
    for (let a=1;a<=5;a++) for (let b=1;b<=5;b++) {
      const k=keyOf(p,i,j,a,b);
      const gain=goal.gain(p,i,j,a,b);
      if (!Number.isFinite(gain)) continue;
      gains[k]=gain;
      distance[k]=0;
      queue.push(k);
    }
  }
  for (let q=0;q<queue.length;q++) {
    const k=queue[q], next=distance[k]+1;
    const i=Math.floor(k/100)%4, j=Math.floor(k/25)%4;
    function visit(index:number) {
      if (distance[index]<=next) return;
      distance[index]=next;
      queue.push(index);
    }
    for (const stride of [400,5,1]) {
      const v=Math.floor(k/stride)%5;
      for (let t=0;t<=Math.min(4,v+1);t++) visit(k+(t-v)*stride);
    }
    for (let t=0;t<4;t++) {
      if (t!==i && t!==j) { visit(k+(t-i)*100); visit(k+(t-j)*25); }
    }
  }
  return { gains,distance,efficiency:goal.efficiency,points:goal.points,possible:!!queue.length };
}

export function sampler(goal:ReturnType<typeof prepareGoal>, cut:typeof cuts[number]) {
  let seed = 832713+cut.turns;
  function random() {
    seed^=seed<<13; seed^=seed>>>17; seed^=seed<<5;
    return (seed>>>0)/4294967296;
  }
  const v=[1,1,1,1], choices=[0,0,0,0];
  const sample: Sample = {n:0,hits:0,fee:0,gain:0,turns:0,histogram:new Uint32Array(2000)};
  const effort = (k:number,w:number) => goal.distance[k]+Number(w<goal.efficiency);
  // A reroll is a policy decision, not an official probability. Prefer options
  // that shorten the route, then partial progress towards will and points.
  function rating(id:number,k:number,first:number,second:number,current:number) {
    if (id<20) {
      const field=Math.floor(id/5), increment=increments[id%5];
      const next=effort(k+increment*[0,400,5,1][field],v[0]+(field===0?increment:0));
      if (next!==current) return 2*(current-next);
      const needed=field===0?goal.efficiency:field===1?goal.points:0;
      return v[field]<needed?increment*0.5:0;
    }
    if (id===renameA || id===renameB) {
      let value=0;
      for (let t=0;t<4;t++) if (t!==first && t!==second) {
        value+=current-effort(k+(id===renameA?(t-first)*100:(t-second)*25),v[0]);
      }
      return value;
    }
    return id===raise ? -0.5 : id===lower || id>=extra ? 0.5 : 0;
  }
  return (count:number) => {
    for (let run=0;run<count;run++) {
      v.fill(1);
      let first=Math.floor(random()*4), second=Math.floor(random()*3);
      if (second>=first) second++;
      let fee=1, rerolls=cut.rerolls;
      for (let left=cut.turns;left>0;left--) {
        const k=keyOf(v[1],first,second,v[2],v[3]);
        const min=effort(k,v[0]);
        if (left<cut.turns && min>left) break;
        const pool=actionPool(v,fee,left===1);
        for (;;) {
          let score=0;
          for (let slot=0;slot<4;slot++) {
            let action;
            do { action=draw(pool,random); } while ((slot>0 && action===choices[0]) || (slot>1 && action===choices[1]) || (slot>2 && action===choices[2]));
            choices[slot]=action;
            if (rerolls && left<cut.turns) score+=rating(action,k,first,second,min);
          }
          if (!rerolls || left===cut.turns || score>0 || (score===0 && rerolls<left)) break;
          rerolls--;
        }
        const action=choices[Math.floor(random()*4)];
        sample.turns++;
        sample.fee+=cutFee*fee;
        if (action<20) v[Math.floor(action/5)]+=increments[action%5];
        else if (action<=renameB) {
          let t;
          do { t=Math.floor(random()*4); } while (t===first || t===second);
          if (action===renameA) first=t; else second=t;
        } else if (action===raise) fee++;
        else if (action===lower) fee--;
        else if (action>=extra) rerolls+=action-extra+1;
        if (v[0]<goal.efficiency || v[1]<goal.points) continue;
        const result=keyOf(v[1],first,second,v[2],v[3]);
        const gain=goal.gains[result];
        if (Number.isFinite(gain)) {
          sample.histogram[result]++;
          sample.gain+=gain;
          sample.hits++;
          break;
        }
      }
    }
    sample.n+=count;
    return {...sample};
  };
}

export function outcome(s:Sample, price:number | null) {
  // Renewal cost includes every failed gem and its actual (possibly reduced) fees.
  return {
    chance:s.hits/s.n, perGem:s.fee/s.n, attempts:s.hits ? s.n/s.hits : null,
    gain:s.hits ? s.gain/s.hits : null,
    gold:s.hits && price!==null ? Math.round((s.fee+price*s.n)/s.hits) : null
  };
}
