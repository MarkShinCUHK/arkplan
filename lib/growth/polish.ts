import { projectPolish } from "./projection";
import { dealer, polishLine } from "./dealer";
import { isRelic, isWeapon, type Profile } from "./types";

// Official T4 table: probability, low, high, permanent flash. Percentages
// use hundredths of one percentage point so boundary flooring is exact.
type Range = [string, number, number, number, number, boolean?];
export function polishPool(id: number, line: number, support: boolean) {
  const large = isWeapon(id) || isRelic(id);
  const accessory = (id >= 6 && id <= 10) || id === 26 || isRelic(id);
  const special = line === 3 || line === 5;
  const unique = accessory ? (support ? "성흔" : "숙련도") : (support ? "가호" : "극대화");
  const pool: Range[] = special ? [
    large ? [unique,5,15,30,45] : [unique,5,5,10,15],
    large ? ["무기 공격력",8,40,80,120,true] : ["무기 공격력",8,13,26,40,true],
    large ? ["기본 공격력",12,600,1200,1800] : ["기본 공격력",12,200,400,600],
    large ? ["최대 마나",25,19,48,72] : ["최대 마나",25,6,16,24],
    large ? ["최대 생명력",25,1000,2000,3000] : ["최대 생명력",25,330,660,1000],
    large ? ["무력화 피해",25,33,67,100,true] : ["무력화 피해",25,11,22,33,true]
  ] : [
    large ? ["무기 공격력",5,30,60,90,true] : ["무기 공격력",5,10,20,30,true],
    large ? ["기본 공격력",8,600,1200,1800] : ["기본 공격력",8,200,400,600],
    large ? ["힘/민첩/지능",12,3900,7800,11700] : ["힘/민첩/지능",12,1300,2600,3900],
    large ? ["최대 마나",25,9,24,36] : ["최대 마나",25,3,8,12],
    large ? ["최대 생명력",25,500,1000,1500] : ["최대 생명력",25,160,330,500],
    large ? ["무력화 피해",25,17,33,50,true] : ["무력화 피해",25,5,11,17,true]
  ];
  return pool.map(([name, pct, low, high, flash, percent]) => {
    const scale = percent ? 100 : 1;
    const values = Array.from({length: 6}, (_,i) => Math.floor(low + (high-low)*i/5) / scale);
    return { name, chance: pct / 100, values, flash: flash / scale, suffix: percent ? "%" : "" };
  });
}

export function polishGroup(slot: number) {
  return isWeapon(slot) ? "무기" : isRelic(slot) ? "보구" : slot <= 5 || slot === 36 ? "방어구" : "장신구";
}

export type PolishEffect = { name: string; value: number };
const canonical = (name: string) => name.replace(/\s/g, "");
export function polishFactor(p: Profile, old?: PolishEffect) {
  const apply=projectPolish(p,old && polishLine(old));
  if (apply) return (effect:PolishEffect)=>apply(polishLine(effect));
  if (p.role !== "dealer") return () => null;
  const engine=dealer(p);
  const known = (e:PolishEffect)=>["무기공격력","기본공격력","힘/민첩/지능","극대화","숙련도"].includes(canonical(e.name));
  return (effect:PolishEffect) => known(effect) && (!old || known(old)) ?
    engine.polish(polishLine(effect),old && polishLine(old)) : null;
}

export function firstPolish(p: Profile, pool: ReturnType<typeof polishPool>) {
  const factor = polishFactor(p);
  let coverage = 0, knownGain = 0;
  for (const effect of pool) {
    const flash = factor({name:effect.name, value:effect.flash});
    if (flash === null) continue;
    const ordinary = effect.values.map(value=>factor({name:effect.name, value})!);
    const mean = ordinary.reduce((a,b)=>a+b,0)/ordinary.length;
    coverage += effect.chance;
    knownGain += effect.chance * (.95 * mean + .05 * flash);
  }
  return {coverage, knownGain};
}

// Two transient states: ordinary and permanently flashing. Stop on success
// or a locked top effect. The first line opening does not consume a stone.
export function polishOdds(chance: number, ordinaryShare: number, top: boolean,
  flashing: boolean, opening: boolean, stock: number) {
  const lock = top ? 0 : .05;
  const finish = chance + lock;
  const normal = .95 * chance * ordinaryShare;
  const leave = normal + .05;
  const success = top ? 1 : flashing ? chance / finish : (normal + .05 * chance / finish) / leave;
  const draws = flashing ? 1 / finish : (1 + .05 * (1-finish) / finish) / leave;
  const attempts = Math.max(0, Math.floor(stock)) + Number(opening);
  const a = 1 - leave, b = 1 - finish;
  // P(still flashing after n) is a finite geometric convolution.
  const stillNormal = flashing ? 0 : a ** attempts;
  const stillFlash = flashing ? b ** attempts : .05 * b * (Math.abs(a-b) < 1e-12
    ? attempts * a ** (attempts-1) : (a ** attempts - b ** attempts) / (a-b));
  const within = Math.min(success,Math.max(0, success * (1-stillNormal) - stillFlash * chance / finish));
  const first = flashing ? chance : normal + .05 * chance;
  const ordinaryFinish = flashing ? 0 : normal / leave;
  return { first, success, within, stones: draws - Number(opening), ordinaryFinish };
}
