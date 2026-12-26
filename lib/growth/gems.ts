import { gemName } from "./market";
import type { Market, Profile, Upgrade } from "./types";

type Purchase = { gold: number; items: Record<number, number>; consumes: boolean };

// The installed gem is available at most once and only for its own slot.
// Level 11 needs three level 10s; level 12 needs two level 11s.
export function gemCost(p: Profile, market: Market, row: Upgrade, reuse: boolean, deepCraft=false) {
  const current = p.gems.find(g => g.id === row.index);
  const floor = deepCraft ? 1 : Math.max(1,row.to-2);
  const canUse = current?.source === "roster" && current.tradable && current.level >= floor && current.level === row.from;
  function direct(level: number): Purchase {
    const price = market.prices[gemName(level)];
    return { gold: price > 0 ? price : Infinity, items: {[level]:1}, consumes: false };
  }
  function combine(first: Purchase, rest: Purchase, count: number): Purchase {
    const items = { ...first.items };
    for (const [level, n] of Object.entries(rest.items)) items[+level] = (items[+level] ?? 0) + n * (count - 1);
    return { gold: first.gold + rest.gold * (count-1), items, consumes: first.consumes };
  }
  let buy = direct(floor), withCurrent = buy;
  let synthesis: Purchase | undefined;
  for (let level=floor; level<=row.to; level++) {
    const count = level === 12 ? 2 : 3;
    const item = direct(level);
    if (level > floor) {
      const crafted = combine(buy, buy, count);
      synthesis = canUse && reuse ? combine(withCurrent, buy, count) : crafted;
      buy = item.gold <= crafted.gold ? item : crafted;
      withCurrent = buy.gold <= synthesis.gold ? buy : synthesis;
    }
    if (canUse && level === row.from) withCurrent = { gold:0, items:{}, consumes:true };
  }
  const purchase = direct(row.to);
  const best = reuse && canUse ? withCurrent : buy;
  const gold = Number.isFinite(best.gold) ? Math.round(best.gold) : null;
  const list = Object.entries(best.items).map(([lv,n])=>lv+"레벨 "+n.toLocaleString("ko-KR")+"개").join(", ");
  const method = best.consumes ? "장착 보석 레벨 상승" : best.gold < purchase.gold ? "하위 보석 합성" : "바로 구매";
  return { gold, method, canUse, list, direct: purchase.gold, synthesis: synthesis?.gold, consumes: best.consumes,
    detail: gold === null ? "목표 보석과 합성 재료 시세 확인 필요" :
      method + " · 구매 " + list + (best.consumes ? " · 공유 슬롯 유지" :
        current?.source==="character" ? " · 귀속 보석은 합성하지 않고 교체" : " · 기존 보석 판매금 미차감") };
}
