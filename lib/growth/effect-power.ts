import { gradeRates, matches, typeRates, type Effect, type Roll, type OptionRule } from "./infusion";
import { baseStacks } from "./power";
import { projectRoll } from "./projection";
import { dealer } from "./dealer";
import { effectValue, phase } from "./gear-values";
export { effectValue } from "./gear-values";
import { isRelic, type Profile } from "./types";

export function infusionPower(p: Profile, slot: number) {
  const gear = p.gear.find(g => g.id === slot);
  if (!gear || p.gear.some(g => g.phase > 0 && g.effects?.length !== 3)) return null;
  const roll=projectRoll(p,slot);
  if (roll) return roll;
  if (p.role==="dealer") {
    const engine=dealer(p);
    return (next:Roll)=>engine.roll(slot,next);
  }
  const totals = [0, 0, 0, p.gear.reduce((n, g) => n + g.main, 0)];
  const equipped = [0,0,0,0];

  for (const g of p.gear) {
    g.effects?.forEach((e,i) => {
      if (e.kind > 1) return;
      const value = g.effectValues?.[i] ?? effectValue(e, g.phase, isRelic(g.id), p.role);
      totals[e.kind] += value;
      if (g.id === slot) equipped[e.kind] += value;
    });
  }
  const table = isRelic(slot) ? phase.relic : phase.normal;
  const stack = baseStacks(p).phase;
  return (next: Roll) => {
    if (next.phase === gear.phase && next.effects.length === (gear.effects?.length ?? 0) &&
        matches(next.effects,gear.effects ?? []) && matches(gear.effects ?? [],next.effects)) return 0;
    const delta = equipped.map(v => -v);
    next.effects.forEach(e => {
      if (e.kind >= 0 && e.kind <= 3) delta[e.kind] += effectValue(e, next.phase, isRelic(slot), p.role);
    });
    const ratio = (1 + 100 * (table[next.phase] - table[gear.phase]) / stack)
      * (1 + delta[0] / (100 + totals[0])) ** 3.639
      * (1 + delta[1] / (100 + totals[1])) ** 2.7;
    return Math.round(p.power * (ratio - 1) * 100) / 100;
  };
}

const variants = typeRates.flatMap((weight,kind) => gradeRates.map((rate,grade) =>
  ({kind,grade,probability:weight*rate})));

// Enumerate the 7,770 unordered triples, restoring the multiplicity of
// ordered draws. Unspecified lines are new draws, not retained affixes.
export function conditionalGain(power: NonNullable<ReturnType<typeof infusionPower>>,
  stage: number, goal: Effect[], rule?: OptionRule) {
  let success = 0, gain = 0, down = 0;
  for (let a=0; a<variants.length; a++) {
    for (let b=a; b<variants.length; b++) {
      for (let c=b; c<variants.length; c++) {
        const effects = [variants[a],variants[b],variants[c]];
        if (!(rule ? rule.accepts(effects) : matches(effects,goal))) continue;
        const multiplicity = a === c ? 1 : a === b || b === c ? 3 : 6;
        const chance = effects.reduce((product,v)=>product*v.probability,multiplicity);
        const delta = power({phase:Math.max(1,stage),effects});
        success += chance;
        gain += delta * chance;
        if (delta < 0) down += chance;
      }
    }
  }
  return { gain: gain / success, loss: down / success, chance: success };
}
