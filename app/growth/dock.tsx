import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, CircleAlert, Plus, RotateCcw, X } from "lucide-react";
import { groupGems, type Line } from "@/lib/growth/gem-groups";
import { freeCost, joinAhead, joinSteps, type RouteStep } from "@/lib/growth/route";
import { isProgress } from "@/lib/growth/types";
import { belowCurrent, GoalAmount, GoalModes, type Goal } from "./goal";
import { limitOf } from "./result-parts";
import { Graded } from "./graded";
import { label, Mark, num, power } from "./shared";
import type { DashboardView } from "./use-dashboard";
import { itemsText } from "./words";
import { useSheet } from "./use-sheet";
import s from "./dock.module.css";

const budgets = [10, 50, 100, 300];

export type Change = (goal: Goal) => void;
export const aimAt = (goal: Goal, to: number | null): Goal => ({ ...goal, mode: "target", target: to === null ? "" : String(to) });
export const costText = (n: number | null, row: Line["row"]) => n !== null ? (row.items ? itemsText(row) + (n ? " + " : "") : "") + (n || !row.items ? num(n) + " G" : "") : isProgress(row.kind) ? row.kind === "slot" ? "비법서" : itemsText(row) : "가격 미확인";

/** What the plan comes to. Before there is one, the shortest way to it: to the next stop, or past the last one to what is left. */
function Sum({ d, change, ahead, open, show }: { d: DashboardView; change: Change; ahead: Line[]; open: boolean; show: () => void }) {
  const { plan, chosenLines, goal, next, manual } = d;
  if (chosenLines.length) {
    // Only what was added by hand is left when nothing else fits the budget.
    const found = d.optimizing && !d.customized && manual.length < d.chosen.length;
    return <div className={s.sum} aria-live="polite">
      <span>{found ? "추천" : "직접 담음"} {chosenLines.length}가지</span>
      <strong>{plan.missing ? "가격 확인 필요" : num(plan.gold) + " G"}</strong>
      <span><i>하고 나면 </i><b>{power(plan.power)}</b> <em>+{power(plan.gain)}</em></span>
    </div>;
  }
  if (goal[goal.mode] || goal.mode === "gain") return <div className={s.sum}><span>{goal[goal.mode] ? "담은 것이 없어요" : "올리고 싶은 만큼 넣으면 최적의 경로를 찾아요"}</span></div>;
  const past = goal.mode === "target" && !next;
  if (past && (open || !ahead.length)) return <div className={s.sum}><span>{ahead.length ? "올리고 싶은 것을 +로 담아 보세요" : "골드로 올릴 것은 다 올렸어요"}</span></div>;
  return <div className={s.sum} data-quick="true">{goal.mode === "budget"
    ? budgets.map(n => <button type="button" key={n} onClick={() => change({ ...goal, budget: String(n * 10000) })}>{n}만 G</button>)
    : <button type="button" className={s.find} title={next && next.label + " " + num(next.cut)} onClick={() => next ? change(aimAt(goal, next.cut)) : show()}>
      {next ? "다음 구간까지 최적의 경로 확인" : "남은 스펙업, 효율 좋은 순서로 확인"}</button>}
  </div>;
}

