import { useState, type ReactNode } from "react";
import Image from "next/image";
import { BookOpenText, Check, ChevronDown, ChevronRight, ChevronUp, CircleAlert, ExternalLink, Minus, Pin, PinOff, Plus, X } from "lucide-react";
import { checklist } from "@/lib/growth/checklist";
import { isProgress, type Kind, type Profile } from "@/lib/growth/types";
import type { Line } from "@/lib/growth/gem-groups";
import type { Comparison } from "@/lib/growth/cost";
import { total } from "@/lib/growth/plan";
import { entries, rewardSteps } from "@/lib/growth/thresholds";
import { stageChanges } from "@/lib/growth/stages";
import { CostDialog } from "./cost-dialog";
import { PlanPanel } from "./dashboard-parts";
import { NaesilPanel } from "./naesil-panel";
import { Energy, Strategies } from "./refine-controls";
import { forget, togglePin, useRecent } from "./recent";
import { label, Modal, num, power, symbols } from "./shared";
import { type DashboardView, shortKind } from "./use-dashboard";
import { kindOrder, words } from "./words";
import s from "./planner.module.css";
import t from "./look.module.css";

export type Styles = Record<string, string>;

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

/** The stop the page talks about: the one picked, otherwise the next. searched: a plan for it was asked for. */
export function goalOf({ p, target, next, auto }: DashboardView) {
  return target !== null && target > p.power
    ? { searched: auto, cut: target, label: [...entries, ...rewardSteps].find(x => x.cut === target)?.label ?? "전투력 " + num(target) }
    : next && { searched: false, cut: next.cut, label: next.label };
}

/** Why a target is out of reach: items the reader took out of the plan lower the limit, not only gold. */
export function limitOf({ excluded }: DashboardView) {
  return excluded.length ? "뺀 항목을 빼고는" : "골드만으로는";
}

/** What the button beside the stop says once the plan for it was looked for. */
export function FoundPlan({ d }: { d: DashboardView }) {
  const { plan, unreachable, chosenLines } = d;
  if (unreachable) return <>{limitOf(d)} {power(unreachable.maximum)}까지</>;
  if (!chosenLines.length) return <>올릴 수 있는 항목이 없습니다</>;
  return <><Check size={17} />{chosenLines.length}가지 · {plan.missing ? "가격 확인 필요" : num(plan.gold) + " G"}</>;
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
      {children ? children(todo.length, todo.map(i => i.name)) : <><CircleAlert size={15} />놓친 것 <b>{todo.length}</b></>}
    </button>
    {open && <Modal title="놓친 것 점검" onClose={() => setOpen(false)}>
      <div className={t.sheetBody}><NaesilPanel profile={d.p} collection={d.collection} checking={d.checking} /></div>
    </Modal>}
  </>;
}

