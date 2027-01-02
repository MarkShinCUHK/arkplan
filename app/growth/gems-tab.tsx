import { useEffect, useMemo, useState } from "react";
import { Gem, RotateCcw } from "lucide-react";
import { gemName, normalizeMarket } from "@/lib/growth/market";
import type { Market } from "@/lib/growth/types";
import { digits, num } from "./shared";
import { money } from "./refine-controls";
import { ToolTitle } from "./tool-title";
import s from "./planner.module.css";
import f from "./infusion.module.css";

const levels = Array.from({ length: 12 }, (_, i) => i + 1);

type BestPath = { cost: number; method: "buy" | "craft"; parts: Record<number, number>; direct: number };

function solveFromFloor(target: number, prices: Record<number, number>, floor: number): { best: BestPath; craftOnly: number | null } {
  const memo: Record<number, BestPath> = {};
  for (let lv = floor; lv <= target; lv++) {
    const direct = prices[lv] > 0 ? prices[lv] : Infinity;
    let best: BestPath = { cost: direct, method: "buy", parts: { [lv]: 1 }, direct };
    const need = lv === 12 ? 2 : 3;
    if (lv > floor && Number.isFinite(memo[lv - 1]?.cost)) {
      const prev = memo[lv - 1];
      const craftCost = prev.cost * need;
      if (craftCost < best.cost) {
        const parts: Record<number, number> = {};
        for (const [k, cnt] of Object.entries(prev.parts)) parts[+k] = cnt * need;
        best = { cost: craftCost, method: "craft", parts, direct };
      }
    }
    memo[lv] = best;
  }
  const need = target === 12 ? 2 : 3;
  const craftOnly = target > floor && Number.isFinite(memo[target - 1]?.cost)
    ? memo[target - 1].cost * need : null;
  return { best: memo[target], craftOnly };
}

function solveGems(prices: Record<number, number>, deepCraft: boolean): Record<number, { best: BestPath; craftOnly: number | null }> {
  const out: Record<number, { best: BestPath; craftOnly: number | null }> = {};
  for (const lv of levels) {
    out[lv] = solveFromFloor(lv, prices, deepCraft ? 1 : Math.max(1, lv - 2));
  }
  return out;
}

