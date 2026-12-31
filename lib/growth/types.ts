import type { Effect } from "./infusion";
import type { CombatPowerInput } from "../score";

export const slots: Record<number, string> = {
  0: "무기", 1: "투구", 2: "상의", 3: "하의", 4: "장갑", 5: "견갑",
  6: "목걸이", 7: "귀걸이 1", 8: "귀걸이 2", 9: "반지 1", 10: "반지 2",
  26: "팔찌", 34: "완갑", 35: "인장", 36: "허리띠", 37: "성물"
};

export const categories = {
  polish: "장비 연마", slot: "각인 슬롯", core: "아크 그리드", avatar: "아바타",
  refine: "슬롯 재련", phase: "마력 주입", tune: "연마 옵션", book: "유물 각인서", gem: "스킬 보석"
};
export type Kind = keyof typeof categories;
export type Role = "dealer" | "support";

export type Equipment = {
  id: number;
  icon: string;
  grade: string;
  level: number;
  polish: number;
  refine: number;
  amplification: number;
  phase: number;
  effects?: Effect[];
  effectValues?: number[];
  /** The item states a phase but lists no infusion options, unlike options that could not be read. */
  bare?: boolean;
  polished?: { name: string; value: number; isPercent?:boolean }[];
  baseEffectPct?: number;
  /** 엘라 부여 stage of an Esther weapon. */
  ella?: number;
  attack: number;
  main: number;
  extraMain: number;
  vitality?: number;
  phasePct?: number;
};

/** One roster collection. left names the areas that still miss some. */
export type Collected = { name: string; count: number; max: number; left: string[] };

export type Engraving = { name: string; slot: number; book: number };
export type SkillGem = {
  id: number; level: number; skill: string; icon: string;
  source: "roster" | "character"; tradable: boolean; socket: "피해" | "가속";
};
export type AvatarSlot = "무기" | "머리" | "상의" | "하의";
export type AvatarInfo = {
  slot: AvatarSlot; pct: number;
  /** Main stat % of a better one that is only worn over it, where it counts for nothing. */
  unused?: number;
};

export type GridGem = {
  name: string; icon: string; will: number; points: number;
  effects: { name: string; level: number }[];
};
export type GridCore = {
  name: string; grade: string; point: number; supply: number; isActive: boolean;
  stages: { point: number; text: string }[];
  slots: (GridGem | null)[];
};

export type Profile = {
  evidence?: {
    rosterLevel: number;
    health: number;
    baseHealth: number;
    healthPct: number;
    points: number[];
    /** Combat stats from potions, in the order of points. The page states them line by line. */
    potions?: (number|null)[];
  };
  grid?: { cores: GridCore[]; levels: Record<string, number> };
  combat?: Pick<CombatPowerInput, "characterLevel" | "profileAttackPower" | "profileBaseAttackPower" |
    "combatStats" | "attackContext" | "avatarMainStatPct" | "arkGrid" | "orbSpec">;
  gemBasePct?: Record<number, number>;
  avatarSlots?: AvatarInfo[];
  name: string;
  server: string;
  job: string;
  style: string;
  role: Role;
  portrait: string;
  power: number;
  /** The official power, when it was recorded with other gear, and what that was. power then holds the value for the gear worn now. */
  recorded?: { power: number; changed: string[]; /** Likely, but no exact figure confirms it. */ fitted?: boolean };
  level: number;
  gear: Equipment[];
  engravings: Engraving[];
  gems: SkillGem[];
  rosterSlots?: (number | null)[];
  gemsIncomplete?: boolean;
};

export type AvatarPrice = { name: string; price: number; icon?: string };

export type Market = {
  gridPrices?: Record<string, number>;
  gridUpdated?: string;
  prices: Record<string, number>;
  flagged: string[];
  updated: string | null;
  booksUpdated: string | null;
  status?: "ready" | "partial" | "missing-key" | "unavailable" | "limited";
  icons?: Record<string,string>;
  gemsUpdated?: string | null;
  avatars?: Record<string, AvatarPrice>;
};

export type Snapshot = { profile: Profile; market: Market };
export type Upgrade = {
  gridSwap?: { ratio: number; grade: string; goal: number; slot: number; pheons:number;
    /** Includes a free rearrangement of owned gems and cores, so it replaces every single-core option. */
    layout?: boolean };
  id: string;
  kind: Kind;
  index: number;
  name: string;
  icon: string;
  /** The grade of the item it sits on, as the game names it. */
  grade?: string;
  from: number;
  min: number;
  max: number;
  /** Its stages, when they are not simply every number from min to max. */
  stages?: number[];
  to: number;
};
export type Quote = {
  /** What is left of the owned materials, for upgrades that spend them. */
  remaining?: Record<string, number>;
  gold: number | null;
  value?: number | null;
  /** How many items or 조율석 it uses up besides the gold. */
  items?: number;
  detail: string;
  manual?: boolean;
};

/** Takes materials that gold cannot buy: the same item, 비법서 or 조율석. */
export function isProgress(kind: Kind) {
  return kind === "polish" || kind === "slot" || kind === "tune";
}
export function isWeapon(id: number) {
  return id === 0 || id === 34;
}
export function isRelic(id: number) {
  return id === 35 || id === 37;
}
