import { useState } from "react";
import type { Comparison } from "@/lib/growth/cost";
import { isProgress } from "@/lib/growth/types";
import { label, num, power } from "./shared";
import { plainKind } from "./use-dashboard";
import s from "./planner.module.css";

/** A round step that splits a length into about four parts. */
function roundStep(length: number) {
  const base = 10 ** Math.floor(Math.log10(length / 4));
  return [1, 2, 2.5, 5, 10].map(n => n * base).find(n => length / n <= 5)!;
}

/** clear: round scales from zero, the category colours of the board with a key, and names on the best three. */
export function Scatter({ rows, reveal, clear }: { rows: Comparison[]; reveal: (r: Comparison) => void; clear?: boolean }) {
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
  const topX = Math.max(...points.map(p => p.x)), topY = Math.max(...points.map(p => p.y));
  const stepX = roundStep(topX), stepY = roundStep(topY);
  const minX = clear ? 0 : Math.min(...points.map(p => p.x)), maxX = clear ? Math.ceil(topX / stepX) * stepX : topX;
  const minY = clear ? 0 : Math.min(...points.map(p => p.y)), maxY = clear ? Math.ceil(topY / stepY) * stepY : topY;
  const range = (v: number, low: number, high: number) => high === low ? 50 : 100 * (v-low)/(high-low);
  const groups = new Map<string, Comparison[]>();
  for (const p of points) {
    const key = p.x + ":" + p.y;
    groups.set(key, [...(groups.get(key) ?? []), p.row]);
  }
  const cursor = groups.get(active) ?? Array.from(groups.values())[0];
  const xTitle = metric === "gold" ? "추가 골드" : "1당 골드";
  const ticks = [0, .25, .5, .75, 1];
  const even = (max: number, step: number) => Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step / max);
  const ticksX = clear ? even(maxX, stepX) : minX === maxX ? [.5] : ticks, ticksY = clear ? even(maxY, stepY) : minY === maxY ? [.5] : ticks;
  const named = clear ? [...points].sort((a, b) => (a.row.efficiency ?? Infinity) - (b.row.efficiency ?? Infinity)).slice(0, 3).map(p => p.row.id) : [];
  // A place goes beside its point, on the first side that no other point or place takes.
  const spots = Array.from(groups.values()).map(g => ({ id: g[0].id, best: g.some(r => named.includes(r.id)), x: range(g[0][metric]!, minX, maxX), y: range(g[0].gain, minY, maxY) }));
  const taken = spots.map(p => ({ x: p.x, y: p.y })), sides = new Map<string, string>();
  for (const p of spots) {
    if (!p.best) continue;
    const at = ([["right", 5, 0], ["left", -5, 0], ["top", 0, 7], ["bottom", 0, -7]] as const).map(([side, x, y]) => ({ side, x: p.x + x, y: p.y + y }));
    const place = at.find(a => a.x < 98 && a.x > 1 && a.y < 98 && a.y > 1 && !taken.some(o => Math.abs(o.x - a.x) < 4.5 && Math.abs(o.y - a.y) < 5.5)) ?? at[2];
    taken.push(place); sides.set(p.id, place.side);
  }
  const format = (x: number) => x < 10000 ? num(x) : +(x / 10000).toFixed(1) + "만";
  return (
    <div className={clear ? s.chart + " " + s.clearChart : s.chart}>
      <div className={s.between}>
        <strong>비용 대비 전투력 상승{clear && <small>왼쪽 위에 있을수록 이득입니다</small>}</strong>
        <div className={s.segment}>
          <button aria-pressed={metric === "gold"} onClick={() => setMetric("gold")}>비용</button>
          <button aria-pressed={metric === "efficiency"} onClick={() => setMetric("efficiency")}>효율</button>
        </div>
      </div>
      {clear && <ul className={s.key}>{[...new Set(points.map(p => p.row.kind))].map(kind => <li key={kind}><i data-kind={kind} />{plainKind[kind]}</li>)}
        {named.map((id, i) => <li key={id}><b>{i + 1}위</b>{label(points.find(p => p.row.id === id)!.row)}</li>)}</ul>}
      <div className={s.plot}>
        {ticksX.map(t =>
          <span className={s.xtick} key={t} style={{ left: 100*t + "%" }}><small>{format(minX+(maxX-minX)*t)}</small></span>)}
        {ticksY.map(t =>
          <span className={s.ytick} key={t} style={{ bottom: 100*t + "%" }}><small>{clear ? "+" + +(maxY*t).toFixed(1) : power(minY+(maxY-minY)*t)}</small></span>)}
        {Array.from(groups).map(([key, group]) => {
          const r = group[0];
          return <button className={s.dot} key={key} data-kind={r.kind} aria-pressed={cursor === group}
            style={{ left: range(r[metric]!, minX, maxX) + "%", bottom: range(r.gain, minY, maxY) + "%" }}
            onMouseEnter={() => setActive(key)} onFocus={() => setActive(key)}
            onClick={() => { setActive(key); if (group.length === 1) reveal(r); }}
            aria-label={label(r) + " " + xTitle + " " + num(r[metric]!) + ", 전투력 +" + power(r.gain)}>
              {group.length > 1 ? group.length : ""}
              {sides.has(r.id) && <small data-side={sides.get(r.id)}>{named.flatMap((id, i) => group.some(x => x.id === id) ? [i + 1] : []).join("·")}위</small>}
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
