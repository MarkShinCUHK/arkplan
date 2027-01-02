import { FULL_REST_MAIN, rewardStats } from "../score/experimental";
import { BUILD_RULES } from "../score/buildRules";
import { hiddenBonuses, statSources } from "./projection";
import type { Collected, Profile } from "./types";

export type Check = {
  id: string;
  group: "펫 · 동료" | "특성 · 원정대" | "수집" | "장착";
  name: string;
  /** later: still growing, but only play over months adds to it, so it is never called undone. */
  status: "todo" | "later" | "done" | "unknown";
  /** What the character has now. */
  now: string;
  /** What is still missing, for todo and later. For unknown, why it cannot be read. */
  left?: string;
  /** Places or slots that still miss something. */
  places?: string[];
};

// Basic attack % of one companion at levels 1, 50, 100 and 150, by grade, with how many companions
// that grade has. Only the highest level reached counts. loaup.com/information/companion (2026-12-30).
export const companions = [
  { grade: "전설", count: 6, pct: [.1, .2, .3, .5] },
  { grade: "영웅", count: 5, pct: [.08, .16, .24, .4] },
  { grade: "희귀", count: 11, pct: [.06, .12, .18, .3] },
  { grade: "고급", count: 8, pct: [.05, .1, .15, .25] },
  { grade: "일반", count: 10, pct: [.04, .08, .12, .2] }
];
const everyone = (stage: number) => companions.reduce((sum, c) => sum + c.count * c.pct[stage], 0);

const fullCards = [44, 43, 45], potionCap = 32, lastLevel = 400;
const statNames = ["치명", "특화", "신속"];
const pct = (n: number) => "+" + (+n.toFixed(2)) + "%";
const levelMain = (level: number) => rewardStats(level, {}).main;

function petAndCompanions(p: Profile): Check[] {
  const group = "펫 · 동료", list: Check[] = [];
  const pet = statSources(p)?.pet, hidden = hiddenBonuses(p);
  list.push(pet ? {
    id: "pet-stat", group, name: "펫 전투 특성", now: "+" + pet.value,
    ...(pet.value >= 160 ? { status: "done" as const } : { status: "todo" as const, left: "전설 최대 +160" })
  } : { id: "pet-stat", group, name: "펫 전투 특성", status: "unknown", now: "표시 안 됨",
    left: "펫을 소환하지 않았거나, 조회 시점에 빠졌습니다" });
  if (!hidden) {
    return [...list, { id: "companions", group, name: "동료 · 펫 도감", status: "unknown", now: "계산 안 됨",
      left: "전투정보실 공격력만으로 나누지 못했습니다" }];
  }
  list.push({ id: "pet-main", group, name: "펫 도감 · 우월한 유전자", now: "힘민지 " + pct(hidden.mainPct),
    ...(hidden.mainPct >= 1 ? { status: "done" as const } : { status: "todo" as const, left: "전설까지 올리면 +1%" }) });
  const [split] = hidden.split;
  if (!split || split.share < .9) {
    list.push({ id: "companions", group, name: "동료 + 끓어오르는 힘", status: "unknown",
      now: "기본 공격력 합계 " + pct(hidden.base / 100), left: "공격력에는 합계만 나타나 둘로 나누지 못합니다" });
    return list;
  }
  list.push({ id: "pet-attack", group, name: "펫 도감 · 끓어오르는 힘", now: "기본 공격력 " + pct(split.gene / 100),
    ...(split.gene >= 100 ? { status: "done" as const } : { status: "todo" as const, left: "전설까지 올리면 +1%" }) });
  list.push({ id: "companions", group, name: "동료 보유 효과", status: "todo",
    now: "기본 공격력 " + pct(split.companion / 100),
    left: "40명을 모두 모으면 " + pct(everyone(0)) + ", 모두 50레벨이면 " + pct(everyone(1)) });
  return list;
}

