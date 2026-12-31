import { polishFactor, polishPool } from "./polish";
import type { Profile } from "./types";

/** Average amounts by effect name, as fractions of a line. */
export type Amounts = { name: string; value: number }[];
export type TunedLine = {
  /** 1 to 5. */
  line: number;
  /** What a change that helps gives on average, and how many 조율석 it takes. */
  gain: number; stones: number;
  /** The new effect on average, with the old one taken off. */
  change: Amounts;
};

const plain = (name: string) => name.replace(/\s/g, "");

/** What each opened line of an ancient item gives on average when it is changed until it is better than now, the most
 * for a 조율석 first. A 번뜩임 comes with 5% and stays, so every later effect has its highest amount. The first effect of the
 * list cannot be changed any more once it has one. */
export function tunedLines(p: Profile, id: number): TunedLine[] {
  const gear = p.gear.find(g => g.id === id);
  if (gear?.grade !== "고대") return [];
  return (gear.polished ?? []).slice(0, gear.polish).flatMap((old, i): TunedLine[] => {
    const line = i + 1, pool = polishPool(id, line, p.role === "support");
    const at = pool.findIndex(o => plain(o.name) === plain(old.name)), flashing = at >= 0 && pool[at].flash === old.value;
    const power = polishFactor(p, old);
    if (flashing && at === 0 || power({ name: pool[0].name, value: pool[0].flash }) === null) return [];
    const gain = (name: string, value: number) => power({ name, value }) ?? 0;
    // One change in each state: the chance to keep the outcome, what it gives, and the effects it brings.
    const once = (flash: boolean) => {
      let chance = 0, sum = 0;
      const amounts = pool.map(() => 0);
      pool.forEach((o, k) => {
        for (const value of flash ? [o.flash] : o.values) {
          const share = o.chance / (flash ? 1 : o.values.length), g = gain(o.name, value);
          if (g <= .005) continue;
          chance += share; sum += share * g; amounts[k] += share * value;
        }
      });
      return { chance, sum, amounts };
    };
    const flash = once(true), normal = once(false);
    if (!flash.chance) return [];
    // Without 번뜩임 a change is kept, turns to 번뜩임, or is repeated.
    const lucky = .05, start = flashing ? 0 : 1 / (.95 * normal.chance + lucky), turned = flashing ? 1 : start * lucky;
    const kept = start * .95, later = turned / flash.chance;
    // The change that brings 번뜩임 is itself the first draw of that state.
    const stones = flashing ? later : start + later - turned;
    return [{
      line, stones, gain: kept * normal.sum + later * flash.sum,
      change: [...pool.map((o, k) => ({ name: plain(o.name), value: kept * normal.amounts[k] + later * flash.amounts[k] })).filter(o => o.value),
        { name: plain(old.name), value: -old.value }]
    }];
  }).sort((a, b) => b.gain / b.stones - a.gain / a.stones);
}

/** The effects a new line brings on average, for stages that open one. */
export function openedLine(id: number, line: number, support: boolean): Amounts {
  return polishPool(id, line, support).map(o => ({ name: plain(o.name),
    value: o.chance * (.95 * o.values.reduce((a, b) => a + b, 0) / o.values.length + .05 * o.flash) }));
}

const known = new WeakMap<Profile, Map<number, TunedLine[]>>();
export function tuningOf(p: Profile, id: number) {
  const items = known.get(p) ?? new Map<number, TunedLine[]>();
  known.set(p, items);
  if (!items.has(id)) items.set(id, tunedLines(p, id));
  return items.get(id)!;
}
