import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { Gift } from "lucide-react";
import { allCuts, barCells, barPlace } from "@/lib/growth/thresholds";
import { num, power } from "./shared";
import g from "./gauge.module.css";

/** Cells in the first of two rows on a narrow screen: ten cuts and half a cell, so no score sits on the fold. */
const rowCells = 10.5;
/** How long the bar takes to fill after a search. The number beside it counts for as long. */
export const sweep = 1200;
/** How long both take to a corrected value, and the green part to a new plan. */
const correction = 600;
/** The same curve as --sweep-ease in the stylesheet, and when it has covered a share of the way. */
const eased = (time: number) => 1 - (1 - time) ** 3;
export const passes = (share: number) => Math.round(sweep * (1 - (1 - share) ** (1 / 3)));

/** Every raid and reward cut on one bar. Orange is now, green is what the plan adds. */
export function Gauge({ now, plan, target, pick, arriving, arrived }: {
  now?: number; plan?: number; target?: number | null; pick?: (cut: number) => void;
  /** Right after a search the bar fills from the left, once. */
  arriving?: boolean; arrived?: () => void;
}) {
  const at = now === undefined ? 0 : barPlace(now), reach = plan === undefined ? at : Math.max(at, barPlace(plan));
  const next = now === undefined ? undefined : allCuts.find(t => t.cut > now);
  // The word over the needle keeps inside the row when the needle stands at either end of one.
  const cell = at * barCells, near = (x: number) => cell >= x && cell < x + .5;
  const side = near(0) || near(rowCells) ? "right" : near(rowCells - .5) || near(barCells - .5) || cell === barCells ? "left" : undefined;

  const bar = <div className={g.bar}>
    <div className={g.track} aria-hidden="true" title="구간마다 같은 너비로 그렸어요">
      <i className={g.plan} style={{ transform: `scaleX(${reach})` }} />
      <i className={g.fill} style={{ transform: `scaleX(${at})` }} onAnimationEnd={arrived} />
      <i className={g.cells} />
    </div>
    {now !== undefined && <div className={g.tip} data-side={side} style={{ transform: `translateX(${at * 100}%)` }} aria-hidden="true"><b>지금</b></div>}
    <div className={g.cuts}>{allCuts.map(t => {
      const done = now !== undefined && t.cut <= now, space = t.label.lastIndexOf(" ");
      const inside = <><b>{num(t.cut)}</b>
        <span>{t.kind === "reward" && <Gift size={11} aria-hidden="true" />}<i>{t.label.slice(0, space)}</i></span> <span><i>{t.label.slice(space + 1)}</i></span></>;
      const props = {
        className: g.cut, "data-kind": t.kind, "data-done": done || undefined, "data-next": t === next || undefined,
        style: done ? { animationDelay: passes(barPlace(t.cut) / at) + "ms" } : undefined
      };
      return pick && !done ? <button key={t.kind + t.cut} type="button" {...props} aria-pressed={target === t.cut} onClick={() => pick(t.cut)}
        aria-label={t.label + " " + num(t.cut)} title={t.label + " " + num(t.cut) + "까지 가장 싼 조합 찾기"}>{inside}</button>
        : <div key={t.kind + t.cut} {...props} title={t.label + " " + num(t.cut) + (done ? " · 넘었어요" : "")}>{inside}</div>;
    })}</div>
  </div>;

  return <div className={g.gauge} role="group" aria-label="레이드 입장 전투력과 보상 구간" data-arriving={arriving || undefined} data-waiting={now === undefined || undefined}
    style={{ "--cells": barCells, "--row": rowCells, "--sweep": sweep + "ms", "--correction": correction + "ms" } as CSSProperties}>
    {/* The same bar twice. A wide screen shows the first one whole, a narrow one half of each, so nothing has to be scrolled to. */}
    <div className={g.row} data-here={cell < rowCells || undefined}>{bar}</div>
    <div className={g.row} data-here={cell >= rowCells || undefined}>{bar}</div>
  </div>;
}

/** Counts in step with the bar: up from zero after a search, and on from the old value when the roster check corrects it.
 *  The text React renders is always the final one. */
export function Count({ value, run }: { value: number; run: boolean }) {
  const ref = useRef<HTMLSpanElement>(null), shown = useRef(run ? 0 : value);
  useLayoutEffect(() => {
    const node = ref.current, from = shown.current;
    if (!node || from === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shown.current = value;
      return;
    }
    const start = performance.now(), length = from ? correction : sweep;
    let frame = 0;
    const draw = (time: number) => {
      const t = Math.min(1, Math.max(0, time - start) / length);
      shown.current = t < 1 ? from + (value - from) * eased(t) : value;
      node.textContent = power(shown.current);
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    draw(start);
    return () => {
      cancelAnimationFrame(frame);
      node.textContent = power(value);
    };
  }, [value]);
  return <span ref={ref}>{power(value)}</span>;
}
