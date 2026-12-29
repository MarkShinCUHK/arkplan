import Image from "next/image";
import { useEffect, useState } from "react";
import { Hammer, RotateCcw } from "lucide-react";
import { bestCosts, type Refining } from "@/lib/growth/refine";
import { Energy, Inventory, Strategies, money } from "./refine-controls";
import { normalizeMarket } from "@/lib/growth/market";
import { isWeapon, type Market } from "@/lib/growth/types";
import { num } from "./shared";
import s from "./planner.module.css";

const parts = [[0,"무기"], [34,"완갑"], [1,"방어구"], [36,"허리띠"]] as const;
const stages = Array.from({ length: 26 }, (_, i) => i);

export function Refinement({settings, update}: {settings: Refining; update:(v:Refining)=>void}) {
  const [market, setMarket] = useState<Market>();
  const [index, setIndex] = useState(36);
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(15);
  const [owned, setOwned] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/growth/market", { signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error();
        const data = await res.json() as Pick<Market, "prices" | "updated">;
        if (!data.prices) throw new Error();
        setMarket({ ...normalizeMarket(), ...data });
      })
      .catch(() => { if (!controller.signal.aborted) setMarket(normalizeMarket()); });
    return () => controller.abort();
  }, []);

  const prices = market ?? normalizeMarket();
  const target = { index, from, to };
  const cost = bestCosts(target, prices, owned, settings).at(-1)!;
  const controls = { settings, update, market:prices };
  return (
    <section className={s.quick}>
      <div className={s.between}>
        <h2><Hammer size={21} />슬롯 재련</h2>
        <button className={s.icon} title="재련 조건 초기화" aria-label="재련 조건 초기화"
          onClick={() => { setIndex(36); setFrom(0); setTo(15); setOwned(false); }}><RotateCcw size={17} /></button>
      </div>
      <div className={s.quickBody}>
        <div>
          <div className={s.part}>
            {parts.map(([id, name]) => <button key={id} onClick={() => setIndex(id)}
              aria-pressed={index === id}>{name}</button>)}
          </div>
          <div className={s.stages}>
            <label>현재 단계
              <select value={from} onChange={e => {
                const v = Number(e.target.value);
                setFrom(v); setTo(Math.max(to, v + 1));
              }}>{stages.slice(0,25).map(v => <option key={v} value={v}>{v}단계</option>)}</select>
            </label>
            <label>목표 단계
              <select value={to} onChange={e => setTo(Number(e.target.value))}>
                {stages.slice(from+1).map(v => <option key={v} value={v}>{v}단계</option>)}
              </select>
            </label>
          </div>
          <Energy index={index} settings={settings} update={update}/>
          <label className={s.owned}><input type="checkbox" checked={owned}
            onChange={e => setOwned(e.target.checked)} />재련 재료 보유 (누름 골드만)</label>
          <Inventory {...controls} groups={["재련"]}/>
        </div>
        <div className={s.preview} aria-live="polite">
          <div className={s.between}>
            <span>추가 골드</span>
            <strong>{cost.gold !== null ? num(cost.gold) + " G" : market ? "시세 없음" : "시세 조회 중"}</strong>
          </div>
          <div className={s.between}>
            <span>총비용 (보유 재료 포함)</span><b>{money(cost.value)}</b>
          </div>
          <div className={s.between}>
            <span>누름 골드 · 평균 {cost.tries.toFixed(1)}회</span><b>{num(cost.fees)} G</b>
          </div>
          {cost.goods.map((m,i) => {
            const icon = prices.icons?.[m.name] ?? (i===2 ? null :
              "https://cdn-lostark.game.onstove.com/efui_iconatlas/use/use_15_" + (i===1 ? 163 : isWeapon(index) ? 232 : 233) + ".png");
            return <div key={m.name} className={s.material}>
              {icon && <Image unoptimized src={icon} alt="" width={32} height={32} />}
              <span>{m.name}<small>평균 {num(m.amount)}개 · 구매 {num(m.buy)}개</small></span>
              <b>{money(m.cost)}</b>
            </div>;
          })}
        </div>
      </div>
      <Strategies {...controls} row={target} owned={owned} />
      <div className={s.quickFoot}>
        <span>{market && !market.updated ? "거래소 시세 미수신 · 단가를 직접 입력할 수 있습니다." : "거래소 최저가 기준 · 실제 운에 따라 달라질 수 있습니다."}</span>
        {market?.updated && <span>시세 {new Date(market.updated).toLocaleString("ko-KR", {
          timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false
        })} KST</span>}
      </div>
    </section>
  );
}
