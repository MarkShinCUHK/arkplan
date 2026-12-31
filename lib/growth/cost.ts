import { gemCost } from "./gems";
import { bestCosts, cores, initialRefining, type Refining, type RefinementCost } from "./refine";
export { expectedTries, refineCost } from "./refine";
import { coresPerTry, fee, infusionCost, infusionTime } from "./infusion";
import { scoreModel } from "./projection";
import { estimate } from "./power";
import { coreSteps } from "./dealer";
import { optionLabel, optionsOf } from "./options";
import { polishItems } from "./polish-stages";
import { polishGroup } from "./polish";
import { tuningOf } from "./tune";
import { isProgress, isRelic, isWeapon, Market, Profile, Quote, Upgrade } from "./types";

// Tries depend on the two phases alone, and stock searches ask for them again and again.
const timings = new Map<string, ReturnType<typeof infusionTime>>();
function phaseTime(from: number, to: number) {
  const key = from + ":" + to;
  const known = timings.get(key) ?? infusionTime(from, to, 0, 1, true);
  timings.set(key, known);
  return known;
}

function phaseCost(row: Upgrade, market: Market, owned: boolean, settings: Refining): Quote {
  const special = isRelic(row.index);
  const material = cores[Number(special)];
  const price = settings.prices[material] ?? market.prices[material];
  const charge = special ? 3000 : fee;
  // The first infusion of a bare item always ends at phase 1.
  const first = row.from === 0 ? 1 : 0;
  const timing = phaseTime(Math.max(1, row.from), row.to);
  const tries = timing.tries + first, amount = tries * coresPerTry;
  const held = settings.stock[material] ?? 0, opening = first * coresPerTry;
  const buy = owned ? 0 : Math.max(0, opening - held) +
    infusionCost(timing, Math.max(0, held - opening), null, null, charge).missing;
  const value = tries * charge + amount * price;
  const total = tries * charge + (buy > 0 ? buy * price : 0);
  return {
    value: Number.isFinite(value) ? Math.round(value) : null,
    gold: Number.isFinite(total) ? Math.round(total) : null,
    remaining: { ...settings.stock, [material]: owned ? held : Math.max(0, held - (amount - buy)) },
    detail: "평균 " + tries.toFixed(1) + "회 · " + material + " " + Math.round(amount) + "개" +
      (held && !owned ? " (구매 " + Math.round(buy) + "개)" : "") + " · 위상 기본 효과만 반영"
  };
}

/** Rolls all three lines again until they are good enough. The phase and what it gains on the way stay out of it. */
function optionCost(p: Profile, row: Upgrade, market: Market, owned: boolean, settings: Refining): Quote {
  const special = isRelic(row.index), material = cores[Number(special)], charge = special ? 3000 : fee;
  const { phase, stages } = optionsOf(p, row.index)!, goal = stages[row.to - 1];
  const timing = infusionTime(phase, phase, 0, goal.chance), price = settings.prices[material] ?? market.prices[material];
  const held = settings.stock[material] ?? 0, amount = timing.tries * coresPerTry;
  const buy = owned ? 0 : infusionCost(timing, held, null, null, charge).missing;
  const value = timing.tries * charge + amount * price, total = timing.tries * charge + (buy > 0 ? buy * price : 0);
  return {
    value: Number.isFinite(value) ? Math.round(value) : null,
    gold: Number.isFinite(total) ? Math.round(total) : null,
    remaining: { ...settings.stock, [material]: owned ? held : Math.max(0, held - (amount - buy)) },
    detail: (goal.lines ? optionLabel(goal) + "만큼 좋은 옵션이" : "지금보다 좋은 옵션이") + " 나올 때까지 평균 " + timing.tries.toFixed(1) + "회 · " +
      material + " " + Math.round(amount).toLocaleString("ko-KR") + "개" + (held && !owned ? " (구매 " + Math.round(buy).toLocaleString("ko-KR") + "개)" : "") + " · 변성 제외"
  };
}

