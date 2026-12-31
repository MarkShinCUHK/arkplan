import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { attemptRows, stageAttempts, typeStock, type AttemptRow, type Refining } from "@/lib/growth/refine";
import type { Comparison } from "@/lib/growth/cost";
import { inSpan, type Span } from "@/lib/growth/stages";
import type { Market } from "@/lib/growth/types";
import { Calculate, Energy, money, short, StockMissing, supplyIcon } from "./refine-controls";
import type { Draft } from "./use-draft";
import { digits, num, power } from "./shared";
import f from "./refine.module.css";

const ways = ["best", "none", "always"] as const;
/** Rows one table holds before a second one stands beside it. */
const half = 14;
const count = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: n < 100 ? 1 : 0 });
/** The style sheet makes the rows as high as this many of them allow. */
const rowCount = (n: number) => ({ "--rows": n }) as CSSProperties;
/** Cut, not rounded: 99.96% is not yet certain. */
const percent = (n: number, places: number) => (Math.floor(n * 10 ** places + 1e-6) / 10 ** places).toFixed(places) + "%";

function Attempts({ rows, boost, aid }: { rows: AttemptRow[]; boost: number; aid: string }) {
  return <table className={f.attempts}>
    <thead><tr><th>시도</th><th>장인의 기운</th><th>추가 재료</th><th>성공</th><th title="여기까지 눌렀을 때 붙었을 확률">누적</th><th>비용</th></tr></thead>
    <tbody>{rows.map(r => <tr key={r.start} data-last={r.chance === 100}>
      <th scope="row">{r.start}{r.end > r.start && "~" + r.end}회</th>
      <td>{percent(r.energy, 2)}</td>
      <td>{r.chance === 100 ? "장기백" : r.boosted ? aid + " " + boost + (r.end > r.start ? "개씩" : "개") : "없음"}</td>
      <td>{r.chance}%</td>
      <td>{percent(r.done, 1)}</td>
      <td>{Number.isFinite(r.cost) ? num(r.cost) : "-"}</td>
    </tr>)}</tbody>
  </table>;
}

