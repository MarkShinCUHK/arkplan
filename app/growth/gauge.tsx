import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as Press } from "react";
import { ChevronsLeftRight, Gift } from "lucide-react";
import { allCuts, barCells, barPlace, barPower } from "@/lib/growth/thresholds";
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

/** Pixels around a cut where the circle settles on it. */
const pull = 7;

/** Every raid and reward cut on one bar. Orange is now, green is what the plan adds, red is what no gold reaches.
 * The circle is pulled to where the reader wants to be. Until it is let go only the bar follows, the plan comes after. */
export function Gauge({ now, plan, target, limit, aim, arriving, arrived }: {
  now?: number; plan?: number; target?: number | null;
  /** The most that gold alone can reach. Asked when the circle is taken hold of. */
  limit?: () => number;
  /** Sets the combat power to reach, or none when the circle is put back. */
  aim?: (power: number | null) => void;
  /** Right after a search the bar fills from the left, once. */
  arriving?: boolean; arrived?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const grip = useRef<{ id: number; from: number; offset: number | undefined; moved: boolean } | null>(null);
  const [held, setHeld] = useState<{ power: number; limit: number }>();
  const from = now ?? 0, wanted = held?.power ?? Math.max(from, plan ?? 0, target ?? 0);
  const reached = Math.max(from, held ? Math.min(held.power, held.limit) : plan ?? 0);
  const at = barPlace(from), here = barPlace(wanted), short = wanted > reached;
  const next = now === undefined ? undefined : allCuts.find(t => t.cut > now), stop = allCuts.find(t => t.cut === wanted);
  const cell = here * barCells;

  /** The combat power under the pointer. A narrow screen shows the bar in two rows, and the nearer one counts. */
  function under(x: number, y: number) {
    const rows = Array.from(root.current!.children).map(row => ({ window: row.getBoundingClientRect(), bar: row.firstElementChild!.getBoundingClientRect() }))
      .filter(r => r.window.height > 0);
    const away = ({ window: w }: typeof rows[number]) => Math.max(w.top - y, y - w.bottom, 0);
    const { window: w, bar } = rows.reduce((a, b) => away(b) < away(a) ? b : a);
    const spot = (Math.min(w.right, Math.max(w.left, x)) - bar.left) / bar.width * barCells, near = Math.round(spot);
    const cut = Math.abs(spot - near) * bar.width / barCells < pull ? allCuts[near - 1]?.cut : undefined;
    return Math.max(from, cut ?? Math.round(barPower(spot / barCells)));
  }
  function hold(e: Press<HTMLElement>, offset?: number) {
    if (!aim || !limit || now === undefined || e.button || grip.current) return;
    grip.current = { id: e.pointerId, from: e.clientX, offset, moved: false };
    root.current!.setPointerCapture(e.pointerId);
    // A press on the line brings the circle there. A press on the circle itself waits for a move.
    setHeld({ power: offset === undefined ? under(e.clientX, e.clientY) : wanted, limit: limit() });
  }
  function move(e: Press) {
    const press = grip.current;
    if (press?.id !== e.pointerId || !held) return;
    if (!press.moved && press.offset !== undefined && Math.abs(e.clientX - press.from) < 3) return;
    press.moved = true;
    const power = under(e.clientX - (press.offset ?? 0), e.clientY);
    if (power !== held.power) setHeld({ ...held, power });
  }
  function release(e: Press, keep: boolean) {
    const press = grip.current;
    if (press?.id !== e.pointerId) return;
    grip.current = null;
    setHeld(undefined);
    if (keep && held && (press.moved || press.offset === undefined)) aim!(held.power > from ? held.power : null);
  }
  function step(e: KeyboardEvent) {
    const to = e.key === "ArrowRight" || e.key === "ArrowUp" ? allCuts.find(t => t.cut > wanted)?.cut ?? wanted
      : e.key === "ArrowLeft" || e.key === "ArrowDown" ? allCuts.findLast(t => t.cut < wanted && t.cut > from)?.cut ?? null
      : e.key === "Home" ? null : undefined;
    if (to === undefined) return;
    e.preventDefault();
    aim!(to);
  }

  const bar = <div className={g.bar}>
    <div className={g.track} aria-hidden="true">
      <i className={g.short} style={{ transform: `scaleX(${here})` }} />
      <i className={g.plan} style={{ transform: `scaleX(${barPlace(reached)})` }} />
      <i className={g.fill} style={{ transform: `scaleX(${at})` }} onAnimationEnd={arrived} />
    </div>
    {aim && <div className={g.rail} title="끌어서 목표 전투력을 정하세요" onPointerDown={e => hold(e)} />}
    {now !== undefined && <>
      <div className={g.home} style={{ transform: `translateX(${at * 100}%)` }} data-left={wanted > from || undefined} aria-hidden="true" />
      <div className={g.tip} data-end={here === 1 || undefined} style={{ transform: `translateX(${here * 100}%)` }}>
        <b role="slider" tabIndex={aim ? 0 : undefined} aria-label="목표 전투력" aria-valuemin={Math.floor(from)} aria-valuemax={allCuts[allCuts.length - 1].cut} aria-valuenow={wanted}
          aria-valuetext={num(wanted) + (wanted === from ? ", 지금 전투력" : short ? ", 골드로는 " + num(reached) + "까지" : "")}
          onKeyDown={aim && step} title={held ? undefined : "끌어서 목표 전투력을 정하세요"}
          onPointerDown={e => { const box = e.currentTarget.getBoundingClientRect(); hold(e, e.clientX - box.left - box.width / 2); }}>
          <ChevronsLeftRight size={13} aria-hidden="true" /></b>
        {held && <span className={g.says} style={{ translate: `-${(cell < rowCells ? cell / rowCells : (cell - rowCells) / (barCells - rowCells)) * 100}%` }}>
          <b>{num(wanted)}</b>{wanted === from ? "지금 전투력" : stop?.label ?? ""}
          {wanted > from && (short ? <em data-short="true">최대 {num(held.limit)}</em> : <em>+{num(wanted - from)}</em>)}</span>}
      </div>
    </>}
    <div className={g.cuts}>{allCuts.map(t => {
      const done = now !== undefined && t.cut <= now, space = t.label.lastIndexOf(" ");
      const inside = <><b>{num(t.cut)}</b>
        <span>{t.kind === "reward" && <Gift size={11} aria-hidden="true" />}<i>{t.label.slice(0, space)}</i></span> <span><i>{t.label.slice(space + 1)}</i></span></>;
      const props = {
        className: g.cut, "data-kind": t.kind, "data-done": done || undefined, "data-next": t === next || undefined,
        style: done ? { animationDelay: passes(barPlace(t.cut) / at) + "ms" } : undefined
      };
      return aim && !done ? <button key={t.kind + t.cut} type="button" {...props} aria-pressed={target === t.cut} onClick={() => aim(t.cut)}
        aria-label={t.label + " " + num(t.cut)} title={t.label + " " + num(t.cut) + "까지 가장 싼 조합 찾기"}>{inside}</button>
        : <div key={t.kind + t.cut} {...props} title={t.label + " " + num(t.cut) + (done ? ", 넘었어요" : "")}>{inside}</div>;
    })}</div>
  </div>;

  return <div className={g.gauge} ref={root} role="group" aria-label="레이드 입장 전투력과 보상 구간" data-arriving={arriving || undefined} data-waiting={now === undefined || undefined}
    data-held={!!held || undefined} data-state={short ? "short" : wanted > from ? "plan" : undefined}
    onPointerMove={move} onPointerUp={e => release(e, true)} onPointerCancel={e => release(e, false)}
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
