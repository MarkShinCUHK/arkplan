import { useState, type ReactNode } from "react";
import { Plus, RotateCcw } from "lucide-react";
import type { Comparison } from "@/lib/growth/cost";
import { leadsTo } from "@/lib/growth/stages";
import { digits, num, power } from "./shared";
import type { DashboardView } from "./use-dashboard";
import s from "./planner.module.css";

/** The foot of a popup with stages: the price of the chosen one typed by hand, what it gives, and the way into the plan.
 * name says up to where, such as 13단계까지. */
export function StageForm({ d, path, name, from, add, children }: {
  d: DashboardView; path: Comparison; name: string; /** The stage now. Without it the row says itself what it changes. */ from?: string; add: () => void; children?: ReactNode;
}) {
  const [typed, setTyped] = useState<string>();
  const price = typed ?? path.gold?.toString() ?? "", planned = d.selected.get(path.id) ?? 0;
  function set(gold?: number) {
    d.setPrice(path, gold);
    setTyped(undefined);
  }
  return <form onSubmit={e => { e.preventDefault(); if (price) set(Number(price)); }}>
    <label>{name} 골드 직접 입력
      <input inputMode="numeric" value={price ? num(+price) : ""} placeholder="골드" onChange={e => setTyped(digits(e.target.value))} /></label>
    <button disabled={!price || typed === undefined}>적용</button>
    {path.manual && <button type="button" onClick={() => set()}><RotateCcw size={14} />시세로 되돌리기</button>}
    {children}
    <span>{from === undefined ? d.stretch(path) : from + " → " + d.stageLabel(path, path.to) + "단계"} <b>+{power(path.gain)}</b> ({path.percent.toFixed(2)}%)</span>
    <button type="button" className={s.primary} onClick={add}><Plus size={16} />{name}{leadsTo(path.kind, path.to, planned) && "만"} 담기</button>
  </form>;
}
