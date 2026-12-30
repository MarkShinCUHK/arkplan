// Generated from lostark-score 5da75d6afdac682a7ee188b8b11e43883af7040d by scripts/sync-score.mjs
export type RoleCohort = 'dealer' | 'supporter';
export type CouplingMode = 'base_atk_pct' | 'multiplicative' | 'additive_cp';
export type BaseAttackRounding = 'none' | 'floor_int';
export type FinalDisplayRounding = 'round_half_up_2' | 'floor_2' | 'none';
export type PoolMode = 'additive' | 'multiplicative';

export interface OptionEffect {
  category: string;
  name: string;
  value: number;
  isPercent?: boolean;
  rawText?: string;
}

export interface CombatStats {
  crit?: number;
  specialization?: number;
  swiftness?: number;
  prowess?: number;
}

export interface EquipmentSlotSpec {
  slotType: string;
  itemName?: string;
  grade?: string;
  itemTier?: number;
  itemLevel?: number;
  mainStat?: number;
  weaponPower?: number;
  attackAmplification?: number;
  vitalityAmplification?: number;
  slotHoningLevel?: number;
  polishingLevel?: number;
  polishingEffects?: OptionEffect[];
  magicPhaseLevel?: number;
  magicPhaseBonusPct?: number;
  magicInfusions?: OptionEffect[];
}

export interface GemSpec {
  gemType: 'damage' | 'haste';
  level: number;
  grade?: string;
  skillName?: string;
  baseAttackBonusPct?: number;
  effectValuePct?: number;
}

export interface EngravingSpec {
  name: string;
  grade: string;
  level: number;
  enhanceLevel?: number;
  descriptionValuesPct?: number[];
}

export interface ArkPassiveNode {
  name: string;
  points?: number;
  isLearned?: boolean;
}

export interface ArkPassiveSpec {
  title?: string;
  styles?: ArkPassiveNode[];
  stats?: ArkPassiveNode[];
  enlightenmentPoints?: number;
}

export interface ArkGridCoreSpec {
  index?: number;
  name: string;
  grade: string;
  point: number;
  activeGemCount?: number;
  isActive?: boolean;
}

export interface ArkGridSpec {
  cores?: ArkGridCoreSpec[];
  gemEffects?: OptionEffect[];
}

export interface CompanionSpec {
  mode?: 'none' | 'direct';
  baseAttackBonusPct?: number;
  multiplierBonusPct?: number;
  flatCombatPower?: number;
  slots?: Record<string, unknown>[];
}

export interface SanctificationSpec {
  level: number;
  effects?: OptionEffect[];
}

export interface OrbSpec {
  name?: string;
  season?: number;
  paradisePower?: number;
  fixedDamage?: number;
  cooldownSec?: number;
  waveCount?: number;
  flatCombatPower?: number;
}

export interface CombatPowerInput {
  /** Fixed equipment-external terms. Percentages use percentage points. */
  attackContext?: {
    finalFlat?: number;
    finalPct?: number;
    weaponFlat?: number;
    weaponPct?: number;
    mainFlat?: number;
    basePct?: number;
  };
  characterName: string;
  className: string;
  role?: RoleCohort;
  characterLevel?: number;
  itemAvgLevel?: number;
  mainStat: number;
  weaponPower: number;
  attackAmplification?: number;
  avatarMainStatPct?: number;
  profileBaseAttackPower?: number | null;
  profileAttackPower?: number | null;
  combatStats?: CombatStats;
  equipmentSlots?: EquipmentSlotSpec[];
  braceletEffects?: OptionEffect[];
  gems?: GemSpec[];
  engravings?: EngravingSpec[];
  arkPassive?: ArkPassiveSpec;
  arkGrid?: ArkGridSpec;
  companionSpec?: CompanionSpec | null;
  sanctificationSpec?: SanctificationSpec | null;
  orbSpec?: OrbSpec | null;
}

