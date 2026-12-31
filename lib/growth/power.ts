import { Engraving, isRelic, isWeapon, Kind, Profile, Role, slots, Upgrade } from "./types";

import { coreSteps, currentCoreStep, dealer as dealerEngine, engravingPercent } from "./dealer";
import { projectPlan, scoreModel } from "./projection";
import { amplification, phase } from "./gear-values";
import { lastPhase, optionsOf } from "./options";
import { polishAt, polishEnd } from "./polish-stages";
import { infusionStage } from "./stages";
import { tuningOf } from "./tune";

// Kept for the legacy audit script and support model, not the live dealer calculation.
export const gem = {
  dealer: [0,.78,1.33,1.89,2.45,3.01,3.57,4,4.62,5.27,5.9,6.5,6.87],
  support: [0,.97,1.5,2.03,2.57,3.1,3.63,4.17,4.7,5.24,5.78,6.32,6.87]
};

// 기본 효과, 유물 4단계 효과, 슬롯 계수의 상한 기준값 (%).
const dealer: Record<string, [number, number, number]> = {
  "원한": [18,21,27], "아드레날린": [15.2,19.4,25.1], "돌격대장": [16,19.2,25.2],
  "질량 증가": [16,19,25], "결투의 대가": [15.3,18.1,23.5], "기습의 대가": [15.3,18.1,23.5],
  "예리한 둔기": [14.39,17.36,22.95], "달인의 저력": [14,17,23], "속전속결": [14.4,16.8,21.6],
  "슈퍼 차지": [14.4,16.8,21.6], "에테르 포식자": [12.6,16.2,22.2], "마나 효율 증가": [13,16,22],
  "약자 무시": [9.9,13.2,18], "정밀 단도": [10.6,12.7,16.9], "추진력": [9.8,11.9,16.1],
  "마나의 흐름": [7.53,11.11,11.11], "시선 집중": [7.5,9,11.4], "부러진 뼈": [7.4,8.4,10],
  "실드관통": [4.6,5.4,7], "구슬동자": [4,4.64,5.6], "승부사": [1.68,2.1,2.7],
  "분쇄의 주먹": [1.3,1.6,1.9], "저주받은 인형": [14,17,23], "타격의 대가": [14,17,23],
  "바리케이드": [14,17,23], "안정된 상태": [14,17,23]
};
const supportSlots: Record<string, number> = {
  "각성": .0302, "구슬동자": .0189, "마나의 흐름": .0418, "전문의": .0355
};
const supportBooks: Record<string, [number, number]> = {
  "각성": [26,30], "구슬동자": [24,27.84], "마나의 흐름": [14,20]
};

export function engravingFactor({ name, slot, book }: Engraving, role: Role) {
  if (role === "support") {
    const [base, max] = supportBooks[name] ?? [0,0];
    return (100 + base + (max - base) * book / 4) * Math.exp((supportSlots[name] ?? 0) * slot / 7);
  }
  const [base, max, cap] = dealer[name] ?? [0,0,0];
  return 100 + base + (max - base) * book / 4 + (cap - max) * slot / 8;
}

/** Whether the lines of an infusion count in the estimate, so a plan can ask for better ones. */
export const drawsLines = (p: Profile) => p.role === "dealer" || !!scoreModel(p);

export function candidates(p: Profile, replaceBound = false): Upgrade[] {
  const rows: Upgrade[] = [];
  const current = scoreModel(p);
  function add(kind: Kind, index: number, name: string, icon: string, from: number, max: number, grade?: string, stages?: number[]) {
    const min = stages ? stages[0] : from + 1;
    if (!Number.isInteger(from) || from < 0 || !(min <= max)) return;
    rows.push({ id: kind + "-" + index, kind, index, name, icon, grade, from, min, max, ...stages && { stages }, to: min });
  }
  for (const g of p.gear) {
    const name = slots[g.id];
    if (g.grade === "에스더") continue;
    add("polish", g.id, name, g.icon, g.polish, polishEnd(g), g.grade);
    if (g.grade === "고대") add("tune", g.id, name, g.icon, 0, tuningOf(p, g.id).length, g.grade);
    if (g.id <= 5 || g.id === 34 || g.id === 36) {
      add("refine", g.id, name, g.icon, g.refine, 25, g.grade);
    } else {
      // The older estimate for supports knows nothing of the lines, so there it is the phases alone.
      const stages = drawsLines(p) ? optionsOf(p, g.id)?.stages : undefined;
      add("phase", g.id, name, g.icon, g.phase, stages ? stages.at(-1) ?? 0 : lastPhase, g.grade, stages);
    }
  }
  p.engravings.forEach((e, i) => {
    for (const kind of ["slot", "book"] as const) {
      const next = { ...e, [kind]: e[kind] + 1 };
      if (current || (p.role==="dealer" ? engravingPercent(e.name,e.book,e.slot)>0 :
          engravingFactor(next, p.role) > engravingFactor(e, p.role))) {
        const icon = kind === "slot" ? "15_86" : "9_25";
        add(kind, i, e.name, "https://cdn-lostark.game.onstove.com/efui_iconatlas/use/use_" + icon + ".png",
          e[kind], kind === "slot" ? 7 : 4, kind === "book" ? "유물" : undefined);
      }
    }
  });
  const unused = p.rosterSlots?.filter(l=>l===0).length ?? 0;
  const bound = p.gems.filter(g=>g.source==="character").length;
  for (const g of p.gems) {
    if (p.gemsIncomplete || !Number.isInteger(g.level) || g.level < 1 || g.level > 12) continue;
    if (g.source === "character" && (!replaceBound || unused < bound)) continue;
    add("gem", g.id, g.level + "레벨 보석", g.icon, g.level, 12);
  }
  if (p.role === "dealer" || current) {
    const cores = p.combat?.arkGrid?.cores ?? [];
    cores.forEach((core, i) => {
      if (core.isActive === false) return;
      const steps = coreSteps(core.name);
      const from = currentCoreStep(core.name, core.grade ?? "", core.point ?? 0);
      if (steps.length > 0 && from >= 0 && from < steps.length - 1) {
        add("core", i, core.name.replace(/\s*코어\s*:\s*/, " · "), "", from, steps.length - 1);
      }
    });
    if (p.avatarSlots?.length === 4) {
      p.avatarSlots.forEach((a, i) => {
        const from = Math.round(a.pct);
        if (from >= 0 && from < 2) {
          add("avatar", i, a.slot + " 아바타", "", from, 2);
        }
      });
    } else {
      const avatar = Math.round(p.combat?.avatarMainStatPct ?? 0);
      if (avatar >= 0 && avatar < 8) {
        add("avatar", 0, "아바타 주스탯 %", "", avatar, 8);
      }
    }
  }
  // Inactive engravings differ by role. Exclude them and unsupported core targets.
  return !current ? rows : rows.filter(row=>{
    if (row.kind!=="book" && row.kind!=="slot" && row.kind!=="core") return true;
    if (row.kind==="core") {
      for (let to=row.min;to<=row.max;to++) {
        if (!projectPlan(p,[{...row,to}])) { row.max=to-1; break; }
      }
      if (row.max<row.min) return false;
    }
    return (projectPlan(p,[{...row,to:row.max}])?.gain??0)>0;
  });
}

