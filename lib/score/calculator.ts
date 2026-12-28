// Generated from lostark-score 05d983a6d671ee7ca8489f3b1c307b110180038f by scripts/sync-score.mjs
import { DEFAULT_COEFFICIENTS } from './defaultCoeffs';
import type {
  CalculationResult,
  CalibrationState,
  CoefficientTable,
  CombatPowerInput,
  DiffResult,
  EquipmentSlotSpec,
  FinalDisplayRounding,
  GearStatTable,
  OptionEffect,
  PoolMode,
  UpgradePatch,
} from './types';

const SCALE_POW = 18;
const UNIT_CENTS_DIV = 10n ** 16n; // 10^18 / 10^2 = 10^16
const HALF_CENTS_DIV = UNIT_CENTS_DIV / 2n;

function toScaledBigInt18(val: number): { negative: boolean; mag: bigint } {
  if (!Number.isFinite(val) || val === 0) {
    return { negative: false, mag: 0n };
  }
  const negative = val < 0;
  const s = Math.abs(val).toPrecision(12);
  const [mantissa, expPart] = s.split(/[eE]/);
  const exp = expPart ? parseInt(expPart, 10) : 0;
  const dotIdx = mantissa.indexOf('.');
  const digits = dotIdx === -1 ? mantissa : mantissa.slice(0, dotIdx) + mantissa.slice(dotIdx + 1);
  const fracLen = dotIdx === -1 ? 0 : mantissa.length - dotIdx - 1;
  const shift = SCALE_POW + exp - fracLen;
  let mag = BigInt(digits);
  if (shift >= 0) {
    mag *= 10n ** BigInt(shift);
  } else {
    mag /= 10n ** BigInt(-shift);
  }
  return { negative, mag };
}

export function roundHalfUp2(val: number): number {
  const { negative, mag } = toScaledBigInt18(val);
  let q = mag / UNIT_CENTS_DIV;
  const rem = mag % UNIT_CENTS_DIV;
  if (rem >= HALF_CENTS_DIV) {
    q += 1n;
  }
  const signed = negative ? -Number(q) : Number(q);
  return signed / 100;
}

export function floor2(val: number): number {
  const { negative, mag } = toScaledBigInt18(val);
  let q = mag / UNIT_CENTS_DIV;
  const rem = mag % UNIT_CENTS_DIV;
  if (negative && rem > 0n) {
    q += 1n;
  }
  const signed = negative ? -Number(q) : Number(q);
  return signed / 100;
}

function applyFinalRounding(val: number, mode: FinalDisplayRounding): number {
  if (mode === 'round_half_up_2') return roundHalfUp2(val);
  if (mode === 'floor_2') return floor2(val);
  return val;
}

function lookupLevelMultiplier(level: number, table: Record<string, number>): number {
  const keys = Object.keys(table);
  if (keys.length === 0) return 1.0;
  if (Object.prototype.hasOwnProperty.call(table, String(level))) {
    return table[String(level)];
  }
  const sorted = keys.map((k) => Number(k)).sort((a, b) => a - b);
  let chosen = 1.0;
  for (const k of sorted) {
    if (level >= k) {
      chosen = table[String(k)];
    }
  }
  return chosen;
}

function sumWeightedEffects(
  effects: OptionEffect[] | undefined,
  weights: Record<string, number>,
  poolMode: PoolMode | 'multiplicative_by_name' = 'additive',
): number {
  if (!effects || effects.length === 0) return 1.0;
  if (poolMode === 'multiplicative_by_name') {
    const grouped: Record<string, number> = {};
    for (const eff of effects) {
      const w = weights[eff.name] ?? 0.0;
      if (w !== 0.0) {
        grouped[eff.name] = (grouped[eff.name] ?? 0.0) + eff.value * w;
      }
    }
    let mult = 1.0;
    for (const totalPct of Object.values(grouped)) {
      mult *= 1.0 + totalPct / 100.0;
    }
    return mult;
  }
  if (poolMode === 'multiplicative') {
    let mult = 1.0;
    for (const eff of effects) {
      const w = weights[eff.name] ?? 0.0;
      if (w !== 0.0) {
        mult *= 1.0 + (eff.value * w) / 100.0;
      }
    }
    return mult;
  }
  let bonusPct = 0.0;
  for (const eff of effects) {
    const w = weights[eff.name] ?? 0.0;
    if (w !== 0.0) {
      bonusPct += eff.value * w;
    }
  }
  return 1.0 + bonusPct / 100.0;
}