export interface ValidationMeta {
  sampleCount: number;
  cleanSampleCount: number;
  mae: number | null;
  maxAbsError: number | null;
  maxRelErrorPct: number | null;
  unresolvedNotes: string;
}

export interface CoefficientTable {
  patchDate: string;
  formulaVersion: string;
  status: string;
  validationMeta: ValidationMeta;
  statDivisor: number;
  baseScale: number;
  flatRosterMainStat: number;
  attackAmplificationDivisor: number;
  useProfileBaseAttackPower: boolean;
  useProfileAttackPower?: boolean;
  rounding: {
    baseAttackPower: BaseAttackRounding;
    finalDisplay: FinalDisplayRounding;
  };
  characterLevelMultipliers: Record<string, number>;
  classModifiers: Record<string, number>;
  combatStatWeights: {
    crit: number;
    specialization: number;
    swiftness: number;
    prowess: number;
  };
  gems: {
    poolMode: PoolMode;
    damageLevelBonusPct: Record<string, number>;
    hasteLevelBonusPct: Record<string, number>;
  };
  engravings: {
    poolMode: PoolMode;
    baseBonusPctByGradeAndName: Record<string, Record<string, number>>;
    perLevelBonusPct: number;
    perEnhanceLevelBonusPct: number;
  };
  equipmentPolishing: {
    poolMode?: 'additive' | 'multiplicative' | 'multiplicative_by_name';
    effectWeights: Record<string, number>;
  };
  weaponGradeModifiers?: Record<string, number>;
  magicInfusion: {
    effectWeights: Record<string, number>;
    skillPowerBossBonusRatio?: number;
  };
  bracelet: {
    effectWeights: Record<string, number>;
  };
  arkPassive: {
    perStyleNodeBonusPct: number;
    styleNodeOverridesPct: Record<string, number>;
    perStatPointBonusPct: number;
  };
  arkGrid: {
    corePointBonusPct: Record<string, Record<string, number>>;
    corePointBonusByType?: Record<string, Record<string, Record<string, number>>>;
    coreAdditiveEffectsByType?: Record<
      string,
      {
        targetEffect: string;
        byGradeAndPoint: Record<string, Record<string, number>>;
      }
    >;
    gemPoolMode?: PoolMode;
    gemEffectWeights: Record<string, number>;
  };
  orb?: {
    enabled: boolean;
    fixedDamageDivisorByName: Record<string, number>;
    flatBaseAtkByName?: Record<
      string,
      {
        base: number;
        perParadisePower: number;
        rounding?: 'none' | 'floor';
      }
    >;
  };
  companion: {
    couplingMode: CouplingMode;
  };
  sanctification: {
    enabled: boolean;
    perLevelBonusPct: number;
    effectWeights: Record<string, number>;
  };
}

export interface CalibrationState {
  couplingMode: CouplingMode;
  inferredParameter: number;
  observedCombatPower: number;
}

export interface CalculationResult {
  total: number;
  visibleTotal: number;
  unroundedVisibleTotal: number;
  unroundedTotal: number;
  pureBaseAttackPower: number;
  effectiveBaseAttackPower: number;
  visibleBaseAttackPctBonus: number;
  companionContribution: number;
  breakdown: Record<string, number>;
}

export interface DiffResult {
  before: CalculationResult;
  after: CalculationResult;
  delta: number;
  deltaPercent: number;
  factorDeltas: Record<string, number>;
}

export interface GearStatRow {
  slotType: string;
  grade: string;
  itemTier?: number;
  itemLevel: number;
  slotHoningLevel: number;
  polishingLevel: number;
  mainStat?: number;
  weaponPower?: number;
  attackAmplification?: number;
  vitalityAmplification?: number;
}

export interface GearStatTable {
  patchDate: string;
  rows: GearStatRow[];
}

export interface UpgradePatch {
  slotIndex: number;
  targetGrade?: string;
  targetItemLevel?: number;
  targetSlotHoningLevel?: number;
  targetPolishingLevel?: number;
}
