import { useState } from "react";
import { Plus, RotateCcw } from "lucide-react";
import type { Comparison } from "@/lib/growth/cost";
import { StageList, StageView } from "./refine-stage";
import { digits, label, Modal, num, power } from "./shared";
import type { DashboardView } from "./use-dashboard";
import { useDraft } from "./use-draft";
import f from "./refine.module.css";
import s from "./planner.module.css";

/** A refining row opened: every stage on the left, the chosen one press by press on the right. */
export function RefineDialog({ d, row, close }: { d: DashboardView; row: Comparison; close: () => void }) {
  const span = d.editSpan, planned = d.selected.get(row.id) ?? 0;
  const paths = d.editingPaths, first = paths[0]?.from ?? row.from;
  const draft = useDraft(d.settings, d.update, d.recalculate);
  const [to, setTo] = useState(row.to);
  const [typed, setTyped] = useState<string>();
  const path = paths.find(x => x.to === to) ?? row;
  const price = typed ?? path.gold?.toString() ?? "";
  const stages = paths.map((x, i) => {
    const sum = i ? paths[i - 1].gold : 0;
    return { to: x.to, gain: x.gain - (paths[i - 1]?.gain ?? 0), sum: x.gold, gold: x.gold === null || sum === null || x.gold < sum ? null : x.gold - sum };
  });
  return <Modal title={label(row) + (span && span.to > span.from + 1 ? ` ${span.from} → ${span.to}단계` : "")} size="full" onClose={close}>
    <div className={f.dialog}>
      <StageList rows={stages} picked={path.to} span={span} limit={d.limit} pick={n => { setTo(n); setTyped(undefined); }} />
      <StageView index={row.index} from={first} to={path.to} market={d.market} settings={d.editSettings} draft={draft} owned={d.owned} />
      <form onSubmit={e => { e.preventDefault(); if (price) { d.setPrice(path, Number(price)); setTyped(undefined); } }}>
        <label>{path.to}단계까지 골드 직접 입력
          <input inputMode="numeric" value={price ? num(+price) : ""} placeholder="골드" onChange={e => setTyped(digits(e.target.value))} /></label>
        <button disabled={!price || typed === undefined}>적용</button>
        {path.manual && <button type="button" onClick={() => { d.setPrice(path); setTyped(undefined); }}><RotateCcw size={14} />시세로 되돌리기</button>}
        <span>{first} → {path.to}단계 <b>+{power(path.gain)}</b> ({path.percent.toFixed(2)}%)</span>
        <button type="button" className={s.primary} onClick={() => { if (draft.pending) d.update(draft.now); d.applyPath(path); close(); }}><Plus size={16} />{path.to}단계까지{path.to < planned && "만"} 담기</button>
      </form>
    </div>
  </Modal>;
}