function computeMagicInfusionMult(
  slots: EquipmentSlotSpec[],
  cfg: CoefficientTable['magicInfusion'],
): number {
  let bonusPct = 0.0;
  let bossBonusPct = 0.0;
  const bossRatio = cfg.skillPowerBossBonusRatio ?? 0.0;
  for (const slot of slots) {
    const effects = slot.magicInfusions ?? [];
    let slotSkillPowerPct = 0.0;
    for (const eff of effects) {
      const w = cfg.effectWeights[eff.name] ?? 0.0;
      if (w !== 0.0) {
        bonusPct += eff.value * w;
      }
      if (eff.name === '스킬 위력' && (eff.isPercent ?? true)) {
        slotSkillPowerPct += eff.value;
      }
    }
    if (bossRatio > 0.0 && slotSkillPowerPct > 0.0) {
      bossBonusPct += floor2(slotSkillPowerPct * bossRatio);
    }
  }
  return 1.0 + (bonusPct + bossBonusPct) / 100.0;
}

function lookupCoreBonusPct(
  name: string,
  grade: string,
  point: number,
  table: Record<string, Record<string, number>>,
  byType?: Record<string, Record<string, Record<string, number>>>,
): number {
  let gradeMap: Record<string, number> | undefined;
  if (byType) {
    let bestKey = '';
    for (const key of Object.keys(byType)) {
      if (name.includes(key) && key.length > bestKey.length) {
        bestKey = key;
      }
    }
    if (bestKey) {
      gradeMap = byType[bestKey][grade];
      if (!gradeMap) return 0.0;
    }
  }
  if (!gradeMap) {
    gradeMap = table[grade];
  }
  if (!gradeMap) return 0.0;
  if (Object.prototype.hasOwnProperty.call(gradeMap, String(point))) {
    return gradeMap[String(point)];
  }
  const sorted = Object.keys(gradeMap)
    .map((k) => Number(k))
    .sort((a, b) => a - b);
  let chosen = 0.0;
  for (const th of sorted) {
    if (point >= th) {
      chosen = gradeMap[String(th)];
    }
  }
  return chosen;
}

function computeOrbFlatCp(spec: CombatPowerInput, cfg: CoefficientTable['orb']): number {
  if (!cfg?.enabled || spec.orbSpec == null) return 0.0;
  if ((spec.orbSpec.flatCombatPower ?? 0.0) !== 0.0) {
    return spec.orbSpec.flatCombatPower!;
  }
  const dmg = spec.orbSpec.fixedDamage ?? 0;
  if (dmg <= 0) return 0.0;
  const orbName = spec.orbSpec.name ?? '';
  let bestKey = '';
  for (const key of Object.keys(cfg.fixedDamageDivisorByName)) {
    if (orbName.includes(key) && key.length > bestKey.length) {
      bestKey = key;
    }
  }
  if (!bestKey) return 0.0;
  const divisor = cfg.fixedDamageDivisorByName[bestKey];
  return divisor > 0 ? dmg / divisor : 0.0;
}

