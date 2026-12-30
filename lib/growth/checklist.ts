import { FULL_REST_MAIN, rewardStats } from "../score/experimental";
import { BUILD_RULES } from "../score/buildRules";
import { hiddenBonuses, statSources } from "./projection";
import { slots, type Collected, type Profile } from "./types";

export type Check = {
  id: string;
  group: "펫 · 동료" | "특성 · 원정대" | "수집" | "장착";
  name: string;
  status: "todo" | "done" | "unknown";
  /** What the character has now. */
  now: string;
  /** What is still missing, for todo. For unknown, why it cannot be read. */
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

const fullCards = [44, 43, 45], potionCap = 32, lastLevel = 400, slotMax = 7, polishMax = 5;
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
      ...(level >= lastLevel ? { status: "done" as const } : { status: "todo" as const, left: lastLevel + "레벨까지 힘민지 +" + gain }) });
    const hidden = hiddenBonuses(p);
    if (hidden && collection?.length) {
      const known = rewardStats(level, Object.fromEntries(collection.map(c => [c.name, c.count]))).main;
      const gap = Math.round((FULL_REST_MAIN - (hidden.main - known)) / 5) * 5;
      // The reading is good to about ten points.
      list.push({ id: "rest", group, name: "그 밖의 힘민지 보상", now: "약 +" + Math.max(0, hidden.main - known).toLocaleString("ko-KR"),
        ...(gap <= 15 ? { status: "done" as const } : { status: "todo" as const,
          left: "스탯 물약 · 모험의 서 · 호감도 · 카드 도감에서 약 +" + gap.toLocaleString("ko-KR") + " 남음" }) });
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

function equipped(p: Profile): Check[] {
  const list: Check[] = [];
  const add = (id: string, name: string, now: string, left?: string, places?: string[]) =>
    list.push({ id, group: "장착", name, now, status: left ? "todo" : "done", left, places });
  const orb = p.combat?.orbSpec;
  if (p.combat) add("orb", "보주", orb?.name || "없음", orb?.name ? undefined : "보주를 끼지 않았습니다");
  if (p.avatarSlots?.length === 4) {
    const short = p.avatarSlots.filter(a => a.pct < 2), unused = p.avatarSlots.filter(a => a.unused);
    add("avatar", "아바타", "힘민지 " + pct(p.avatarSlots.reduce((n, a) => n + a.pct, 0)),
      short.length ? "전설이 아닌 부위 " + short.length + "곳" : undefined, short.map(a => a.slot));
    if (unused.length) add("avatar-overlay", "덧입기 칸 아바타", "능력치 미적용 " + unused.length + "곳",
      "기본 칸으로 옮기면 힘민지 " + pct(unused.reduce((n, a) => n + a.unused! - a.pct, 0)), unused.map(a => a.slot));
  }
  const { points } = p.evidence ?? {};
  if (!p.style && points?.length === 4 && points.every(n => !n)) add("passive", "아크 패시브", "열지 않음",
    "포인트를 쓰지 않았습니다" + (p.grid?.cores.some(c => c.name.startsWith("질서") && c.point >= 10) ? ". 질서 코어 효과도 꺼져 있습니다" : ""));
  if (!p.gemsIncomplete) add("gems", "보석", p.gems.length + " / 11", p.gems.length < 11 ? "빈 자리 " + (11 - p.gems.length) + "개" : undefined);
  add("books", "각인", p.engravings.length + " / 5", p.engravings.length < 5 ? "빈 자리 " + (5 - p.engravings.length) + "개" : undefined);
  const slotted = p.engravings.filter(e => e.slot < slotMax);
  if (p.engravings.length) add("slots", "각인 슬롯 강화", "합계 " + p.engravings.reduce((n, e) => n + e.slot, 0) + " / " + slotMax * p.engravings.length,
    slotted.length ? slotMax + "단계가 아닌 각인 " + slotted.length + "개" : undefined, slotted.map(e => e.name + " " + e.slot));
  // Esther weapons are not polished.
  const polished = p.gear.filter(g => g.grade !== "에스더"), rough = polished.filter(g => g.polish < polishMax);
  if (polished.length) add("polish", "연마", polishMax + "단계 " + (polished.length - rough.length) + " / " + polished.length,
    rough.length ? polishMax + "단계가 아닌 부위 " + rough.length + "곳" : undefined, rough.map(g => slots[g.id] + " " + g.polish));
  const phased = p.gear.filter(g => g.id >= 6 && g.id !== 34 && g.id !== 36);
  const bare = phased.filter(g => !g.phase);
  if (phased.length) add("phase", "마력 주입", phased.length - bare.length + " / " + phased.length,
    bare.length ? "주입하지 않은 부위 " + bare.length + "곳" : undefined, bare.map(g => slots[g.id]));
  if (p.grid) {
    const { cores } = p.grid;
    const off = cores.filter(c => !c.isActive || c.point < 10);
    const holes = cores.filter(c => c.slots.some(g => !g));
    const parts = [cores.length < 6 && "빈 코어 " + (6 - cores.length) + "개", off.length && "효과가 꺼진 코어 " + off.length + "개",
      holes.length && "젬이 빈 코어 " + holes.length + "개"].filter(Boolean);
    add("grid", "아크 그리드", "코어 " + cores.length + " / 6", parts.join(", ") || undefined, [...new Set([...off, ...holes])].map(c => c.name));
  }
  return list;
}

/** Everything outside gold upgrades that feeds combat power, with what this roster has left out. */
export function checklist(p: Profile, collection?: Collected[]): Check[] {
  return [...petAndCompanions(p), ...statsAndLevel(p, collection), ...collections(collection), ...equipped(p)];
}