// Refinement and infusion stack across pieces before applying their multiplier.
// Integer units keep equivalent paths identical when pruning the search.
export function stackPoints(p: Profile, row: Upgrade) {
  const item = p.gear.find(g => g.id === row.index)!;
  if (row.kind === "refine") {
    const table = isWeapon(row.index) ? amplification.weapon : amplification.armor;
    return table[row.to] - item.amplification;
  }
  const table = isRelic(row.index) ? phase.relic : phase.normal;
  return Math.round(100 * (table[infusionStage(row.to).phase] - table[item.phase]));
}

export function baseStacks(p: Profile) {
  let refine = 10000, infusion = 10000;
  for (const g of p.gear) {
    refine += g.amplification;
    const pct = isRelic(g.id) ? phase.relic : phase.normal;
    infusion += Math.round(100 * pct[g.phase]);
  }
  return { refine, phase: infusion };
}

export function stackMultiplier(role: Role, kind: "refine" | "phase", base: number, extra: number) {
  const ratio = 1 + extra / base;
  return kind === "phase" ? ratio : ratio ** (role === "support" ? .974 : .8111);
}

// Apply a plan to one baseline. Changes sharing a stat or engraving must be
// aggregated before taking ratios. All unchanged multipliers cancel.
export function estimate(p: Profile, plan: Upgrade[]) {
  const score=projectPlan(p,plan);
  if (score) return score;
  if (p.role==="dealer") {
    const engine=dealerEngine(p);
    return engine.compare(engine.change(plan));
  }
  const target = new Map(plan.map(row => [row.id, row]));
  let attack = 0, main = 0, addAttack = 0, addMain = 0;
  const base = baseStacks(p);
  let addAmp = 0, addPercent = 0;
  for (const row of target.values()) {
    if (row.kind === "refine") addAmp += stackPoints(p, row);
    if (row.kind === "phase") addPercent += stackPoints(p, row);
  }
  let levels = 0;
  for (const g of p.gear) {
    attack += g.attack;
    main += g.main;
    const steps = (polishAt(g, target.get("polish-" + g.id)?.to ?? g.polish).level - g.level) / 5;
    // Observed T4 base stats scale by 15% per 25 item levels.
    const scale = 1.15 ** (steps / 5);
    addAttack += Math.round(g.attack * scale) - g.attack;
    addMain += Math.round(g.main * scale) - g.main;
    levels += steps * 5;
  }
  let ratio = Math.sqrt((1 + addAttack / attack) * (1 + addMain / main));
  ratio *= stackMultiplier(p.role, "refine", base.refine, addAmp);
  ratio *= stackMultiplier(p.role, "phase", base.phase, addPercent);
  p.engravings.forEach((e, i) => {
    const next = { ...e, slot: target.get("slot-" + i)?.to ?? e.slot, book: target.get("book-" + i)?.to ?? e.book };
    ratio *= engravingFactor(next, p.role) / engravingFactor(e, p.role);
  });
  const table = gem[p.role];
  for (const g of p.gems) {
    const to = target.get("gem-" + g.id)?.to;
    if (to !== undefined) ratio *= (100 + table[to]) / (100 + table[g.level]);
  }
  const gain = Math.round(p.power * (ratio - 1) * 100) / 100;
  const level = Math.floor((p.gear.reduce((sum, g) => sum + g.level, 0) + levels) * 100 / p.gear.length) / 100;
  return { power: Math.round((p.power + gain) * 100) / 100, gain, percent: (ratio - 1) * 100, level: levels ? level : p.level };
}
