import { useState, type ReactNode } from "react";
import Image from "next/image";
import { Check, CircleAlert, ExternalLink, Minus, Pin, PinOff, Plus, X } from "lucide-react";
import { checklist } from "@/lib/growth/checklist";
import { optionsOf } from "@/lib/growth/options";
import { drawsLines } from "@/lib/growth/power";
import type { Kind, Profile } from "@/lib/growth/types";
import { gemPlan, type Line } from "@/lib/growth/gem-groups";
import { entries, rewardSteps } from "@/lib/growth/thresholds";
import { CostDialog } from "./cost-dialog";
import { InfusionDialog } from "./infusion-dialog";
import { NaesilPanel } from "./naesil-panel";
import { RefineDialog } from "./refine-dialog";
import { forget, togglePin, useRecent } from "./recent";
import { label, Modal, power, symbols } from "./shared";
import { partner } from "./use-board";
import type { DashboardView } from "./use-dashboard";
import s from "./planner.module.css";
import t from "./theme.module.css";

export function KindIcon({ kind, size = 16 }: { kind: Kind; size?: number }) {
  const Icon = symbols[kind];
  return <span className={t.kind} data-kind={kind} aria-hidden="true"><Icon size={size} /></span>;
}

export function Portrait({ p, size = 72 }: { p: Profile; size?: number }) {
  if (!p.portrait) return null;
  return <div className={s.portrait} style={{ width: size, height: size }}
    data-portrait={p.job === "도화가" || p.job === "기상술사" || p.job === "환수사" ? "yozz" : p.job === "차원술사" ? "dim" : undefined}>
    <Image unoptimized width={size} height={size} alt="" src={p.portrait} />
  </div>;
}

export function NameLink({ p }: { p: Profile }) {
  return <a target="_blank" rel="noreferrer" href={"https://lostark.game.onstove.com/Profile/Character/" + encodeURIComponent(p.name)}>
    {p.name}<ExternalLink size={14} aria-label="전투정보실에서 보기" /></a>;
}

/** The stop the page talks about: the one picked, otherwise the next. */
export function goalOf({ p, target, next }: DashboardView) {
  return target !== null && target > p.power
    ? { cut: target, label: [...entries, ...rewardSteps].find(x => x.cut === target)?.label ?? "전투력 " + power(target) }
    : next && { cut: next.cut, label: next.label };
}

/** Why a target is out of reach: items the reader took out of the plan lower the limit, not only gold. */
export function limitOf({ excluded }: DashboardView) {
  return excluded.length ? "뺀 항목을 빼고는" : "골드만으로는";
}

/** Says whether the big number is the official record or a calculation, right where the number is. */
export function PowerNote({ d }: { d: DashboardView }) {
  const { p, model, checking } = d;
  return <span role="status">
    {p.recorded ? <>지금 장비로 계산한 값{p.recorded.fitted && " (추정)"} · 공식 기록 {power(p.recorded.power)}은 {p.recorded.changed.join("·")} 바꾸기 전</>
      : "공식 전투정보실 기록"}
    {!model && " · 상승량은 기존 추정식"}
    {checking && " · 원정대 확인 중"}
  </span>;
}

/** What the roster still misses, one press away from every version. */
export function Missed({ d, children, className }: { d: DashboardView; className?: string; children?: (n: number, names: string[]) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const todo = checklist(d.p, d.collection).filter(i => i.status === "todo");
  return <>
    <button type="button" className={className} onClick={() => setOpen(true)}>
      {children ? children(todo.length, todo.map(i => i.name)) : <><CircleAlert size={15} />놓친 내실 <b>{todo.length}개</b></>}
    </button>
    {open && <Modal title="놓친 내실" size="full" onClose={() => setOpen(false)}>
      <div className={t.sheetBody}><NaesilPanel profile={d.p} collection={d.collection} checking={d.checking} /></div>
    </Modal>}
  </>;
}

export function AddButton({ d, line, className }: { d: DashboardView; line: Line; className?: string }) {
  const { row: r, members } = line, picked = d.pickedOf(line), n = members.length;
  if (n === 1) return <button type="button" className={className} aria-pressed={!!picked.length}
    aria-label={label(r) + (picked.length ? " 계획에서 빼기" : " 계획에 추가")} title={picked.length ? "계획에서 빼기" : "계획에 추가"}
    onClick={() => d.toggle(r)}>{picked.length ? <Check size={16} /> : <Plus size={16} />}</button>;
  const { addTo } = gemPlan(line, d.selected);
  return <span className={t.counter} role="group" aria-label={r.name + " 계획에 추가한 개수"} data-picked={!!picked.length}>
    <button type="button" aria-label="1개 빼기" disabled={!picked.length} onClick={() => d.toggle(picked[picked.length - 1])}><Minus size={14} /></button>
    <b aria-live="polite">{picked.length}<small>/{n}</small></b>
    <button type="button" aria-label={addTo + "레벨 1개 추가"} title={addTo + "레벨 1개 추가"} disabled={picked.length === n}
      onClick={() => d.pin({ ...members.find(m => !d.selected.has(m.id))!, to: addTo })}><Plus size={14} /></button>
  </span>;
}

export function Details({ d, paused }: { d: DashboardView; paused?: boolean }) {
  const { editingRow: r } = d;
  if (!r) return null;
  const close = () => d.setEditing("");
  if (r.kind === "refine") return <RefineDialog key={r.id} d={d} row={r} close={close} />;
  const options = r.kind === "phase" && drawsLines(d.p) && optionsOf(d.p, r.index);
  if (options) return <InfusionDialog key={r.id} d={d} row={r} options={options} close={close} paused={paused} />;
  const other = d.groups.find(g => (r.kind === "polish" || r.kind === "tune") && g[0].kind === partner[r.kind] && g[0].index === r.index);
  return <CostDialog key={r.id} row={r} partner={other ? d.pathsOf(other[0]) : []} close={close} limit={d.limit} compare={d.compare} showPolish={d.showPolish}
    data={d.data} reuse={d.reuse} deepCraft={d.settings.deepCraft} paths={d.editingPaths} span={d.editSpan}
    apply={x => { d.applyPath(x); close(); }} change={n => { d.setPrice(r, n); close(); }} />;
}

export function Recent({ open }: { open: (name: string) => void }) {
  const list = useRecent();
  if (!list.length) return null;
  return <section className={t.recent} aria-label="최근 본 캐릭터">
    <h2>최근 본 캐릭터</h2>
    <ul>{list.map(x => <li key={x.name} data-pinned={!!x.pinned}>
      <button type="button" onClick={() => open(x.name)}><b>{x.name}</b><small>{x.job}</small><span>{power(x.power)}</span></button>
      <button type="button" aria-label={x.name + (x.pinned ? " 고정 풀기" : " 고정")} title={x.pinned ? "고정 풀기" : "고정"} onClick={() => togglePin(x.name)}>
        {x.pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
      <button type="button" aria-label={x.name + " 지우기"} title="지우기" onClick={() => forget(x.name)}><X size={14} /></button>
    </li>)}</ul>
  </section>;
}
