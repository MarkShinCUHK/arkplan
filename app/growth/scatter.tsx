import { useLayoutEffect, useState } from "react";
import type { Comparison } from "@/lib/growth/cost";
import { plotGroups } from "@/lib/growth/plot-groups";
import { isProgress } from "@/lib/growth/types";
import { label, Modal, num, power } from "./shared";
import { plainKind } from "./use-dashboard";
import s from "./planner.module.css";

/** A round step that splits a length into about four parts. */
function roundStep(length: number) {
  const base = 10 ** Math.floor(Math.log10(length / 4));
  return [1, 2, 2.5, 5, 10].map(n => n * base).find(n => length / n <= 5)!;
}

/** Round scales from zero, the category colours of the board with a key, and names on the best three. */
export function Scatter({ rows, reveal }: { rows: Comparison[]; reveal: (r: Comparison) => void }) {
  const [metric, setMetric] = useState<"gold" | "efficiency">("gold");
  const [active, setActive] = useState("");
  const [plot, setPlot] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [choosing, setChoosing] = useState(false);
  useLayoutEffect(() => {
    if (!plot) return;
    const measure = () => setSize({ width: plot.clientWidth, height: plot.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(plot);
    return () => observer.disconnect();
  }, [plot]);
  const play = rows.every(r => isProgress(r.kind));
  const points = rows.flatMap(r => {
    const x = r[metric];
    return isProgress(r.kind) || x === null ? [] : [{ row: r, x, y: r.gain }];
  });
  if (play) {
    const sorted = [...rows].sort((a,b) => b.gain - a.gain);
    return (
      <div className={s.bars}>
        {sorted.map(r => <button key={r.id} onClick={() => reveal(r)}>
          <span>{label(r)}</span><i style={{ width: (100 * r.gain / sorted[0].gain) + "%" }} />
          <b>+{power(r.gain)}</b>
        </button>)}
      </div>
    );
  }
  if (!points.length) return <div className={s.empty}>가격이 있는 골드 성장 후보가 없습니다.</div>;
  const topX = Math.max(1, ...points.map(p => p.x)), topY = Math.max(.1, ...points.map(p => p.y));
  const stepX = roundStep(topX), stepY = roundStep(topY);
  const maxX = Math.ceil(topX / stepX) * stepX, maxY = Math.ceil(topY / stepY) * stepY;
  const groups = plotGroups(points.map(p => ({ x: p.x / maxX, y: p.y / maxY, row: p.row })), size.width, size.height);
  const cursor = groups.find(g => g.rows.some(r => r.id === active)) ?? groups[0];
  const xTitle = metric === "gold" ? "추가 골드" : "1당 골드";
  const even = (max: number, step: number) => Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step / max);
  const named = [...points].sort((a, b) => (a.row.efficiency ?? Infinity) - (b.row.efficiency ?? Infinity)).slice(0, 3);
  const details = <div className={s.graphItems}>{cursor.rows.map(r =>
    <button type="button" key={r.id} onClick={() => reveal(r)}>
      <b>{label(r)}</b><span>{r.gold === null ? "시세 없음" : num(r.gold) + " G"}</span>
      <strong>+{power(r.gain)}</strong><span>{r.efficiency === null ? "-" : num(r.efficiency) + " G/점"}</span>
    </button>)}</div>;
  const format = (x: number) => x < 10000 ? num(x) : +(x / 10000).toFixed(1) + "만";
  return (
    <div className={s.chart}>
      <div className={s.between}>
        <strong>비용 대비 전투력 상승<small>왼쪽 위에 있을수록 이득입니다</small></strong>
        <div className={s.segment}>
          <button aria-pressed={metric === "gold"} onClick={() => setMetric("gold")}>비용</button>
          <button aria-pressed={metric === "efficiency"} onClick={() => setMetric("efficiency")}>효율</button>
        </div>
      </div>
      <ul className={s.key}>{[...new Set(points.map(p => p.row.kind))].map(kind => <li key={kind}><i data-kind={kind} />{plainKind[kind]}</li>)}
        {named.map(({ row }, i) => <li key={row.id}><button type="button" onClick={() => reveal(row)}>
          <b>{i + 1}위</b>{label(row)}</button></li>)}</ul>
      <div className={s.plot} ref={setPlot}>
        {even(maxX, stepX).map(t =>
          <span className={s.xtick} key={t} style={{ left: 100*t + "%" }}><small>{format(maxX*t)}</small></span>)}
        {even(maxY, stepY).map(t =>
          <span className={s.ytick} key={t} style={{ bottom: 100*t + "%" }}><small>{"+" + +(maxY*t).toFixed(1)}</small></span>)}
        {groups.map(group => {
          const r = group.rows[0], count = group.rows.length;
          return <button type="button" className={s.dot} key={r.id}
            data-kind={group.rows.every(x => x.kind === r.kind) ? r.kind : "mixed"} aria-pressed={cursor === group}
            style={{ left: 100 * group.x + "%", bottom: 100 * group.y + "%" }}
            onMouseEnter={() => setActive(r.id)} onFocus={() => setActive(r.id)}
            onClick={() => { setActive(r.id); if (count === 1) reveal(r); else setChoosing(true); }}
            aria-haspopup={count > 1 ? "dialog" : undefined}
            aria-label={count > 1 ? count + "개 후보 비교: " + group.rows.map(item => label(item)).join(", ")
              : label(r) + " " + xTitle + " " + num(r[metric]!) + ", 전투력 +" + power(r.gain)}>
              {count > 1 && count}
          </button>;
        })}
      </div>
      <div className={s.axis}>{xTitle}</div>
      {details}
      {choosing && <Modal title={"성장 후보 " + cursor.rows.length + "개"} size="wide" onClose={() => setChoosing(false)}>
        {details}
      </Modal>}
    </div>
  );
}
