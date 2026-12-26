import type { Market } from "./types";

export type Item = {
  Grade?: string;
  Icon?: string;
  Name: string;
  BundleCount?: number;
  CurrentMinPrice: number;
  YDayAvgPrice?: number;
};
export type Feed = { updateTime: string; items: Item[] };

export function gemName(level: number) {
  return level + "레벨 " + (level >= 11 ? "성휘" : "광휘") + "의 보석";
}

export function normalizeMarket(materials?: Feed, books?: Feed): Market {
  const prices: Record<string, number> = {};
  const icons: Record<string,string> = {};
  const flagged = new Set<string>();
  for (const item of [...(materials?.items ?? []), ...(books?.items ?? [])]) {
    const bundle = item.BundleCount ?? 1;
    if (!(bundle > 0) || !Number.isFinite(item.CurrentMinPrice) || item.CurrentMinPrice <= 0) continue;
    if (item.Icon?.startsWith("https://cdn-lostark.game.onstove.com/efui_iconatlas/")) icons[item.Name] = item.Icon;
    prices[item.Name] = Math.min(prices[item.Name] ?? Infinity, item.CurrentMinPrice / bundle);
    if (item.YDayAvgPrice && item.CurrentMinPrice < item.YDayAvgPrice * 0.3) flagged.add(item.Name);
  }
  for (let level = 2; level <= 12; level++) {
    if (prices[gemName(level)] <= prices[gemName(level - 1)]) flagged.add(gemName(level));
  }
  for (const name of flagged) delete prices[name];
  return {
    prices, icons, flagged: [...flagged],
    updated: materials?.updateTime ?? null, booksUpdated: books?.updateTime ?? null
  };
}