function computeOrbFlatBaseAtk(spec: CombatPowerInput, cfg: CoefficientTable['orb']): number {
  const table = cfg?.flatBaseAtkByName;
  if (!cfg?.enabled || spec.orbSpec == null || !table) return 0.0;
  const orbName = spec.orbSpec.name ?? '';
  let bestKey = '';
  for (const key of Object.keys(table)) {
    if (orbName.includes(key) && key.length > bestKey.length) {
      bestKey = key;
    }
  }
  if (!bestKey) return 0.0;
  const rule = table[bestKey];
  const val = rule.base + rule.perParadisePower * (spec.orbSpec.paradisePower ?? 0);
  if (rule.rounding === 'floor') {
    return Math.floor(val + 1e-9);
  }
  return val;
}

function modelAttackParts(spec: CombatPowerInput, coeffs: CoefficientTable): { basic: number; basePct: number } {
  const ctx = spec.attackContext;
  let main = spec.mainStat + coeffs.flatRosterMainStat + (ctx?.mainFlat ?? 0);
  let weaponFlat = ctx?.weaponFlat ?? 0;
  let weaponPct = ctx?.weaponPct ?? 0;
  let flat = computeOrbFlatBaseAtk(spec, coeffs.orb);
  let pct = ctx?.basePct ?? 0;
  for (const gem of spec.gems ?? []) pct += gem.baseAttackBonusPct ?? 0;
  for (const slot of spec.equipmentSlots ?? []) {
    pct += slot.magicPhaseBonusPct ?? 0;
    let slotEqBasePct = 0;
    for (const line of [...(slot.polishingEffects ?? []), ...(slot.magicInfusions ?? [])]) {
      const name = line.name.replace(/\s/g, '');
      if (name === '장비기본효과' && (line.isPercent ?? true)) {
        slotEqBasePct += line.value;
        continue;
      }
      switch (name) {
        case '기본공격력':
          if (line.isPercent !== false) pct += line.value;
          else flat += line.value;
          break;
        case '힘/민첩/지능':
          main += line.value;
          break;
        case '무기공격력':
          if (line.isPercent !== false) weaponPct += line.value;
          else weaponFlat += line.value;
          break;
      }
    }
    if (slotEqBasePct !== 0) {
      main += (slot.mainStat ?? 0) * (slotEqBasePct / 100);
      weaponFlat += (slot.weaponPower ?? 0) * (slotEqBasePct / 100);
    }
  }
  for (const line of spec.braceletEffects ?? []) {
    switch (line.name.replace(/\s/g, '')) {
      case '기본공격력':
        if (line.isPercent !== false) pct += line.value;
        else flat += line.value;
        break;
      case '힘/민첩/지능':
        main += line.value;
        break;
      case '무기공격력':
        if (line.isPercent !== false) weaponPct += line.value;
        else weaponFlat += line.value;
        break;
    }
  }
  const weapon = Math.floor((spec.weaponPower + weaponFlat) * (1 + weaponPct / 100) + 1e-7);
  const pure = Math.sqrt((main * (1 + (spec.avatarMainStatPct ?? 0) / 100) * weapon) / coeffs.statDivisor);
  const amp =
    coeffs.attackAmplificationDivisor > 0 ? 1 + (spec.attackAmplification ?? 0) / coeffs.attackAmplificationDivisor : 1;
  return { basic: (pure + flat) * amp * (1 + pct / 100), basePct: pct / 100 };
}

function modelAttack(spec: CombatPowerInput, coeffs: CoefficientTable) {
  return modelAttackParts(spec, coeffs).basic;
}

function finalAttackTerms(spec: CombatPowerInput): { finalFlat: number; finalMult: number } {
  let agAtkPct = 0;
  for (const eff of spec.arkGrid?.gemEffects ?? []) {
    if (eff.name.replace(/\s/g, '') === '공격력' && eff.isPercent !== false) {
      agAtkPct += eff.value;
    }
  }
  return {
    finalFlat: spec.attackContext?.finalFlat ?? 0,
    finalMult: 1 + ((spec.attackContext?.finalPct ?? 0) + agAtkPct) / 100,
  };
}