/** One line about how the plan stands to what was asked. The first that applies is the one that matters most. */
function State({ d, diff, saved }: { d: DashboardView; diff: number | null; saved: number }) {
  const { p, plan, goal, target, unreachable } = d;
  const over = d.budget && !plan.missing ? plan.gold - d.limit : 0, asked = !!goal[goal.mode];
  if (belowCurrent(goal, p.power)) return <p className={s.state} id="target-warning" data-warn="true">현재 전투력 {power(p.power)} 이상으로 입력하세요</p>;
  if (unreachable) return <p className={s.state} data-warn="true">{limitOf(d)} {power(unreachable.maximum)}까지예요</p>;
  if (over > 0) return <p className={s.state} data-warn="true">예산보다 {num(over)} G 많아요</p>;
  if (d.chosen.length && plan.missing) return <p className={s.state} data-warn="true">입력하지 않은 가격이 있어요</p>;
  if (diff !== null) return <p className={s.state}>빼기 전보다 {diff > 0 ? "+" : ""}{num(diff)} G</p>;
  if (saved > 0) return <p className={s.state}>고정을 풀면 {num(saved)} G 덜 들어요</p>;
  if (target !== null && asked) return target === p.power ? <p className={s.state}>이미 달성한 목표예요</p>
    : plan.power >= target ? <p className={s.state} data-done="true"><Check size={15} />목표에 닿아요</p>
    : d.chosen.length ? <p className={s.state}>목표에 {power(target - plan.power)} 모자라요</p> : <p className={s.state}>조건에 맞는 항목이 없어요</p>;
  if (d.budget && asked) return <p className={s.state}>남은 예산 {num(d.limit - plan.gold)} G</p>;
  return <p className={s.state}>{d.chosen.length ? "" : "장비창에서 +로 담아도 돼요"}</p>;
}

function Steps({ d, steps, joined, drop, added }: { d: DashboardView; steps: RouteStep[]; joined: boolean; drop: (step: RouteStep) => void; added: string }) {
  const shown = useMemo(() => joined ? joinSteps(steps) : steps, [joined, steps]);
  const list = useRef<HTMLElement>(null);
  // What was just added may stand below the edge of its half of the sheet.
  useLayoutEffect(() => {
    const box = list.current, row = added && box?.querySelector<HTMLElement>(`li[data-id="${added}"]:not(:has(~ li[data-id="${added}"]))`);
    if (box && row && getComputedStyle(box).overflowY === "auto") box.scrollTop = Math.max(0, row.offsetTop + row.offsetHeight - box.clientHeight);
  }, [added, steps]);
  return <section ref={list} aria-label={d.optimizing ? "올리는 순서" : "담은 것"}>
    <header aria-hidden="true"><span>{d.optimizing ? "올리는 순서" : "담은 것"} <small>{joined ? "이어지는 단계를 합쳐" : "한 단계씩"} {shown.length}번</small></span><span>평균 비용</span><span>오르는 전투력</span><span>누적 비용</span><span>여기까지 전투력</span></header>
    <ol>{shown.map(step => {
      const { line: { row, members }, power: after, gold, cost, gain, back } = step, name = label(row);
      return <li key={row.id + ":" + row.from} data-id={row.id}>
        <button type="button" onClick={() => row.gridSwap ? d.showGrid() : d.edit(row, true, row)}>
          <Mark row={row} />
          <span><b>{name}{members.length > 1 && " × " + members.length}</b>
            <small><Graded parts={d.stretch(row)} />{d.optimizing && members.some(m => d.pinned[m.id] !== undefined) && " · 직접 담음"}</small></span>
          <strong>{costText(cost, row)}</strong><em>+{power(gain)}</em>
          <span data-lead="누적 ">{gold === null ? "가격 미확인" : num(gold) + " G"}</span><span>{power(after)}</span>
        </button>
        <button type="button" aria-label={name + " " + d.stageLabel(row, row.from) + "에서 " + d.stageLabel(row, row.to) + (back === undefined ? " 순서에서 빼기" : "부터 순서에서 빼기")} title={back === undefined ? "계획에서 빼기" : "여기부터 빼기"} onClick={() => drop(step)}><X size={16} /></button>
      </li>;
    })}</ol>
    <p>{d.allocation ? "가진 재료를 위에서부터 먼저 써서 이득이 큰 순서와 다를 수 있어요." : "남은 것 중 골드 대비 이득이 가장 큰 것부터예요."}
      {" "}오르는 전투력은 앞 순서를 끝낸 뒤의 값이라 장비창의 숫자와 조금 달라요.{d.unpriced && " 시세를 모르는 항목은 뺐어요."}
      {d.plan.value !== null && d.plan.value !== d.plan.gold && ` 가진 재료까지 치면 ${num(d.plan.value)} G예요.`}</p>
  </section>;
}