export function quote(p: Profile, market: Market, row: Upgrade, owned: boolean,
  settings = initialRefining, reuse = false, computed?: RefinementCost): Quote & { refinement?: RefinementCost; source?: string } {
  const steps = row.to - row.from;
  switch (row.kind) {
    case "polish": {
      const g = p.gear.find(g => g.id === row.index)!;
      const items = polishItems(g, row.to);
      return {
        gold: items.reduce((sum, x) => sum + (isWeapon(g.id) ? 5000 : 1500) * (x.grade === "고대" ? 3 : 1) * x.fed, 0),
        items: items.reduce((sum, x) => sum + x.fed + x.worn, 0),
        detail: items.map(x => (x.worn ? "갈아낄 " + x.grade + " 장비 1개" : "") + (x.worn && x.fed ? "와 " : "") +
          (x.fed ? "연마 재료로 같은 부위 " + x.grade + " 장비 " + x.fed + "개" : "")).join(", ") +
          (items.some(x => x.grade === "고대" && x.fed) ? " · 새로 열리는 효과는 평균으로 계산" : "")
      };
    }
    case "tune": {
      const lines = tuningOf(p, row.index).slice(0, row.to), stones = lines.reduce((sum, x) => sum + x.stones, 0);
      return {
        gold: Math.round(stones * (isWeapon(row.index) ? 1000 : 300)), items: stones,
        detail: "고대 " + polishGroup(row.index) + " 조율석 평균 " + stones.toFixed(1) + "개 · " + lines.map(x => x.line + "번째 줄").join(", ") + " 효과를 지금보다 좋은 것으로 변환"
      };
    }
    case "option": return optionCost(p, row, market, owned, settings);
    case "slot": return { gold: null, detail: "각인 비법서와 실링 소모 · " + steps + "단계 확정 성장" };
    case "core": {
      const core = p.combat?.arkGrid?.cores?.[row.index];
      const list = core ? coreSteps(core.name) : [];
      const cur = list[row.from], nxt = list[row.to];
      return {
        gold: null,
        detail: (cur ? cur.label : "") + " → " + (nxt ? nxt.label : row.to) + " · 젬 효과 유지, 코어 변경 비용 직접 입력"
      };
    }
    case "avatar": {
      const info = p.avatarSlots?.[row.index];
      if (p.avatarSlots?.length === 4 && info) {
        const grade = row.to >= 2 ? "전설" : "영웅";
        const entry = market.avatars?.[info.slot + ":" + grade];
        return {
          gold: entry ? Math.round(entry.price) : null,
          detail: entry
            ? `${p.job} ${grade} ${info.slot} 최저가 · ${entry.name}`
            : `${p.job} ${grade} ${info.slot} 거래소 시세 없음 (직접 입력)`,
          source: entry ? "거래소 최저가" : undefined
        };
      }
      return {
        gold: null,
        detail: "아바타 주스탯 +" + row.from + "% → +" + row.to + "% (부위별 최대 2%, 합계 최대 8%)"
      };
    }
    case "phase": {
      const cost=phaseCost(row,market,owned,settings);
      if ((p.role==="dealer" || scoreModel(p)) && p.gear.find(g=>g.id===row.index)?.effects?.length)
        cost.detail=cost.detail.replace("위상 기본 효과만 반영","저장 옵션 유지");
      return cost;
    }
    case "refine": {
      const refinement = computed ?? bestCosts(row, market, owned, settings).at(-1)!;
      return { gold: refinement.gold, value: refinement.value, detail: refinement.detail, refinement, remaining: refinement.remaining };
    }
    case "gem": {
      const cost = gemCost(p, market, row, reuse, settings.deepCraft);
      return { gold: cost.gold, detail: cost.detail, source: cost.method };
    }
    case "book": {
      const item = "유물 " + row.name + " 각인서";
      const price = market.prices[item];
      const count = steps * 5;
      return {
        gold: price ? Math.round(price * count) : null,
        detail: item + " " + count + "개" + (market.flagged.includes(item) ? " · 시세 이상, 가격 확인 필요"
          : !price ? " · 시세 없음" : " · 보유분 미차감")
      };
    }
  }
}

export function evaluate(p: Profile, market: Market, row: Upgrade, owned: boolean, manual?: number,
  settings = initialRefining, reuse = false, computed?: RefinementCost) {
  const result = estimate(p, [row]);
  const cost = quote(p, market, row, owned, settings, reuse, computed);
  const gold = manual ?? cost.gold;
  const value = manual ?? (cost.value === undefined ? gold : cost.value);
  const efficiency = !isProgress(row.kind) && value !== null && result.gain > 0 ? value / result.gain : null;
  return { ...row, ...result, ...cost, manual: manual !== undefined, gold, value, efficiency };
}

export type Comparison = ReturnType<typeof evaluate>;

export function allTargets(p: Profile, market: Market, base: Upgrade, owned: boolean,
  prices: Record<string, number | undefined> = {}, settings: Refining = initialRefining, reuse = false) {
  const costs = base.kind === "refine" ? bestCosts({...base, to:base.max}, market, owned, settings) : null;
  return Array.from({ length: base.max - base.min + 1 }, (_, i) => {
    const to = base.min + i;
    return evaluate(p, market, { ...base, to }, owned, prices[base.id + ":" + to], settings, reuse, costs?.[i]);
  });
}