export function StandaloneGems() {
  const [market, setMarket] = useState<Market>();
  const [target, setTarget] = useState(10);
  const [deepCraft, setDeepCraft] = useState(false);
  const [custom, setCustom] = useState<Record<number, string>>({});

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/growth/market?gems=1", { signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error();
        const data = await res.json() as Market;
        if (!controller.signal.aborted) setMarket({ ...normalizeMarket(), ...data });
      })
      .catch(() => { if (!controller.signal.aborted) setMarket(normalizeMarket()); });
    return () => controller.abort();
  }, []);

  const unitPrices = useMemo(() => {
    const out: Record<number, number> = {};
    for (const lv of levels) {
      const override = custom[lv];
      if (override !== undefined && override !== "") out[lv] = Number(override);
      else out[lv] = market?.prices[gemName(lv)] ?? 0;
    }
    return out;
  }, [market, custom]);

  const solved = useMemo(() => solveGems(unitPrices, deepCraft), [unitPrices, deepCraft]);
  const pick = solved[target].best;
  const craftOnly = solved[target].craftOnly;
  const direct = Number.isFinite(pick.direct) ? pick.direct : null;
  const bestCost = Number.isFinite(pick.cost) ? Math.round(pick.cost) : null;
  const diff = direct !== null && bestCost !== null ? Math.round(direct - bestCost) : 0;
  const recipeText = Object.entries(pick.parts)
    .sort((a, b) => +a[0] - +b[0])
    .map(([lv, cnt]) => `${lv}레벨 ${num(cnt)}개`)
    .join(" + ");

  return (
    <section className={s.quick + " " + f.root} aria-label="보석 합성 계산">
      <div className={s.between}>
        <ToolTitle topic="gems" alone><Gem size={20} />보석 합성 · 시세 비교</ToolTitle>
        <button className={s.icon} title="입력 초기화" aria-label="입력 초기화"
          onClick={() => { setTarget(10); setDeepCraft(false); setCustom({}); }}>
          <RotateCcw size={16} />
        </button>
      </div>
      <div className={f.body + " " + f.space}>
        <div className={f.inputs}>
          <label>목표 보석 레벨
            <select aria-label="목표 보석 레벨" value={target} onChange={e => setTarget(+e.target.value)}>
              {levels.slice(1).map(lv => (
                <option key={lv} value={lv}>{gemName(lv)}</option>
              ))}
            </select>
          </label>
          <label className={s.owned}>
            <input type="checkbox" checked={deepCraft} onChange={e => setDeepCraft(e.target.checked)} />
            1레벨부터 합성 비교
          </label>
          <p className={f.meta}>
            광휘(1~10레벨)와 성휘 11레벨은 하위 3개, 성휘 12레벨은 11레벨 2개를 합성합니다.
            캐릭터별 전투력 상승과 원정대 합산 효율은 위에서 캐릭터를 조회하면 볼 수 있습니다.
          </p>
        </div>
        <div className={f.results} aria-live="polite">
          <div className={f.verdict}>
            <strong>
              {bestCost === null ? (market ? "시세 확인 필요" : "시세 조회 중")
                : pick.method === "craft" ? "하위 보석 합성 유리" : "바로 구매 유리"}
            </strong>
            <span>{gemName(target)} 기준{diff > 0 ? ` · 바로 구매보다 ${num(diff)} G 절약` : ""}</span>
          </div>
          <div className={f.comparison}>
            <div data-win={bestCost !== null && pick.method === "buy"}>
              <span>바로 구매</span><b>{money(direct)}</b>
            </div>
            <div data-win={bestCost !== null && pick.method === "craft"}>
              <span>하위 보석 합성</span><b>{money(craftOnly !== null ? Math.round(craftOnly) : null)}</b>
            </div>
          </div>
          {bestCost !== null && (
            <p>추천 구성: <b>{recipeText}</b> (총 {money(bestCost)})</p>
          )}
        </div>
      </div>

      <h3>1~12레벨 거래소 최저가 · 단가 수정</h3>
      <div className={f.distribution} data-gems="true">
        <table>
          <thead>
            <tr>
              <th>보석</th>
              <th>거래소 최저가 (직접 입력)</th>
              <th>추천 방식</th>
              <th>예상 최소 비용</th>
            </tr>
          </thead>
          <tbody>
            {levels.map(lv => {
              const row = solved[lv].best;
              const mPrice = market?.prices[gemName(lv)];
              const val = custom[lv] ?? "";
              return (
                <tr key={lv} data-active={lv === target}>
                  <td><button type="button" onClick={() => setTarget(lv)}>{lv}레벨 · {lv >= 11 ? "성휘" : "광휘"}</button></td>
                  <td>
                    <input
                      aria-label={`${gemName(lv)} 가격`}
                      inputMode="numeric"
                      style={{ width: 120, height: 32, padding: "0 8px", textAlign: "right", borderRadius: 6 }}
                      placeholder={mPrice ? num(mPrice) : market ? "시세 없음" : "조회 중"}
                      value={val ? num(+val) : ""}
                      onChange={e => setCustom({ ...custom, [lv]: digits(e.target.value) })}
                    />
                  </td>
                  <td>{Number.isFinite(row.cost) ? (row.method === "craft" ? "하위 합성" : "바로 구매") : "-"}</td>
                  <td>{Number.isFinite(row.cost) ? money(Math.round(row.cost)) : "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className={s.quickFoot}>
        <a href="https://lostark.game.onstove.com/GameGuide/Pages/보석" target="_blank" rel="noreferrer">공식 보석 합성 기준</a>
        <span>{market?.gemsUpdated
          ? `보석 시세 ${new Date(market.gemsUpdated).toLocaleString("ko-KR", {
            timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false
          })} KST`
          : market ? "보석 시세 미수신 · 직접 입력 가능" : "시세 조회 중"}</span>
      </div>
    </section>
  );
}