/** Every stage gold can still raise, to pick from. What is planned stands above it and is left out here. */
function Ranking({ d, ahead, joined, open, planned, add }: { d: DashboardView; ahead: Line[]; joined: boolean; open: boolean; planned: boolean; add: (line: Line) => void }) {
  const lines = useMemo(() => joined ? joinAhead(ahead) : ahead, [joined, ahead]);
  return <section aria-label="골드 대비 이득 순위" data-pick="true">
    <header aria-hidden="true"><span>{planned ? "더 올릴 수 있는 것" : "골드 대비 이득 순위"} <small>{planned ? "골드 대비 이득이 큰 순" : joined ? "이어지는 단계를 합쳐" : "한 단계씩"} {lines.length}가지</small></span><span>평균 비용</span><span>오르는 전투력</span><span>1점당</span><span /></header>
    <ol>{(open ? lines : lines.slice(0, 30)).map(line => { const { row, members } = line; return <li key={row.id + ":" + row.to}>
      <button type="button" onClick={() => d.edit(row, d.selected.has(row.id), row)}>
        <Mark row={row} />
        <span><b>{label(row)}</b><small><Graded parts={d.stretch(row)} />{members.length > 1 && ` (${members.length}개 중 1개)`}</small></span>
        <strong>{costText(row.gold, row)}</strong><em>+{power(row.gain)}</em>
        <span data-lead="1점당 ">{num(row.efficiency!)} G</span><span />
      </button>
      <button type="button" aria-label={label(row) + " " + d.stageLabel(row, row.to) + "까지 담기"} title={d.stageLabel(row, row.to) + "까지 담기"} onClick={() => add(line)}><Plus size={16} /></button>
    </li>; })}</ol>
    <p>{lines.length ? "비싼 단계 뒤에 싼 단계가 이어지면 둘을 묶어서 순위를 매겨요." : "골드로 올릴 것이 " + (planned ? "더 " : "") + "남아 있지 않아요."}</p>
  </section>;
}

/** What needs an answer from the reader, above the steps. */
function Notes({ d, diff, saved, fixed, restore }: { d: DashboardView; diff: number | null; saved: number; fixed: number; restore: (ids: string[]) => void }) {
  const { unreachable } = d;
  const excluded = groupGems(d.p, d.rows.filter(r => d.excluded.includes(r.id)));
  return <>
    {unreachable && <div className={s.note} role="status">
      <span><CircleAlert size={16} />{limitOf(d)} <b>{power(unreachable.maximum)}</b>까지예요. 목표에 {power(unreachable.short)} 모자라요.</span>
      <small>아래는 {power(unreachable.maximum)}까지 올리는 순서예요. 비법서나 같은 장비로 올리는 항목은 추천에 넣지 않아요. 장비창에서 직접 담으면 더 올라갑니다.</small>
    </div>}
    {saved > 0 && <div className={s.note} role="status">
      <span>직접 담은 {fixed}가지의 단계를 그대로 둔 조합이에요. 고정을 풀면 <b>{num(saved)} G</b> 덜 들어요.</span>
      <button type="button" onClick={() => d.setPinned({})}><RotateCcw size={14} />고정 풀기</button>
    </div>}
    {!!excluded.length && <div className={s.note}>
      <span>추천에서 뺀 것 {excluded.length}가지{diff !== null && <> · 빼기 전보다 <b>{diff > 0 ? "+" : ""}{num(diff)} G</b></>}</span>
      {excluded.map(({ row, members }) => <button key={row.id} type="button" onClick={() => restore(members.map(m => m.id))}>
        <RotateCcw size={14} />{label(row)}{members.length > 1 && " " + members.length + "개"} 다시 넣기
      </button>)}
    </div>}
  </>;
}