// A hypothetical edit inherits the original profile numbers, not a fresh measurement.
// Scale only the basic component; flat grid attack is applied after amplification.
export function projectAttack(base: CombatPowerInput, next: CombatPowerInput,
  coeffs: CoefficientTable = DEFAULT_COEFFICIENTS): CombatPowerInput {
  if (base.role === 'supporter' || next.role === 'supporter' ||
      (base.profileAttackPower == null && base.profileBaseAttackPower == null) ||
      base.profileAttackPower !== next.profileAttackPower ||
      base.profileBaseAttackPower !== next.profileBaseAttackPower) return next;
  const start = modelAttack(base, coeffs);
  const end = modelAttack(next, coeffs);
  if (!(start > 0 && end > 0) || start === end) return next;
  const basic = base.profileBaseAttackPower ?? start;
  const projected = basic * (end / start);
  const flat = base.attackContext?.finalFlat ?? 0;
  return {
    ...next,
    profileBaseAttackPower: base.profileBaseAttackPower == null ? null : projected,
    profileAttackPower: base.profileAttackPower == null ? null :
      base.profileAttackPower * ((projected + flat) / (basic + flat)),
  };
}

export function calculateCombatPower(
  spec: CombatPowerInput,
  coeffs: CoefficientTable = DEFAULT_COEFFICIENTS,
  calibration?: CalibrationState,
): CalculationResult {
  const avatarPct = spec.avatarMainStatPct ?? 0.0;
  const atkAmp = spec.attackAmplification ?? 0;
  const charLevel = spec.characterLevel ?? 70;
  const slots = spec.equipmentSlots ?? [];
  const gems = spec.gems ?? [];
  const engravings = spec.engravings ?? [];

  const effMainStat = (spec.mainStat + coeffs.flatRosterMainStat) * (1.0 + avatarPct / 100.0);
  const pureBaseAtk = Math.sqrt((effMainStat * spec.weaponPower) / coeffs.statDivisor);

  const atkAmpMult =
    coeffs.attackAmplificationDivisor > 0 ? 1.0 + atkAmp / coeffs.attackAmplificationDivisor : 1.0;

  let gemBaseAtkPct = 0.0;
  for (const g of gems) {
    gemBaseAtkPct += (g.baseAttackBonusPct ?? 0.0) / 100.0;
  }
  let magicPhasePct = 0.0;
  for (const eq of slots) {
    magicPhasePct += (eq.magicPhaseBonusPct ?? 0.0) / 100.0;
  }
  const visibleBaseAtkPct = gemBaseAtkPct + magicPhasePct;

  let visibleEffBaseAtk: number;
  let useModeledDealerAtk = false;
  let modeledBasicAtk = 0.0;
  let modeledBasePct = visibleBaseAtkPct;
  let finalFlat = 0.0;
  let finalMult = 1.0;
  if (coeffs.useProfileAttackPower && spec.profileAttackPower != null) {
    visibleEffBaseAtk = Number(spec.profileAttackPower);
  } else if (coeffs.useProfileBaseAttackPower && spec.profileBaseAttackPower != null) {
    visibleEffBaseAtk = Number(spec.profileBaseAttackPower);
  } else if (spec.role === 'supporter') {
    visibleEffBaseAtk = pureBaseAtk * atkAmpMult * (1.0 + visibleBaseAtkPct);
  } else {
    useModeledDealerAtk = true;
    const modeled = modelAttackParts(spec, coeffs);
    modeledBasicAtk = modeled.basic;
    modeledBasePct = modeled.basePct;
    const ft = finalAttackTerms(spec);
    finalFlat = ft.finalFlat;
    finalMult = ft.finalMult;
    visibleEffBaseAtk = (modeledBasicAtk + finalFlat) * finalMult;
  }

  if (coeffs.rounding.baseAttackPower === 'floor_int') {
    visibleEffBaseAtk = Math.floor(visibleEffBaseAtk);
  }

  const levelMult = lookupLevelMultiplier(charLevel, coeffs.characterLevelMultipliers);
  const classMult = coeffs.classModifiers[spec.className] ?? coeffs.classModifiers['default'] ?? 1.0;

  const cs = spec.combatStats ?? {};
  const csw = coeffs.combatStatWeights;
  const combatStatMult =
    1.0 +
    (cs.crit ?? 0) * csw.crit +
    (cs.specialization ?? 0) * csw.specialization +
    (cs.swiftness ?? 0) * csw.swiftness +
    (cs.prowess ?? 0) * csw.prowess;

  const gemBonuses: number[] = [];
  for (const g of gems) {
    const tbl = g.gemType === 'damage' ? coeffs.gems.damageLevelBonusPct : coeffs.gems.hasteLevelBonusPct;
    gemBonuses.push((tbl[String(g.level)] ?? 0.0) / 100.0);
  }
  let gemSkillMult = 1.0;
  if (coeffs.gems.poolMode === 'multiplicative') {
    for (const b of gemBonuses) gemSkillMult *= 1.0 + b;
  } else {
    let sumB = 0.0;
    for (const b of gemBonuses) sumB += b;
    gemSkillMult = 1.0 + sumB;
  }

  const engBonuses: number[] = [];
  for (const eng of engravings) {
    const gradeTbl = coeffs.engravings.baseBonusPctByGradeAndName[eng.grade] ?? {};
    const basePct = gradeTbl[eng.name] ?? gradeTbl['default'] ?? 0.0;
    if (basePct === 0.0) continue;
    const totalPct =
      basePct +
      eng.level * coeffs.engravings.perLevelBonusPct +
      (eng.enhanceLevel ?? 0) * coeffs.engravings.perEnhanceLevelBonusPct;
    if (totalPct > 0) {
      engBonuses.push(totalPct / 100.0);
    }
  }
  let engravingMult = 1.0;
  if (coeffs.engravings.poolMode === 'additive') {
    let sumE = 0.0;
    for (const b of engBonuses) sumE += b;
    engravingMult = 1.0 + sumE;
  } else {
    for (const b of engBonuses) engravingMult *= 1.0 + b;
  }

  const allPolishing: OptionEffect[] = [];
  for (const sl of slots) {
    if (sl.polishingEffects) allPolishing.push(...sl.polishingEffects);
  }
  const polishingMult = sumWeightedEffects(
    allPolishing,
    coeffs.equipmentPolishing.effectWeights,
    coeffs.equipmentPolishing.poolMode ?? 'additive',
  );
  const weaponSlot = slots.find((s) => s.slotType === '무기');
  const weaponGradeMult =
    weaponSlot && weaponSlot.grade && coeffs.weaponGradeModifiers
      ? (coeffs.weaponGradeModifiers[weaponSlot.grade] ?? 1.0)
      : 1.0;
  const magicInfusionMult = computeMagicInfusionMult(slots, coeffs.magicInfusion);
  const braceletMult = sumWeightedEffects(spec.braceletEffects, coeffs.bracelet.effectWeights);

  const ap = spec.arkPassive ?? {};
  const apStyles = ap.styles ?? [];
  let stylePct = 0.0;
  if (apStyles.length > 0) {
    for (const node of apStyles) {
      if (node.isLearned ?? true) {
        stylePct += coeffs.arkPassive.styleNodeOverridesPct[node.name] ?? coeffs.arkPassive.perStyleNodeBonusPct;
      }
    }
  } else {
    stylePct = (ap.enlightenmentPoints ?? 0) * coeffs.arkPassive.perStyleNodeBonusPct;
  }
  let statPts = 0;
  for (const n of ap.stats ?? []) {
    statPts += n.points ?? 0;
  }
  const arkPassiveMult = 1.0 + (stylePct + statPts * coeffs.arkPassive.perStatPointBonusPct) / 100.0;

  const ag = spec.arkGrid ?? {};
  const coreAdditiveMap = coeffs.arkGrid.coreAdditiveEffectsByType ?? {};
  const coreAdditiveExtras: OptionEffect[] = [];
  let arkGridCoreMult = 1.0;
  for (const core of ag.cores ?? []) {
    if (!(core.isActive ?? true)) continue;
    let addBestKey = '';
    for (const key of Object.keys(coreAdditiveMap)) {
      if (core.name.includes(key) && key.length > addBestKey.length) {
        addBestKey = key;
      }
    }
    if (addBestKey) {
      const cfgAdd = coreAdditiveMap[addBestKey];
      const addPct = lookupCoreBonusPct(
        core.name,
        core.grade,
        core.point,
        {},
        { [addBestKey]: cfgAdd.byGradeAndPoint },
      );
      if (addPct !== 0.0) {
        coreAdditiveExtras.push({
          category: 'ark_grid_core',
          name: cfgAdd.targetEffect,
          value: addPct,
          isPercent: true,
        });
      }
      continue;
    }
    const cPct = lookupCoreBonusPct(
      core.name,
      core.grade,
      core.point,
      coeffs.arkGrid.corePointBonusPct,
      coeffs.arkGrid.corePointBonusByType,
    );
    arkGridCoreMult *= 1.0 + cPct / 100.0;
  }
  const mergedAgEffects = [...(ag.gemEffects ?? []), ...coreAdditiveExtras];
  const baseAgPoolMode = coeffs.arkGrid.gemPoolMode ?? 'additive';
  const agPoolMode: PoolMode | 'multiplicative_by_name' =
    baseAgPoolMode === 'multiplicative' && coreAdditiveExtras.length > 0
      ? 'multiplicative_by_name'
      : baseAgPoolMode;
  const arkGridGemMult = sumWeightedEffects(
    mergedAgEffects,
    coeffs.arkGrid.gemEffectWeights,
    agPoolMode,
  );
  const arkGridMult = arkGridCoreMult * arkGridGemMult;

  let sanctificationMult = 1.0;
  if (coeffs.sanctification.enabled && spec.sanctificationSpec != null) {
    const sBase = 1.0 + (spec.sanctificationSpec.level * coeffs.sanctification.perLevelBonusPct) / 100.0;
    const sEff = sumWeightedEffects(spec.sanctificationSpec.effects, coeffs.sanctification.effectWeights);
    sanctificationMult = sBase * sEff;
  }

  const productMultipliers =
    coeffs.baseScale *
    levelMult *
    classMult *
    combatStatMult *
    gemSkillMult *
    engravingMult *
    polishingMult *
    weaponGradeMult *
    magicInfusionMult *
    braceletMult *
    arkPassiveMult *
    arkGridMult *
    sanctificationMult;

  const orbFlatCp = computeOrbFlatCp(spec, coeffs.orb);
  const unroundedVisibleMult = visibleEffBaseAtk * productMultipliers;
  const unroundedVisible = unroundedVisibleMult + orbFlatCp;

  const couplingMode = calibration ? calibration.couplingMode : coeffs.companion.couplingMode;
  let param = 0.0;
  if (calibration) {
    param = calibration.inferredParameter;
  } else if (spec.companionSpec != null && (spec.companionSpec.mode ?? 'direct') === 'direct') {
    if (couplingMode === 'base_atk_pct') {
      param = (spec.companionSpec.baseAttackBonusPct ?? 0.0) / 100.0;
    } else if (couplingMode === 'multiplicative') {
      param = (spec.companionSpec.multiplierBonusPct ?? 0.0) / 100.0;
    } else {
      param = spec.companionSpec.flatCombatPower ?? 0.0;
    }
  }

  let effBaseAtk = visibleEffBaseAtk;
  let unroundedTotal = unroundedVisible;
  if (param !== 0.0) {
    if (couplingMode === 'base_atk_pct') {
      const totalBaseAtkPct = visibleBaseAtkPct + param;
      if (coeffs.useProfileAttackPower && spec.profileAttackPower != null) {
        effBaseAtk = (Number(spec.profileAttackPower) * (1.0 + totalBaseAtkPct)) / (1.0 + visibleBaseAtkPct);
      } else if (coeffs.useProfileBaseAttackPower && spec.profileBaseAttackPower != null) {
        effBaseAtk = (Number(spec.profileBaseAttackPower) * (1.0 + totalBaseAtkPct)) / (1.0 + visibleBaseAtkPct);
      } else if (useModeledDealerAtk) {
        const compBasicAtk = (modeledBasicAtk * (1.0 + modeledBasePct + param)) / (1.0 + modeledBasePct);
        effBaseAtk = (compBasicAtk + finalFlat) * finalMult;
      } else {
        effBaseAtk = (visibleEffBaseAtk * (1.0 + totalBaseAtkPct)) / (1.0 + visibleBaseAtkPct);
      }
      if (coeffs.rounding.baseAttackPower === 'floor_int') {
        effBaseAtk = Math.floor(effBaseAtk);
      }
      unroundedTotal = effBaseAtk * productMultipliers + orbFlatCp;
    } else if (couplingMode === 'multiplicative') {
      unroundedTotal = unroundedVisibleMult * (1.0 + param) + orbFlatCp;
    } else {
      unroundedTotal = unroundedVisible + param;
    }
  }

  const visibleTotal = applyFinalRounding(unroundedVisible, coeffs.rounding.finalDisplay);
  const finalTotal = applyFinalRounding(unroundedTotal, coeffs.rounding.finalDisplay);
  const companionContrib = roundHalfUp2(finalTotal - visibleTotal);

  return {
    total: finalTotal,
    visibleTotal,
    unroundedVisibleTotal: unroundedVisible,
    unroundedTotal,
    pureBaseAttackPower: pureBaseAtk,
    effectiveBaseAttackPower: effBaseAtk,
    visibleBaseAttackPctBonus: visibleBaseAtkPct,
    companionContribution: companionContrib,
    breakdown: {
      baseScale: coeffs.baseScale,
      attackAmplificationMultiplier: atkAmpMult,
      visibleBaseAttackPctMultiplier: 1.0 + visibleBaseAtkPct,
      characterLevelMultiplier: levelMult,
      classModifier: classMult,
      combatStatMultiplier: combatStatMult,
      gemSkillMultiplier: gemSkillMult,
      engravingMultiplier: engravingMult,
      polishingMultiplier: polishingMult,
      weaponGradeMultiplier: weaponGradeMult,
      magicInfusionMultiplier: magicInfusionMult,
      braceletMultiplier: braceletMult,
      arkPassiveMultiplier: arkPassiveMult,
      arkGridMultiplier: arkGridMult,
      sanctificationMultiplier: sanctificationMult,
      orbFlatCombatPower: orbFlatCp,
    },
  };
}

