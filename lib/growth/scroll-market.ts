import { accessories, scrollName } from "./infusion";

export type InfusionMarket = {
  core: number | null; relicCore: number | null; coreAt: string | null;
  prices: Record<string, number>; updated: string | null;
};

type Listing = { name: string; bundleCount: number; unitPrice: number };
type ScrollFeed = { updatedAt: string; items: Listing[] };
const names = new Set(accessories.flatMap(part => Array.from({length: 6}, (_, i) => scrollName(part, i + 1))));

export function scrollPrices(data?: ScrollFeed, now = Date.now()) {
  const prices: Record<string, number> = {};
  const age = now - Date.parse(data?.updatedAt ?? "");
  if (!data || !(age >= -300_000 && age < 3600_000) || !Array.isArray(data.items)) {
    return { prices, updated: null };
  }
  for (const row of data.items) {
    if (!row || !names.has(row.name) || row.bundleCount !== 1 ||
        !Number.isSafeInteger(row.unitPrice) || row.unitPrice <= 0) continue;
    prices[row.name] = Math.min(prices[row.name] ?? Infinity, row.unitPrice);
  }
  return { prices, updated: Object.keys(prices).length ? data.updatedAt : null };
}