function statsAndLevel(p: Profile, collection?: Collected[]): Check[] {
  const group = "특성 · 원정대", list: Check[] = [];
  const read = statSources(p), potions = read?.potions ?? [];
  if (potions.length === 3 && potions.every(n => n !== null)) {
    const short = potions.flatMap((n, i) => n! < potionCap ? [statNames[i] + " " + n + " → " + potionCap] : []);
    list.push({ id: "potions", group, name: "전투 특성 물약", now: potions.map((n, i) => statNames[i] + " " + n).join(" · "),
      ...(short.length ? { status: "todo" as const, left: short.join(", ") } : { status: "done" as const }) });
  }
  const cards = read?.cards;
  if (cards && cards.some(n => n > 0)) {
    const short = cards.flatMap((n, i) => n < fullCards[i] ? [statNames[i] + " " + (fullCards[i] - n)] : []);
    list.push({ id: "cards", group, name: "카드 도감 특성", now: cards.map((n, i) => n + "/" + fullCards[i]).join(" · "),
      ...(short.length ? { status: "todo" as const, left: short.join(", ") + " 남음" } : { status: "done" as const }) });
  } else list.push({ id: "cards", group, name: "카드 도감 특성", status: "unknown", now: "표시 안 됨", left: "조회 시점의 특성에 빠져 있습니다" });
  const effect = hiddenBonuses(p)?.cards;
  const best = BUILD_RULES.fullCards;
  list.push(effect == null ? { id: "card-effect", group, name: "카드 대표 효과", status: "unknown", now: "계산 안 됨",
    left: "공식 전투력이 계산과 정확히 맞는 캐릭터에서만 읽을 수 있습니다" } : {
    id: "card-effect", group, name: "카드 대표 효과", now: "속성 피해 +" + effect + "%",
    ...(effect >= best ? { status: "done" as const } : { status: "todo" as const,
      left: "세상을 구하는 빛 30각이면 +" + best + "%, 전투력 약 " + pct(100 * ((1 + best / 100) / (1 + effect / 100) - 1)) }) });
  const level = p.evidence?.rosterLevel;
  if (level) {
    const gain = levelMain(lastLevel) - levelMain(level);
    list.push({ id: "level", group, name: "원정대 레벨", now: level + "레벨",
      ...(level >= lastLevel ? { status: "done" as const } : { status: "later" as const, left: lastLevel + "레벨까지 힘민지 +" + gain }) });
    const hidden = hiddenBonuses(p);
    if (hidden && collection?.length) {
      const known = rewardStats(level, Object.fromEntries(collection.map(c => [c.name, c.count]))).main;
      const gap = Math.round((FULL_REST_MAIN - (hidden.main - known)) / 5) * 5;
      // The reading is good to about ten points. The game shows no total, so the end is the one finished rosters share.
      const about = (n: number) => "약 +" + (10 * Math.round(Math.max(0, n) / 10)).toLocaleString("ko-KR");
      list.push({ id: "rest", group, name: "물약 · 모험의 서 · 호감도 등", now: "힘민지 " + about(hidden.main - known),
        ...(gap <= 15 ? { status: "done" as const } : { status: "later" as const,
          left: "다 채운 원정대는 " + about(FULL_REST_MAIN) }) });
    }
  }
  return list;
}

function collections(collection: Collected[] = []): Check[] {
  return collection.flatMap(({ name, count, max, left }) => {
    const rewards = BUILD_RULES.roster.rewards[name];
    if (!rewards) return [];
    const open = rewards.filter(([need]) => need > count);
    const text = open.map(([need, main, vitality]) => need + "개 " + (main ? "힘민지 +" + main : "체력 +" + vitality)).join(", ");
    return [{ id: "collect-" + name, group: "수집" as const, name,
      now: count + " / " + max + (!open.length && count < max ? " (능력치 보상 완료)" : ""),
      ...(open.length ? { status: "todo" as const, left: text, places: left.map(place => place.replace(name, "").replace(/^\s*:\s*/, "").trim() || place) } : { status: "done" as const }) }];
  });
}

/** Gaps in what is worn that no other screen names. What the upgrade list and the ark grid menu show is left to them. */
function gaps(p: Profile): Check[] {
  const list: Check[] = [];
  const add = (id: string, name: string, now: string, left: string, places?: string[]) =>
    list.push({ id, group: "장착", name, now, status: "todo", left, places });
  if (p.combat && !p.combat.orbSpec?.name) add("orb", "보주", "없음", "보주를 끼지 않았습니다");
  const unused = p.avatarSlots?.length === 4 ? p.avatarSlots.filter(a => a.unused) : [];
  if (unused.length) add("avatar-overlay", "덧입기 칸 아바타", "능력치 미적용 " + unused.length + "곳",
    "기본 칸으로 옮기면 힘민지 " + pct(unused.reduce((n, a) => n + a.unused! - a.pct, 0)), unused.map(a => a.slot));
  const { points } = p.evidence ?? {};
  if (!p.style && points?.length === 4 && points.every(n => !n)) add("passive", "아크 패시브", "열지 않음",
    "포인트를 쓰지 않았습니다" + (p.grid?.cores.some(c => c.name.startsWith("질서") && c.point >= 10) ? ". 질서 코어 효과도 꺼져 있습니다" : ""));
  if (!p.gemsIncomplete && p.gems.length < 11) add("gems", "보석", p.gems.length + " / 11", "빈 자리 " + (11 - p.gems.length) + "개");
  if (p.engravings.length < 5) add("books", "각인", p.engravings.length + " / 5", "빈 자리 " + (5 - p.engravings.length) + "개");
  return list;
}

/** Everything outside gold upgrades that feeds combat power, with what this roster has left out. */
export function checklist(p: Profile, collection?: Collected[]): Check[] {
  return [...petAndCompanions(p), ...statsAndLevel(p, collection), ...collections(collection), ...gaps(p)];
}