export function calibrate(
  spec: CombatPowerInput,
  observedCombatPower: number,
  coeffs: CoefficientTable = DEFAULT_COEFFICIENTS,
): CalibrationState {
  const vis = calculateCombatPower(spec, coeffs, undefined);
  const mode = coeffs.companion.couplingMode;
  const orbFlatCp = vis.breakdown.orbFlatCombatPower ?? 0.0;
  const vUnrounded = vis.unroundedVisibleTotal;
  const vMult = vUnrounded - orbFlatCp;
  if (mode !== 'additive_cp' && vMult <= 0) {
    throw new Error('Cannot calibrate when unroundedVisibleTotal <= orbFlatCombatPower');
  }
  if (mode === 'additive_cp' && vUnrounded <= 0) {
    throw new Error('Cannot calibrate when unroundedVisibleTotal <= 0');
  }

  let param: number;
  if (mode === 'additive_cp') {
    param = observedCombatPower - vUnrounded;
  } else if (mode === 'multiplicative') {
    param = (observedCombatPower - orbFlatCp) / vMult - 1.0;
  } else {
    const g = vis.visibleBaseAttackPctBonus;
    param = ((observedCombatPower - orbFlatCp) / vMult - 1.0) * (1.0 + g);
  }

  return {
    couplingMode: mode,
    inferredParameter: param,
    observedCombatPower,
  };
}

