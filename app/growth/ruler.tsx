import type { CSSProperties } from "react";
import { Flag, Gift } from "lucide-react";
import { cutsAround, roomFor } from "@/lib/growth/route";
import { num } from "./shared";
import c from "./ruler.module.css";

/** Where the character stands among the cuts. The filled needle is now, the hollow one is the plan. */
export function Ruler({ now, plan, target, pick }: { now?: number; plan?: number; target?: number | null; pick?: (cut: number) => void }) {
  const cuts = cutsAround(now ?? 4000);
  const low = Math.min(cuts[0].cut, now ?? Infinity), high = Math.max(cuts[cuts.length - 1].cut, plan ?? 0);
  const pad = (high - low) * .13;
  const place = (n: number) => (n - low + pad) / (high - low + pad * 2) * 100;
  const at = (n: number) => ({ "--at": place(n).toFixed(2) + "%" }) as CSSProperties;
  // Names that fit a wide, a middle and a phone-size ruler. A cut without a name keeps its mark and its tooltip.
  const rooms = ([["wide", 10.5], ["middle", 15], ["small", 28]] as const).map(([name, gap]) => ({ name, shown: roomFor(cuts, place, gap, now) }));
  return <div className={c.ruler} role="group" aria-label="입장 전투력과 보상 구간">
    <div className={c.scale} aria-hidden="true">
      {now !== undefined && <i className={c.filled} style={at(now)} />}
    </div>
    {cuts.map(x => {
      const done = now !== undefined && x.cut <= now;
      const inside = <><span>{x.kind === "entry" ? <Flag size={12} /> : <Gift size={12} />}{x.label}</span><b>{num(x.cut)}</b></>;
      const props = { className: c.cut, style: at(x.cut), "data-kind": x.kind, "data-done": done, "data-room": rooms.filter(r => r.shown.has(x)).map(r => r.name).join(" ") };
      return pick && !done ? <button key={x.kind + x.cut} type="button" {...props} aria-pressed={target === x.cut} onClick={() => pick(x.cut)}
        title={x.label + " " + num(x.cut) + "까지 가장 싼 조합 찾기"}>{inside}</button> : <div key={x.kind + x.cut} {...props} title={x.label + " " + num(x.cut)}>{inside}</div>;
    })}
    {now !== undefined && <i className={c.needle} style={at(now)} aria-hidden="true" />}
    {plan !== undefined && plan > (now ?? 0) && <i className={c.needle} data-plan="true" style={at(plan)} aria-hidden="true" />}
  </div>;
}