/** One stage press by press: what it takes on average, what it takes at worst, and every attempt until then. */
export function StageView({ index, from, to, market, settings, draft, owned }: {
  index: number; from: number; to: number; owned: boolean; market: Market; settings: Refining;
  /** What the reader has. settings may hold less, after the parts that come first. */
  draft: Draft;
}) {
  const { held, now: typed } = draft;
  const [way, setWay] = useState<typeof ways[number]>("best");
  const all = useMemo(() => stageAttempts({ index, from, to }, market, owned, settings), [index, from, to, market, owned, settings]);
  const now = all[way], aid = short(now.aid);
  const names = { best: "최적", none: aid + " 없이", always: aid + " 매번" };
  const rows = attemptRows(now.attempts, half * 2);
  const split = rows.length > half ? Math.ceil(rows.length / 2) : rows.length;
  const bundle = rows[0].end;
  const left = now.goods.filter(g => held.stock[g.name] && (settings.stock[g.name] ?? 0) < held.stock[g.name]!);
  return <div className={f.stage}>
    <div className={f.ways} role="group" aria-label="재료 넣는 방식">
      {ways.map(k => <button key={k} type="button" aria-pressed={k === way} onClick={() => setWay(k)}>
        {names[k]}<b>{money(all[k].value)}</b>
      </button>)}
    </div>
    <div className={f.need}>
      <div><span>{to - 1} → {to}단계</span>
        {now.goods.map(g => <span key={g.name}><Image unoptimized src={supplyIcon(market, g.name)} alt="" width={24} height={24} />{short(g.name)}</span>)}
        <span>누르는 골드</span></div>
      <div><span>평균 {count(now.tries)}회<b>{money(now.gold)}</b></span>
        {now.goods.map(g => <span key={g.name}>{count(g.amount)}</span>)}<span>{num(now.fees)}</span></div>
      <div><span>장기백 {now.guaranteed}회<b>{Number.isFinite(now.ceiling) ? money(now.ceiling) : "시세 없음"}</b></span>
        {now.most.map((n, i) => <span key={i}>{num(n)}</span>)}<span>{num(now.fee * now.guaranteed)}</span></div>
      <div><span>가진 재료{!owned && now.goods.every(g => typed.stock[g.name] === undefined) && <StockMissing />}</span>
        {now.goods.map(g => <input key={g.name} inputMode="numeric" placeholder="0" aria-label={g.name + " 가진 수량"}
          disabled={owned && g.name !== now.aid} readOnly={draft.percent !== undefined} value={typed.stock[g.name] !== undefined ? num(typed.stock[g.name]!) : ""}
          onKeyDown={e => { if (e.key === "Enter") void draft.calculate(); }}
          onChange={e => draft.type(typeStock(typed, g.name, digits(e.target.value)))} />)}
        <span>{draft.pending && <Calculate draft={draft} />}</span></div>
    </div>
    <div className={f.odds}>
      <span>기본 {now.chance}% · {aid} {now.boost}개를 넣으면 {now.chance * 2}%{bundle > 1 && " · " + bundle + "회씩 묶어서 표시"}</span>
      {to === from + 1 ? <Energy index={index} draft={draft} /> : <span>장인의 기운 0%부터</span>}
    </div>
    <div className={f.tables} data-split={rows.length > split} style={rowCount(split)}>
      <Attempts rows={rows.slice(0, split)} boost={now.boost} aid={aid} />
      {rows.length > split && <Attempts rows={rows.slice(split)} boost={now.boost} aid={aid} />}
    </div>
    {now.value !== null && now.gold !== null && now.value - now.gold >= 1 && <p>맨 위 금액은 가진 재료도 값으로 친 총비용이고, 표의 골드는 가진 재료를 빼고 실제로 쓰는 돈입니다.</p>}
    {!!left.length && <p>앞 부위가 쓰고 남은 {left.map(g => short(g.name) + " " + num(settings.stock[g.name] ?? 0) + "개").join(" · ")}로 계산했습니다.</p>}
    {all.best.gold === null && <p className={f.warn}>시세가 없는 재료가 있습니다. 가진 재료와 가격에서 단가를 넣으면 계산합니다.</p>}
  </div>;
}

export type StageRow = { to: number; gain?: number; gold: number | null; sum: number | null };

/** The stages of an upgrade, each with what it adds to the one before. */
export const stageRows = (paths: Comparison[]): StageRow[] => paths.map((r, i) => {
  const before = i ? paths[i - 1] : { gold: 0, gain: 0 };
  return { to: r.to, gain: r.gain - before.gain, sum: r.gold, gold: r.gold === null || before.gold === null || r.gold < before.gold ? null : r.gold - before.gold };
});

/** Every stage still ahead. Choosing one shows how it is pressed. */
export function StageList({ rows, picked, span, pick, limit = Infinity }: {
  rows: StageRow[]; picked: number; span?: Span; pick: (to: number) => void; limit?: number;
}) {
  const list = useRef<HTMLDivElement>(null);
  // On a phone the list scrolls, so bring the stage it opens at under the header. The popup has a size only once it is shown.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const box = list.current!, open = box.querySelector("[aria-pressed=true]"), head = box.firstElementChild!;
      if (open) box.scrollTop += open.getBoundingClientRect().top - head.getBoundingClientRect().bottom;
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const gains = rows.some(r => r.gain !== undefined);
  return <div ref={list} className={f.stages} data-gains={gains} style={rowCount(rows.length)} role="group" aria-label="단계 고르기">
    <div><span>단계</span>{gains && <span>전투력</span>}<span>평균 비용</span><span>누적 비용</span></div>
    {rows.map(r => <button key={r.to} type="button" aria-pressed={r.to === picked} data-span={inSpan(span, r.to) || undefined} onClick={() => pick(r.to)}>
      <span>{r.to - 1} → {r.to}</span>
      {gains && <span className={f.up}>+{power(r.gain ?? 0)}</span>}
      <span>{r.gold === null ? "-" : num(r.gold)}</span>
      <span data-over={(r.sum ?? 0) > limit}>{r.sum === null ? "시세 없음" : num(r.sum)}</span>
    </button>)}
  </div>;
}
