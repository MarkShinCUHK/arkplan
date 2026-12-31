import { useState } from "react";
import type { Comparison } from "@/lib/growth/cost";
import { StageList, stageRows, StageView } from "./refine-stage";
import { label, Modal } from "./shared";
import { StageForm } from "./stage-form";
import type { DashboardView } from "./use-dashboard";
import { useDraft } from "./use-draft";
import f from "./refine.module.css";

/** A refining row opened: every stage on the left, the chosen one press by press on the right. */
export function RefineDialog({ d, row, close }: { d: DashboardView; row: Comparison; close: () => void }) {
  const span = d.editSpan;
  const paths = d.editingPaths, first = paths[0]?.from ?? row.from;
  const draft = useDraft(d.settings, d.update, d.recalculate);
  const [to, setTo] = useState(row.to);
  const path = paths.find(x => x.to === to) ?? row;
  return <Modal title={label(row) + (span && span.to > span.from + 1 ? ` ${span.from} → ${span.to}단계` : "")} size="full" onClose={close}>
    <div className={f.dialog}>
      <StageList rows={stageRows(paths)} picked={path.to} span={span} limit={d.limit} pick={setTo} />
      <StageView index={row.index} from={first} to={path.to} market={d.market} settings={d.editSettings} draft={draft} owned={d.owned} />
      <StageForm key={path.to} d={d} path={path} from={String(first)} name={path.to + "단계까지"}
        add={() => { if (draft.pending) d.update(draft.now); d.applyPath(path); close(); }} />
    </div>
  </Modal>;
}
