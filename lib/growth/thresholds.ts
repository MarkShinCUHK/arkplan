/**
 * Minimum combat power to enter, from the official notice of 2026-12-23.
 * The notice of 2026-12-30 (/News/Notice/Views/13645) removed the item level condition.
 */
export const entrySource = "https://cdn-lostark.game.onstove.com/uploadfiles/97f8fbe1de1f40a4ad8fd25d347c96f4.html";
export const difficulties = ["노말", "하드", "마스터", "나이트메어"];
export const raids = [
  { name: "지평의 성당", cuts: [1000, 2350, 3900] },
  { name: "세르카", cuts: [1250, 2650, 4400, 6900] },
  { name: "벨가르딘", cuts: [2000, 3400, 5700, 8800] }
];

/** The official rule: 보상 전투력 counts owned engravings and the best 아크 그리드 so far, the rest as equipped. */
export const rewardRule = "https://lostark.game.onstove.com/News/Notice/Views/13623#anchor-1797899501328";
/**
 * Combat power brackets that 모험가 의뢰 and the chests of 지옥 share. Two community tables
 * agree on every cut (2026-12-30). The official notices confirm nine steps.
 * gold: one 의뢰. bars: gold bars of a step 10 지옥 chest.
 */
export const rewardSources = [
  { name: "로아업 모험가 의뢰", url: "https://loaup.com/information/adventurer-request" },
  { name: "로아지지 지옥 보상", url: "https://loagg.com/hell" }
];
export const rewards = [
  { cut: 0, gold: 1400, bars: 45500 },
  { cut: 1100, gold: 1500, bars: 50000 },
  { cut: 2200, gold: 1700, bars: 59000 },
  { cut: 4750, gold: 1800, bars: 73000 },
  { cut: 6100, gold: 1900, bars: 96000 },
  { cut: 7500, gold: 2100, bars: 109000 },
  { cut: 9600, gold: 2200, bars: 123000 },
  { cut: 12700, gold: 2400, bars: 137000 },
  { cut: 16100, gold: 2500, bars: 160000 }
];

export type Threshold = { kind: "entry" | "reward"; label: string; cut: number };
export const entries: Threshold[] = raids.flatMap(({ name, cuts }) => cuts.map((cut, i) =>
  ({ kind: "entry" as const, label: name + " " + difficulties[i], cut }))).sort((a, b) => a.cut - b.cut);
export const rewardSteps: Threshold[] = rewards.slice(1).map(({ cut }, i) =>
  ({ kind: "reward" as const, label: "보상 " + (i + 2) + "단계", cut }));

/** Every cut of both kinds, lowest first. */
export const allCuts: Threshold[] = [...entries, ...rewardSteps].sort((a, b) => a.cut - b.cut);

/** One cell per cut and half a cell behind the last one. */
export const barCells = allCuts.length + .5;

/**
 * Where a combat power sits on the bar, from 0 to 1. The cuts lie from 100 to 3,400 apart, so to scale
 * the low ones would cover each other. Every cut ends a cell of the same width instead, and only
 * the place inside a cell follows the points.
 */
export function barPlace(power: number) {
  const passed = allCuts.filter(t => t.cut <= power).length, next = allCuts[passed];
  if (!next) return 1;
  const from = passed ? allCuts[passed - 1].cut : 0;
  return (passed + Math.max(0, power - from) / (next.cut - from)) / barCells;
}

/** The combat power at a place on the bar, the way back from barPlace. Behind the last cut the bar has no more points. */
export function barPower(place: number) {
  const cell = Math.min(1, Math.max(0, place)) * barCells, passed = Math.min(Math.floor(cell), allCuts.length);
  const from = passed ? allCuts[passed - 1].cut : 0, next = allCuts[passed];
  return next ? from + (cell - passed) * (next.cut - from) : from;
}

/** Reward step of a combat power, from 1. The profile does not give 보상 전투력, so with the current power this is an estimate. */
export function rewardStep(power: number) {
  return rewards.filter(r => r.cut <= power).length;
}

/** The next few goals of either kind, nearest first. */
export function nextGoals(power: number) {
  const ahead = (list: Threshold[], n: number) => list.filter(t => t.cut > power).slice(0, n);
  return [...ahead(entries, 2), ...ahead(rewardSteps, 1)].sort((a, b) => a.cut - b.cut);
}