export function Words({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={className} onClick={() => setOpen(true)}><BookOpenText size={15} />처음 보는 말</button>
    {open && <Modal title="처음 보는 말 풀이" onClose={() => setOpen(false)}>
      <dl className={t.words}>
        {kindOrder.map(k => <div key={k}><dt><KindIcon kind={k} />{words[k].name}</dt><dd>{words[k].what}</dd></div>)}
        <div><dt>점당 골드</dt><dd>전투력 1을 올리는 데 드는 골드입니다. 낮을수록 이득이고, 1위·2위·3위는 이 값이 낮은 순서입니다.</dd></div>
        <div><dt>위상</dt><dd>장신구·팔찌·인장·성물의 단계입니다. 마력 주입으로 올립니다.</dd></div>
        <div><dt>비법서·실링</dt><dd>각인 슬롯을 올릴 때 쓰는 재료입니다. 골드 시세가 없어 추천 조합에는 넣지 않습니다.</dd></div>
        <div><dt>보상 단계</dt><dd>모험가 의뢰와 지옥 보상이 달라지는 구간입니다. 현재 전투력으로 예상합니다.</dd></div>
      </dl>
    </Modal>}
  </>;
}

function costOf(r: Comparison) {
  if (r.kind === "slot") return { main: "비법서", sub: "실링" };
  if (r.kind === "polish") return { main: r.gold === null ? "장비" : num(r.gold), sub: "+ 같은 장비 " + (r.to - r.from) + "개" };
  if (r.gold === null) return { main: "가격 입력", sub: r.kind === "core" ? "젬 비용" : "시세 없음" };
  if (r.value !== r.gold) return { main: num(r.gold), sub: "재료 포함 " + (r.value == null ? "확인 필요" : num(r.value)) };
  return { main: num(r.gold), sub: r.manual ? "직접 입력" : r.source ?? (r.kind === "phase" || r.kind === "refine" ? "평균" : "최저가") };
}

export function StagePick({ d, line, className }: { d: DashboardView; line: Line; className?: string }) {
  const { row: r } = line;
  return <span className={className} data-pending={line.members.some(m => !!d.changes[m.id])}>
    <span>{d.stageLabel(r, r.from)}</span><ChevronRight size={13} aria-hidden="true" />
    <select aria-label={label(r) + " 목표"} value={r.to} data-wide={r.kind === "core" || r.kind === "avatar" || undefined}
      onChange={e => d.aim(line, Number(e.target.value))}>
      {Array.from({ length: r.max - r.min + 1 }, (_, i) =>
        <option key={i} value={i + r.min}>{d.stageLabel(r, i + r.min)}</option>)}
    </select>
  </span>;
}

export function AddButton({ d, line, className }: { d: DashboardView; line: Line; className?: string }) {
  const { row: r, members } = line, picked = d.pickedOf(line), n = members.length;
  if (n === 1) return <button type="button" className={className} aria-pressed={!!picked.length}
    aria-label={label(r) + (picked.length ? " 계획에서 빼기" : " 계획에 추가")} title={picked.length ? "계획에서 빼기" : "계획에 추가"}
    onClick={() => d.toggle(r)}>{picked.length ? <Check size={16} /> : <Plus size={16} />}</button>;
  return <span className={t.counter} role="group" aria-label={r.name + " 계획에 추가한 개수"} data-picked={!!picked.length}>
    <button type="button" aria-label="1개 빼기" disabled={!picked.length} onClick={() => d.toggle(picked[picked.length - 1])}><Minus size={14} /></button>
    <b aria-live="polite">{picked.length}<small>/{n}</small></b>
    <button type="button" aria-label="1개 추가" disabled={picked.length === n}
      onClick={() => d.pin(members.find(m => !d.selected.has(m.id))!)}><Plus size={14} /></button>
  </span>;
}

/** One upgrade with everything needed to judge it. Each version lays the same parts out its own way. */
export function UpgradeItem({ d, line, c, rank, after }: {
  d: DashboardView; line: Line; c: Styles; rank?: number;
  /** Combat power once this and everything above it is done. */
  after?: number;
}) {
  const { row: r, members } = line, cost = costOf(r), n = members.length;
  return <li id={r.id} className={c.row} data-kind={r.kind} data-picked={!!d.pickedOf(line).length}
    data-focus={members.some(m => m.id === d.focus)}>
    <KindIcon kind={r.kind} />
    <button type="button" className={c.name} onClick={() => d.edit(r)} title={r.detail}>
      <b>{r.name}</b>
      <small>{d.category(r)}{n > 1 && " " + n + "개"}{!!rank && rank <= 3 && <em>가성비 {rank}위</em>}</small>
    </button>
    <StagePick d={d} line={line} className={c.stage} />
    <span className={c.gain}><b>+{power(r.gain)}</b>
      <small>{after !== undefined ? "→ " + power(after) : n > 1 ? n + "개 +" + power(total(d.p, members).gain) : ""}</small></span>
    <button type="button" className={c.cost} onClick={() => d.edit(r)} title={r.detail}>
      <b>{cost.main}</b><small>{n > 1 && r.gold !== null ? n + "개 " + num(r.gold * n) : cost.sub}</small>
    </button>
    <span className={c.rate}>{isProgress(r.kind) ? null : r.efficiency !== null ? <><i>1점당 </i>{num(r.efficiency)}</> : "-"}</span>
    <AddButton d={d} line={line} className={c.add} />
  </li>;
}

/** The grid has its own menu, so the list only points there. */
export function GridItem({ d, c }: { d: DashboardView; c: Styles }) {
  if (!d.p.grid?.cores.length || (d.kind && d.kind !== "core")) return null;
  const { swap } = d;
  return <li className={c.row} data-kind="core" data-picked={!!swap}>
    <KindIcon kind="core" />
    <button type="button" className={c.name} onClick={d.showGrid}><b>아크 그리드</b><small>{swap ? swap.name : "젬 변경 · 코어 활성화"}</small></button>
    <button type="button" className={c.open} onClick={d.showGrid}>
      {swap ? <b>+{power(swap.gain)}</b> : "아크 그리드 메뉴에서 비교"}<ChevronRight size={15} />
    </button>
  </li>;
}

export function StageModes({ d, className }: { d: DashboardView; className?: string }) {
  return <div className={className ?? t.modes} role="group" aria-label="비교할 단계">
    {d.stageModes.map(m => <button key={m.id} type="button" aria-pressed={d.mode === m.id}
      onClick={() => { d.setMode(m.id); d.setTargets({}); d.setFocus(""); }}>{m.plain}</button>)}
  </div>;
}

/** Categories as a colour key that also filters. */
export function KindChips({ d, kind, pick }: { d: DashboardView; kind: Kind | ""; pick: (next: Kind | "") => void }) {
  const { rows, p } = d;
  const has = (k: Kind) => rows.some(r => r.kind === k) || (k === "core" && !!p.grid?.cores.length);
  return <div className={t.chips} role="group" aria-label="분류">
    <button type="button" aria-pressed={!kind} onClick={() => pick("")}>전체</button>
    {kindOrder.filter(has).map(k => <button key={k} type="button" aria-pressed={kind === k} title={words[k].what}
      onClick={() => pick(kind === k ? "" : k)}><KindIcon kind={k} size={13} />{shortKind[k]}</button>)}
  </div>;
}

/** Shown only while stages in the list differ from the plan, so nobody meets a button that does nothing. */
export function PendingStages({ d }: { d: DashboardView }) {
  if (!d.changeCount) return null;
  const { previewTotal, limit } = d;
  return <div className={t.pending} role="status">
    <span>계획과 다르게 고른 단계 <b>{d.changeCount}개</b> · 반영하면 <b>{power(previewTotal.power)}</b>, {previewTotal.missing ? "가격 확인 필요" : num(previewTotal.gold) + " G"}
      {!previewTotal.missing && previewTotal.gold > limit && <strong className={s.over}> 예산 {num(previewTotal.gold - limit)} G 초과</strong>}</span>
    <button type="button" className={s.primary} onClick={() => d.setApplied(stageChanges(d.recommended, d.preview))}><Check size={15} />계획에 반영</button>
  </div>;
}

/** The plan at the bottom of the screen, for layouts without room for a side panel. */
export function PlanBar({ d, always }: { d: DashboardView; always?: boolean }) {
  const [open, setOpen] = useState(false);
  const { plan, chosenLines } = d;
  return <div className={t.planBar} data-always={always}>
    {open && <div className={t.planSheet} id="plan-sheet">
      <button type="button" className={t.closeSheet} onClick={() => setOpen(false)} aria-label="계획 닫기"><X size={18} /></button>
      <PlanPanel d={d} />
    </div>}
    <div className={t.planLine}>
      <span>내 계획 <b>{chosenLines.length}개</b></span>
      <span>전투력 <b>{power(plan.power)}</b> <em>+{power(plan.gain)}</em></span>
      <span>드는 골드 <b>{plan.missing ? "가격 확인 필요" : num(plan.gold) + " G"}</b></span>
      <button type="button" className={s.primary} aria-expanded={open} aria-controls="plan-sheet" onClick={() => setOpen(!open)}>
        {open ? <>접기<ChevronDown size={16} /></> : <>예산·목표 정하기<ChevronUp size={16} /></>}</button>
    </div>
  </div>;
}

export function Details({ d }: { d: DashboardView }) {
  const { editingRow: r } = d;
  if (!r) return null;
  const close = () => d.setEditing("");
  return <CostDialog row={r} close={close} limit={d.limit} compare={d.compare} showPolish={d.showPolish}
    data={d.data} reuse={d.reuse} deepCraft={d.settings.deepCraft} paths={d.editingPaths}
    apply={x => { d.applyPath(x); close(); }} change={n => { d.setPrice(r, n); close(); }}>
    {r.kind === "refine" && <details className={t.combos}>
      <summary>재료 조합별 비용과 장인의 기운</summary>
      <Energy index={r.index} settings={d.settings} update={d.update} />
      <Strategies row={r} market={d.market} owned={d.owned} settings={d.editSettings} expanded />
    </details>}
  </CostDialog>;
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
