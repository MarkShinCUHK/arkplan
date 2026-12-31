import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { landAt, landTime, lastCut, rewindAt, runAt, shakeAt, viewAt } from "@/lib/growth/power-run";
import { allCuts } from "@/lib/growth/thresholds";
import { num, power } from "./shared";
import c from "./power-run.module.css";

/** One stretch of the motion. draw gets 0 to 1 and the milliseconds since the stretch began. */
type Beat = { time: number; draw?: (t: number, ms: number) => void };

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Seconds the picture shakes after the hit. */
const shaking = .7;
/** Said where the run catches on the last score. */
const question = "내 캐릭터는 어디쯤?";
/** Points per millisecond at which the streak behind the runner is full and the small strokes have blurred away. */
const full = 12;
/** After a drag the reader keeps the view for this long before it goes back to the runner. */
const patience = 4000;

/**
 * A line far longer than its window, true to scale and without an end. Left alone, a runner goes from 0 faster and faster until it
 * catches on the last score.
 * Once the typed name is found, it fills from the left to where that character stands.
 */
export function PowerRun({ now, typed, checking }: { now?: number; typed: boolean; checking?: boolean }) {
  const view = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLElement>(null), runner = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null);
  const streak = useRef<HTMLElement>(null), strokes = useRef<HTMLElement>(null);
  const digits = useRef<HTMLElement>(null), caption = useRef<HTMLSpanElement>(null);
  /** Outlives a change of mode, so a new motion starts from where the last one was. */
  const at = useRef(0);
  const found = now !== undefined;

  // Before paint, so the last frame is cancelled together with the page when a result opens.
  useLayoutEffect(() => {
    const box = view.current!, stage = box.closest("section"), marks = [...world.current!.querySelectorAll<HTMLElement>("[data-cut]")];
    let look = 0, held: number | undefined, wait = 0, seen = true, frame = 0, last = 0, step = 0, beat = 0, spent = 0;

    function draw(pos: number, { x = 0, y = 0, back = 0, text }: { x?: number; y?: number; back?: number; text?: string } = {}) {
      const speed = step ? Math.min(1, Math.abs(pos - at.current) / step / full) : 0;
      at.current = pos;
      const start = track.current!.offsetLeft, length = fill.current!.offsetWidth, wide = box.clientWidth;
      const spot = start + pos / lastCut * length - back;
      const cam = Math.min(Math.max(0, world.current!.offsetWidth - wide), Math.max(0, viewAt(spot + back, wide, world.current!.offsetWidth, .42) + look));
      world.current!.style.transform = `translate3d(${x - cam}px, ${y}px, 0)`;
      fill.current!.style.transform = `scaleX(${Math.max(0, spot - start) / length})`;
      runner.current!.style.transform = `translate3d(${spot}px, 0, 0)`;
      streak.current!.style.opacity = String(speed);
      strokes.current!.style.opacity = String(1 - speed);
      // Clear of the faded edges.
      const half = digits.current!.offsetWidth / 2 + wide * .07;
      head.current!.style.transform = `translate3d(${Math.min(wide - half, Math.max(half, spot - cam)) + x}px, ${y}px, 0) translateX(-50%)`;
      digits.current!.textContent = found ? power(pos) : num(Math.round(pos));
      caption.current!.textContent = text ?? allCuts.findLast(t => t.cut <= pos)?.label ?? "0점부터";
      for (const m of marks) m.toggleAttribute("data-done", Number(m.dataset.cut) <= pos);
    }
    const hit = (on: boolean) => [box, stage].forEach(e => e?.toggleAttribute("data-hit", on));

    const from = at.current;
    const rewind = (start: number, time: number): Beat => ({ time, draw: t => draw(start * (1 - rewindAt(t))) });
    let beats: Beat[], again = -1;
    if (found) {
      const next = allCuts.find(t => t.cut > now), said = next ? next.label + "까지 " + num(Math.ceil(next.cut - now)) : "모든 구간을 넘었어요";
      beats = [
        ...from > 0 ? [rewind(from, 350)] : [],
        { time: landTime(now), draw: t => draw(now * landAt(t)) },
        { time: 1, draw: () => { draw(now, { text: said }); box.toggleAttribute("data-landed", true); } }
      ];
      if (still()) beats = beats.slice(-1);
    } else if (typed || still()) beats = [from > 0 && !still() ? rewind(from, 450) : { time: 1, draw: () => draw(0) }];
    else {
      beats = [
        ...from > 0 ? [rewind(from, 700)] : [], { time: 900, draw: () => draw(0) },
        { time: 3800, draw: t => draw(lastCut * runAt(t)) },
        // Everything holds for a moment at the hit, then shakes. The two together are what makes it feel solid.
        { time: 90, draw: () => { draw(lastCut, { text: question }); hit(true); } },
        { time: shaking * 1000, draw: (_, ms) => draw(lastCut, { ...shakeAt(ms / 1000, shaking), text: question }) },
        { time: 1900, draw: () => draw(lastCut, { text: question }) },
        { time: 1000, draw: t => { hit(false); draw(lastCut * (1 - rewindAt(t))); } },
        { time: 4200, draw: () => draw(0) }
      ];
      again = beats.length - 6;
    }

    const redraw = () => draw(at.current, { text: caption.current!.textContent ?? undefined });
    const moving = () => beats[beat] || look !== 0;
    function tick(time: number) {
      // A tab that was in the background goes on where it stopped instead of jumping ahead.
      step = Math.min(50, time - (last || time));
      last = time;
      if (held !== undefined || wait > 0) wait -= held === undefined ? step : 0;
      else {
        if (look) {
          look = Math.abs(look) < 1 || still() ? 0 : look * .86;
          if (!beats[beat]) redraw();
        }
        spent += step;
        while (beats[beat] && spent >= beats[beat].time) {
          beats[beat].draw?.(1, beats[beat].time);
          spent -= beats[beat].time;
          beat = beat + 1 === beats.length && again >= 0 ? again : beat + 1;
        }
        beats[beat]?.draw?.(spent / beats[beat].time, spent);
      }
      if (moving() && seen) frame = requestAnimationFrame(tick);
    }
    function wake() {
      cancelAnimationFrame(frame);
      last = 0;
      if (moving()) frame = requestAnimationFrame(tick);
    }

    // The line can be pulled to look at the rest of it.
    const down = (e: PointerEvent) => {
      if (e.button) return;
      held = e.clientX;
      box.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (held === undefined) return;
      const room = world.current!.offsetWidth - box.clientWidth, base = viewAt(runner.current!.getBoundingClientRect().left - world.current!.getBoundingClientRect().left, box.clientWidth, world.current!.offsetWidth, .42);
      look = Math.min(room - base, Math.max(-base, look + held - e.clientX));
      held = e.clientX;
      redraw();
    };
    const up = () => {
      if (held === undefined) return;
      held = undefined;
      wait = patience;
      wake();
    };
    box.addEventListener("pointerdown", down);
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);
    const watch = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) wake();
    });
    watch.observe(box);
    const size = new ResizeObserver(() => { if (!beats[beat]) redraw(); });
    size.observe(box);
    wake();
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      size.disconnect();
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", up);
      hit(false);
      box.toggleAttribute("data-landed", false);
    };
  }, [now, found, typed]);

  return <div ref={view} className={c.view} data-found={found || undefined} data-checking={checking || undefined} role="group" aria-label="레이드 입장 전투력과 보상 구간">
    <div ref={head} className={c.head} aria-hidden="true"><strong ref={digits} /><span ref={caption} /></div>
    <div ref={world} className={c.world} style={{ "--last": lastCut } as CSSProperties}>
      <div ref={track} className={c.track}><i ref={fill} /><u ref={strokes} /></div>
      {allCuts.map(t => {
        const space = t.label.lastIndexOf(" ");
        return <div key={t.cut} className={c.mark} data-cut={t.cut} data-kind={t.kind} data-end={t.cut === lastCut || undefined} style={{ "--cut": t.cut } as CSSProperties}>
          <span><b>{num(t.cut)}</b><small>{t.kind === "reward" ? t.label : <>{t.label.slice(0, space)}<br />{t.label.slice(space + 1)}</>}</small></span></div>;
      })}
      <div ref={runner} className={c.runner} aria-hidden="true"><i ref={streak} /><b /></div>
    </div>
  </div>;
}
