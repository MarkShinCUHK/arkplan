import type { Effect } from "./infusion";
import type { Role } from "./types";

export const amplification = {
  weapon: [0,70,141,214,288,364,442,521,601,683,767,852,939,1028,1118,1211,1328,1449,1573,1700,1830,1990,2155,2324,2499,2679],
  armor: [0,22,45,69,94,120,146,173,200,227,255,283,312,342,373,405,443,483,524,566,609,662,717,774,832,892]
};
export const phase = {
  normal: [0,0,.08,.16,.23,.31,.39,.47,.54,.62,.7,.78],
  relic: [0,0,.23,.47,.7,.93,1.16,1.4,1.63,1.86,2.09,2.33]
};

// Phase 1 tooltip values from Loavesting and public armories. Only the
// modeled stats are included. Unequipped rolls use the community 15% step.
const base = {
  accessory: [[.11,.15,.18,.37,.50], [.08,.11,.14,.37,.50], [170,230,280,570,1080], [850,1130,1410,2830,5670]],
  relic: [[.33,.45,.56,1.11,1.50], [.24,.32,.40,1.11,1.50], [520,690,860,1730,3250], [2550,3400,4250,8500,17000]],
  accessorySupport: [[.04,.05,.06,.12,.17], [.03,.04,.05,.12,.17]],
  relicSupport: [[.11,.15,.18,.37,.50], [.08,.11,.14,.37,.50]]
};

export function effectValue(effect: Effect, level: number, relic: boolean, role: Role) {
  const table = role === "support" ? relic ? base.relicSupport : base.accessorySupport :
    relic ? base.relic : base.accessory;
  const val = table[effect.kind]?.[effect.grade];
  if (!level || val === undefined) return 0;
  const scale = effect.kind < 2 ? 100 : 1;
  return Math.floor(val * (1 + .15 * (level-1)) * scale + 1e-6) / scale;
}
