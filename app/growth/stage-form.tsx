import { useState, type ReactNode } from "react";
import { Plus, RotateCcw } from "lucide-react";
import type { Comparison } from "@/lib/growth/cost";
import { leadsTo } from "@/lib/growth/stages";
import { Graded } from "./graded";
import { digits, num, power } from "./shared";
import type { DashboardView } from "./use-dashboard";
import s from "./planner.module.css";

/** The foot of a popup with stages: the price of the chosen one typed by hand, what it gives, and the way into the plan.
 * name says up to where, such as 13단계까지. */
export function StageForm({ d, path, name, from, add, blocked, children }: {
  d: DashboardView; path: Comparison; name: string; /** The stage now. Without it the row says itself what it changes. */ from?: string; add: () => void; /** Why it cannot be added. */ blocked?: string; children?: ReactNode;
}) {
  const [drafts, setDrafts] = useState<Record<number, string | undefined>>({});
  const typed = drafts[path.to];
  const price = typed ?? path.gold?.toString() ?? "", planned = d.selected.get(path.id) ?? 0;
  function set(gold?: number) {
    d.setPrice(path, gold);
    setDrafts(prev => ({ ...prev, [path.to]: undefined }));
  }
  return <form onSubmit={e => { e.preventDefault(); if (typed) set(Number(typed)); }}>
    <label>{name} 골드 직접 입력
      <input inputMode="numeric" value={price ? num(+price) : ""} placeholder="골드" onChange={e => {
        const value = digits(e.target.value);
        setDrafts(prev => ({ ...prev, [path.to]: value }));
      }} /></label>
    <button disabled={!typed}>적용</button>
    {path.manual && <button type="button" onClick={() => set()}><RotateCcw size={14} />시세로 되돌리기</button>}
    {children}
    <span>{from === undefined ? <Graded parts={d.stretch(path)} /> : from + " → " + d.stageLabel(path, path.to) + "단계"} <b data-down={path.gain < 0 || undefined}>{path.gain < 0 ? "-" : "+"}{power(Math.abs(path.gain))}</b> ({path.percent.toFixed(2)}%)</span>
    <button type="button" className={s.primary} disabled={!!blocked} onClick={() => {
      if (typed) set(Number(typed));
      add();
    }}>{blocked ?? <><Plus size={16} />{typed ? num(+typed) + " G로" : name + (leadsTo(path.kind, path.to, planned) ? "만" : "")} 담기</>}</button>
  </form>;
}