export function simulateDiff(
  baseInput: CombatPowerInput,
  nextInput: CombatPowerInput,
  options?: { coeffs?: CoefficientTable; calibration?: CalibrationState },
): DiffResult {
  const coeffs = options?.coeffs ?? DEFAULT_COEFFICIENTS;
  const calibration = options?.calibration;
  const before = calculateCombatPower(baseInput, coeffs, calibration);
  const after = calculateCombatPower(projectAttack(baseInput, nextInput, coeffs), coeffs, calibration);
  const delta = roundHalfUp2(after.total - before.total);
  const deltaPercent = before.total > 0 ? roundHalfUp2(((after.total - before.total) / before.total) * 100.0) : 0.0;
  const factorDeltas: Record<string, number> = {};
  for (const [k, bVal] of Object.entries(before.breakdown)) {
    const aVal = after.breakdown[k] ?? bVal;
    if (Math.abs(aVal - bVal) > 1e-12) {
      factorDeltas[k] = bVal !== 0 ? aVal / bVal : 0.0;
    }
  }
  return { before, after, delta, deltaPercent, factorDeltas };
}

export function applyUpgradeDelta(
  baseInput: CombatPowerInput,
  patch: UpgradePatch,
  gearTable: GearStatTable,
  coeffs: CoefficientTable = DEFAULT_COEFFICIENTS,
): CombatPowerInput {
  const slots = baseInput.equipmentSlots ?? [];
  if (patch.slotIndex < 0 || patch.slotIndex >= slots.length) {
    throw new RangeError(`slotIndex ${patch.slotIndex} out of bounds`);
  }
  const slot = slots[patch.slotIndex];
  const targetGrade = patch.targetGrade ?? slot.grade ?? '전설';
  const targetIlv = patch.targetItemLevel ?? slot.itemLevel ?? 0;
  const targetHoning = patch.targetSlotHoningLevel ?? slot.slotHoningLevel ?? 0;
  const targetPolish = patch.targetPolishingLevel ?? slot.polishingLevel ?? 0;

  const match = gearTable.rows.find(
    (r) =>
      r.slotType === slot.slotType &&
      r.grade === targetGrade &&
      r.itemLevel === targetIlv &&
      r.slotHoningLevel === targetHoning &&
      r.polishingLevel === targetPolish,
  );
  if (!match) {
    throw new Error(
      `No GearStatTable entry for (${slot.slotType}, ${targetGrade}, iLv=${targetIlv}, honing=${targetHoning}, polish=${targetPolish})`,
    );
  }

  const dMain = (match.mainStat ?? 0) - (slot.mainStat ?? 0);
  const dWp = (match.weaponPower ?? 0) - (slot.weaponPower ?? 0);
  const dAmp = (match.attackAmplification ?? 0) - (slot.attackAmplification ?? 0);

  const newSlots = [...slots];
  newSlots[patch.slotIndex] = {
    ...slot,
    grade: targetGrade,
    itemLevel: targetIlv,
    slotHoningLevel: targetHoning,
    polishingLevel: targetPolish,
    mainStat: match.mainStat ?? 0,
    weaponPower: match.weaponPower ?? 0,
    attackAmplification: match.attackAmplification ?? 0,
    vitalityAmplification: match.vitalityAmplification ?? 0,
  };

  return projectAttack(baseInput, {
    ...baseInput,
    mainStat: baseInput.mainStat + dMain,
    weaponPower: baseInput.weaponPower + dWp,
    attackAmplification: (baseInput.attackAmplification ?? 0) + dAmp,
    equipmentSlots: newSlots,
  }, coeffs);
}