/** The bar at the bottom of the screen, like the cart of a shop: what to spend or reach, what it comes to, and the steps when it is pulled up. */
export function Dock({ d, change, ahead, steps, joined, setJoined, diff, drop, restore }: {
  d: DashboardView; change: Change; ahead: Line[]; steps: RouteStep[]; joined: boolean; setJoined: (joined: boolean) => void;
  diff: number | null; drop: (step: RouteStep) => void; restore: (ids: string[]) => void;
}) {
  const { open, setOpen, sheet, veil, hold } = useSheet();
  const [added, setAdded] = useState("");
  const { p, plan, target, unreachable, allocation, eligible, manual, swap, customized, inverse } = d;
  // Items added by hand keep their stage, so the search has to work around them.
  const fixed = groupGems(p, manual).length, reached = !plan.missing && target !== null && plan.power >= target;
  const free = useMemo(() => inverse && fixed && !customized && !allocation && !swap && reached ? freeCost(p, eligible, target!) : null,
    [inverse, fixed, customized, allocation, swap, reached, p, eligible, target]);
  const saved = free === null ? 0 : Math.round(plan.gold - free), planned = !!steps.length;
  /** Of equal gems the one the plan has already brought to this stage goes on. */
  function add({ row, members }: Line) {
    const { id, index } = members.find(m => d.selected.get(m.id) === row.from) ?? row;
    setAdded(id);
    d.pin({ ...row, id, index });
  }
  function clear() {
    d.setPinned({}); d.setExcluded([]); d.setSwap(undefined);
    d.changeGoal({ ...d.goal, [d.goal.mode]: "" });
    d.resetStages();
  }
  return <div className={s.dock}>
    <div className={s.veil} ref={veil} data-open={open} onClick={() => setOpen(false)} />
    <section className={s.sheet} ref={sheet} data-open={open} data-planned={planned} aria-label="예산과 목표, 올리는 순서">
      <div className={s.bar} onPointerDown={hold}>
        <div className={s.ask}>
          <GoalModes goal={d.goal} change={change} />
          <GoalAmount goal={d.goal} change={change} current={p.power} />
        </div>
        <Sum d={d} change={change} ahead={ahead} open={open} show={() => setOpen(true)} />
        <div className={s.end}>
          <State d={d} diff={diff} saved={saved} />
          <button type="button" role="switch" className={s.join} aria-checked={joined} aria-label="같은 부위 모아보기" title="이어지는 같은 부위 단계를 한 줄로 합쳐요" onClick={() => setJoined(!joined)}>
            <i aria-hidden="true" /><span>같은 부위</span> 모아보기</button>
          {(planned || !!d.goal[d.goal.mode]) && <button type="button" className={s.clear} onClick={clear} title="계획 비우기" aria-label="계획 비우기"><RotateCcw size={16} /></button>}
          <button type="button" className={s.show} data-planned={planned} aria-expanded={open} aria-controls="upgrade-route" onClick={() => setOpen(!open)}>
            {open ? "접기" : planned ? "계획 상세" : "목표·예산 변경"}{open ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
          </button>
        </div>
      </div>
      <div className={s.body} id="upgrade-route" data-alert={!!unreachable} data-split={planned && !d.optimizing}>
        <div className={s.inner}>
          <Notes d={d} diff={diff} saved={saved} fixed={fixed} restore={restore} />
          {planned && <Steps d={d} steps={steps} joined={joined} drop={drop} added={added} />}
          <Ranking d={d} ahead={ahead} joined={joined} open={open} planned={planned} add={add} />
        </div>
      </div>
    </section>
  </div>;
}

/** The place of the bar while the character is still read. */
export const DockOpening = () => <div className={s.dock} aria-hidden="true"><div className={s.sheet} data-open="false" data-blank="true" /></div>;
