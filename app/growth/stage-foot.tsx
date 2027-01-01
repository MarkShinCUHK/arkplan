import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import type { Comparison } from "@/lib/growth/cost";
import { leadsTo } from "@/lib/growth/stages";
import { Graded } from "./graded";
import { power } from "./shared";
import type { DashboardView } from "./use-dashboard";
import s from "./planner.module.css";

/** The foot of a popup with stages: what the chosen one gives, and the way into the plan.
 * name says up to where, such as 13단계까지. */
export function StageFoot({ d, path, name, from, add, blocked, children }: {
  d: DashboardView; path: Comparison; name: string; /** The stage now. Without it the row says itself what it changes. */ from?: string; add: () => void; /** Why it cannot be added. */ blocked?: string; children?: ReactNode;
}) {
  const planned = d.selected.get(path.id) ?? 0;
  return <footer>
    {children}
    <span>{from === undefined ? <Graded parts={d.stretch(path)} /> : from + " → " + d.stageLabel(path, path.to) + "단계"} <b data-down={path.gain < 0 || undefined}>{path.gain < 0 ? "-" : "+"}{power(Math.abs(path.gain))}</b> ({path.percent.toFixed(2)}%)</span>
    <button type="button" className={s.primary} disabled={!!blocked} onClick={add}>
      {blocked ?? <><Plus size={16} />{name + (leadsTo(path.kind, path.to, planned) ? "만" : "")} 담기</>}</button>
  </footer>;
}
