import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { Hammer, PackageOpen, RotateCcw } from "lucide-react";
import { refineCosts, type Refining } from "@/lib/growth/refine";
import { Inventory, money, supplyIcon } from "./refine-controls";
import { StageList, StageView } from "./refine-stage";
import { normalizeMarket } from "@/lib/growth/market";
import type { Market } from "@/lib/growth/types";
import { Modal, num } from "./shared";
import { ToolTitle } from "./tool-title";
import { useDraft } from "./use-draft";
import f from "./refine.module.css";
import s from "./planner.module.css";

const parts = [[0,"무기"], [34,"완갑"], [1,"방어구"], [36,"허리띠"]] as const;
const stages = Array.from({ length: 26 }, (_, i) => i);

export function Refinement({settings, update}: {settings: Refining; update:(v:Refining)=>void}) {
  const [market, setMarket] = useState<Market>();
  const [index, setIndex] = useState(36);
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(15);
  const [picked, setPicked] = useState(1);
  const [owned, setOwned] = useState(false);
  const [supplies, setSupplies] = useState(false);
  const draft = useDraft(settings, update);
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

  const prices = useMemo(() => market ?? normalizeMarket(), [market]);
  const costs = useMemo(() => refineCosts({ index, from, to }, prices, owned, settings), [index, from, to, prices, owned, settings]);
  const cost = costs.at(-1)!;
  // The stage being looked at stays inside the range.
  const stage = Math.min(to, Math.max(from + 1, picked));
  const rows = costs.map((x, i) => ({ to: from + 1 + i, gold: x.steps[i].gold, sum: x.gold }));
  return (
    <section className={f.tool}>
      <div className={s.between}>
        <ToolTitle topic="refine" alone><Hammer size={21} />슬롯 재련</ToolTitle>
        <div className={f.toolButtons}>
          <button type="button" className={f.stock} onClick={() => setSupplies(true)}><PackageOpen size={16} />가진 재료와 가격</button>
          <button className={s.icon} title="재련 조건 초기화" aria-label="재련 조건 초기화"
            onClick={() => { setIndex(36); setFrom(0); setTo(15); setPicked(1); setOwned(false); }}><RotateCcw size={17} /></button>
        </div>
      </div>
      <div className={f.toolBody}>
        <div className={f.set}>
          <div className={s.part}>
            {parts.map(([id, name]) => <button key={id} onClick={() => setIndex(id)}
              aria-pressed={index === id}>{name}</button>)}
          </div>
          <div className={s.stages}>
            <label>현재 단계
              <select value={from} onChange={e => {
                const v = Number(e.target.value);
                setFrom(v); setTo(Math.max(to, v + 1)); setPicked(v + 1);
              }}>{stages.slice(0,25).map(v => <option key={v} value={v}>{v}단계</option>)}</select>
            </label>
            <label>목표 단계
              <select value={to} onChange={e => setTo(Number(e.target.value))}>
                {stages.slice(from+1).map(v => <option key={v} value={v}>{v}단계</option>)}
              </select>
            </label>
          </div>
          <label className={s.owned}><input type="checkbox" checked={owned}
            onChange={e => setOwned(e.target.checked)} />재련 재료 보유 (누름 골드만)</label>
          <div className={f.sum} aria-live="polite">
            <div><span>{from} → {to}단계 골드</span>
              <strong>{cost.gold !== null ? num(cost.gold) + " G" : market ? "시세 없음" : "시세 조회 중"}</strong></div>
            <div><span>가진 재료까지 값으로 치면</span><b>{money(cost.value)}</b></div>
            <div><span>누르는 골드 · 평균 {num(cost.tries)}회</span><b>{num(cost.fees)} G</b></div>
            {cost.goods.map(m => <div key={m.name}>
              <Image unoptimized src={supplyIcon(prices, m.name)} alt="" width={28} height={28} />
              <span>{m.name}<small>평균 {num(m.amount)}개{m.amount - m.buy >= 1 && " · 살 것 " + num(m.buy) + "개"}</small></span>
              <b>{money(m.cost)}</b>
            </div>)}
          </div>
          <small>{market && !market.updated ? "거래소 시세를 받지 못했습니다. 단가를 직접 넣을 수 있습니다." : "거래소 최저가로 계산합니다."}
            {market?.updated && <> 시세 {new Date(market.updated).toLocaleString("ko-KR", {
              timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false
            })}</>}</small>
        </div>
        <StageList rows={rows} picked={stage} pick={setPicked} />
        <StageView index={index} from={from} to={stage} market={prices} settings={settings} draft={draft} owned={owned} />
      </div>
      {supplies && <Modal title="가진 재료와 가격" size="wide" onClose={() => setSupplies(false)}>
        <Inventory market={prices} draft={draft} done={() => setSupplies(false)} groups={["재련"]} />
      </Modal>}
    </section>
  );
}
