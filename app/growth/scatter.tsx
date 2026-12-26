import { useState } from "react";
import type { Comparison } from "@/lib/growth/cost";
import { isProgress } from "@/lib/growth/types";
import { label, num, power } from "./shared";
import s from "./planner.module.css";

export function Scatter({ rows, reveal }: { rows: Comparison[]; reveal: (r: Comparison) => void }) {
  const [metric, setMetric] = useState<"gold" | "efficiency">("gold");
  const [active, setActive] = useState("");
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
  const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x));
  const minY = Math.min(...points.map(p => p.y)), maxY = Math.max(...points.map(p => p.y));
  const range = (v: number, low: number, high: number) => high === low ? 50 : 100 * (v-low)/(high-low);
  const groups = new Map<string, Comparison[]>();
  for (const p of points) {
    const key = p.x + ":" + p.y;
    groups.set(key, [...(groups.get(key) ?? []), p.row]);
  }
  const cursor = groups.get(active) ?? Array.from(groups.values())[0];
  const xTitle = metric === "gold" ? "추가 지출" : "전투력 1당 총비용";
  const ticks = [0, .25, .5, .75, 1];
  const format = (x: number) => x < 10000 ? num(x) : +(x / 10000).toFixed(1) + "만";
  return (
    <div className={s.chart}>
      <div className={s.between}>
        <strong>골드 성장 · 전투력 상승</strong>
        <div className={s.segment}>
          <button aria-pressed={metric === "gold"} onClick={() => setMetric("gold")}>비용</button>
          <button aria-pressed={metric === "efficiency"} onClick={() => setMetric("efficiency")}>효율</button>
        </div>
      </div>
      <div className={s.plot}>
        {(minX === maxX ? [.5] : ticks).map(t =>
          <span className={s.xtick} key={t} style={{ left: 100*t + "%" }}><small>{format(minX+(maxX-minX)*t)}</small></span>)}
        {(minY === maxY ? [.5] : ticks).map(t =>
          <span className={s.ytick} key={t} style={{ bottom: 100*t + "%" }}><small>{power(minY+(maxY-minY)*t)}</small></span>)}
        {Array.from(groups).map(([key, group]) => {
          const r = group[0];
          return <button className={s.dot} key={key} data-kind={r.kind} aria-pressed={cursor === group}
            style={{ left: range(r[metric]!, minX, maxX) + "%", bottom: range(r.gain, minY, maxY) + "%" }}
            onMouseEnter={() => setActive(key)} onFocus={() => setActive(key)}
            onClick={() => { setActive(key); if (group.length === 1) reveal(r); }}
            aria-label={label(r) + " " + xTitle + " " + num(r[metric]!) + ", 전투력 +" + power(r.gain)}>
              {group.length > 1 ? group.length : ""}
          </button>;
        })}
      </div>
      <div className={s.axis}>{xTitle}</div>
      <div className={s.graphItems}>
        {cursor.map(r => <button key={r.id} onClick={() => reveal(r)}>
          <b>{label(r)}</b><span>{num(r[metric]!)} G</span><strong>+{power(r.gain)}</strong>
        </button>)}
      </div>
    </div>
  );
}
