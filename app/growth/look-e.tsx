import { useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, ChevronUp, CircleAlert, Flag, Gift, LayoutGrid, ListOrdered, PackageOpen, RotateCcw, ScatterChart, Swords, TableProperties, TrendingUp, X } from "lucide-react";
import { planRoute } from "@/lib/growth/route";
import { entries, nextGoals, rewardSteps } from "@/lib/growth/thresholds";
import { isProgress } from "@/lib/growth/types";
import { Comparisons, GemsView, GridView } from "./dashboard-parts";
import { GoalAmount, GoalModes, PowerSteps, type Goal } from "./goal";
import { Gear, leftSlots, OtherTiles, rightSlots, useBoard, type Board } from "./look-c";
import { Details, goalOf, KindIcon, limitOf, Missed, NameLink, PendingStages, PlanBar, Portrait, PowerNote, StageModes, Words } from "./look-shared";
import { Inventory } from "./refine-controls";
import { label, Mark, Modal, num, power } from "./shared";
import { type DashboardView, shortKind } from "./use-dashboard";
import b from "./look-c.module.css";
import s from "./look-e.module.css";
import t from "./look.module.css";

/** Only the interval between the last cleared threshold and the selected cut. */
function Progress({ d, cut }: { d: DashboardView; cut: number }) {
  const current = d.p.power;
  const lower = Math.max(0, ...[...entries, ...rewardSteps].map(x => x.cut).filter(x => x <= current));
  const fill = (n: number) => Math.min(100, Math.max(0, (n - lower) / (cut - lower) * 100)) + "%";
  return <div className={s.progress} aria-label={num(lower) + "부터 " + power(cut) + "까지"} role="img">
    <span>{num(lower)}</span>
    <div><i style={{ width: fill(d.plan.power) }} /><i style={{ width: fill(current) }} /></div>
    <span>{Number.isInteger(cut) ? num(cut) : power(cut)}</span>
  </div>;
}

function Command({ d }: { d: DashboardView }) {
  const { p, plan, goal, target, next } = d;
  const cuts = nextGoals(p.power), stop = goalOf(d);
  function change(value: Goal) {
    d.changeGoal(value);
    d.setAuto(true);
  }
  const aim = (cut: number) => change({ ...goal, mode: "target", target: String(cut) });
  const gap = stop ? Math.round((stop.cut - plan.power) * 100) / 100 : 0;
  return <section className={t.band + " " + s.command} aria-label="캐릭터 전투력">
    <div className={s.profile}>
      <Portrait p={p} size={94} />
      <div>
        <h1><NameLink p={p} /></h1>
        <p>{p.server} · {p.job} · Lv. {power(p.level)}</p>
        <strong>{power(p.power)}<small>현재 전투력</small></strong>
        <PowerNote d={d} />
      </div>
    </div>
    {d.tab === "main" && <>
      <div className={s.stops}>
        <div>
          <h2>{stop ? <>{(!Number.isInteger(stop.cut) ? "전투력 " + power(stop.cut) : stop.label)}{gap > 0 ? <>까지 <em>{power(gap)}</em> 남음</>
            : <em> 도달 예상</em>}</> : "모든 구간 달성"}</h2>
          <PowerSteps current={p.power} goal={goal} change={change} brief />
        </div>
        {stop && <Progress d={d} cut={stop.cut} />}
        {!!cuts.length && <div className={s.cuts}>
          {cuts.map(cut => <button type="button" key={cut.kind + cut.cut} aria-pressed={target === cut.cut} onClick={() => aim(cut.cut)}>
            {cut.kind === "entry" ? <Swords size={15} /> : <Gift size={15} />}
            <b>{num(cut.cut)}</b><span>{cut.label}</span>
          </button>)}
        </div>}
      </div>
      <div className={s.entry}>
        <GoalModes goal={goal} change={change} />
        <GoalAmount goal={goal} change={change} current={p.power} />
        {d.invalid ? <p id="target-warning">현재 전투력 {power(p.power)} 이상으로 입력하세요.</p>
          : !goal[goal.mode] && next ? <button type="button" onClick={() => aim(next.cut)}>
            <Flag size={14} />{num(next.cut)} 추천 조합 찾기<ArrowRight size={14} /></button>
          : d.optimizing && <p>{d.budget ? plan.missing ? "입력하지 않은 가격이 있어요" : (plan.gold > d.limit ? "예산 초과 " : "남은 예산 ") + num(Math.abs(d.limit - plan.gold)) + " G"
            : "목표 전투력 " + power(target!)}{d.unpriced && " · 가격 미확인 항목 제외"}</p>}
      </div>
    </>}
  </section>;
}

function Route({ d }: { d: DashboardView }) {
  const steps = planRoute(d.p, d.chosenLines, !!d.allocation);
  return <section id="upgrade-route" className={s.route} aria-label="실행 순서">
    <header><b>실행 순서</b><span>예상 전투력</span><span>누적 골드</span></header>
    <ol>{steps.map(({ line, power: after, gold }) => {
      const { row, members } = line;
      const name = label(row);
      return <li key={row.id}>
        <button type="button" onClick={() => row.gridSwap ? d.showGrid() : d.edit(row, true)}>
          <Mark row={row} />
          <span><b>{name}{members.length > 1 && " × " + members.length}</b>
            <small>{d.stageLabel(row, row.from)} → {d.stageLabel(row, row.to)}
              {isProgress(row.kind) && (row.kind === "slot" ? " · 비법서 필요" : " · 같은 장비 필요")}</small>
          </span>
          <em>{power(after)}</em><strong>{gold === null ? "가격 미확인" : num(gold) + " G"}</strong>
        </button>
        <button type="button" aria-label={name + " 순서에서 빼기"} title="계획에서 빼기" onClick={() => members.forEach(d.toggle)}><X size={16} /></button>
      </li>;
    })}</ol>
  </section>;
}

function Summary({ d, board, exclusions }: { d: DashboardView; board: Board; exclusions: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const { plan, chosenLines, target, unreachable } = d;
  const best = board.all.map(l => l.row).filter(r => !isProgress(r.kind) && r.efficiency !== null && r.gain > 0 &&
    !(r.kind === "core" && d.p.grid?.cores.length) && !d.excluded.includes(r.id) && r.gold! <= d.limit)
    .sort((a, b) => a.efficiency! - b.efficiency!)[0];
  function clear() {
    d.setPinned({}); d.setExcluded([]); d.setSwap(undefined);
    d.changeGoal({ ...d.goal, [d.goal.mode]: "" });
    d.resetStages(); d.setAuto(true); setOpen(false);
  }
  return <>
    {unreachable && <p className={s.warning} role="status"><CircleAlert size={16} />
      {limitOf(d)} {power(unreachable.maximum)}까지 가능 · 목표까지 {power(unreachable.short)} 부족</p>}
    {chosenLines.length ? <>
      <div className={s.anchor} ref={anchor} />
      <section className={s.summary}>
        <div className={s.total} aria-live="polite">
          <span>{d.optimizing && !d.customized && !d.manual.length ? "추천 조합" : "내 계획"} <b>{d.chosen.length}개</b></span>
          <strong>{plan.missing ? "가격 확인 필요" : num(plan.gold) + " G"}</strong>
          <span>예상 전투력 <b>{power(plan.power)}</b> <em>+{power(plan.gain)}</em></span>
          {plan.value !== null && plan.value !== plan.gold && <span>재료 포함 {num(plan.value)} G</span>}
          {!unreachable && target !== null && (plan.power >= target ? <em><Check size={15} />목표 달성 예상</em>
            : <span>{power(target - plan.power)} 부족</span>)}
        </div>
        <div className={s.actions}>
          <button type="button" onClick={clear} title="계획 초기화" aria-label="계획 초기화"><RotateCcw size={16} /></button>
          <button type="button" className={s.show} aria-expanded={open} aria-controls="upgrade-route" onClick={() => {
            setOpen(!open);
            // A sticky bar is already in view even when the steps are far above it.
            if (!open) requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: "start" }));
          }}>
            <ListOrdered size={17} />실행 순서 {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </section>
      {exclusions}
      {open && <Route d={d} />}
    </> : d.optimizing ? !unreachable && <p className={s.warning}>
      {target === d.p.power ? "현재 전투력으로 이미 달성한 목표예요." : "현재 조건에 맞는 골드 성장 항목이 없어요."}</p>
      : best && <div className={s.first}>
        <span><TrendingUp size={17} />단일 효율 1위</span>
        <button type="button" onClick={() => d.edit(best)}><Mark row={best} />{label(best)} {d.stageLabel(best, best.from)} → {d.stageLabel(best, best.to)}</button>
        <em>+{power(best.gain)}</em>
        <b>{num(best.gold!)} G</b><small>1점당 {num(best.efficiency!)} G</small>
        <button type="button" className={s.show} onClick={() => d.toggle(best)}>계획에 추가<ArrowRight size={15} /></button>
      </div>}
    {!chosenLines.length && exclusions}
  </>;
}

function Tools({ d, board }: { d: DashboardView; board: Board }) {
  const [inventory, setInventory] = useState(false);
  const { mark, setMark, sums, table, setTable } = board;
  const view = !table ? "board" : d.chart ? "chart" : "table";
  const stock = Object.values(d.settings.stock).filter(Boolean).length;
  return <>
    <div className={s.tools}>
      <div className={s.views} role="group" aria-label="보는 방식">
        {([["board", "장비창", LayoutGrid], ["table", "표", TableProperties], ["chart", "그래프", ScatterChart]] as const)
          .map(([id, name, Icon]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => {
            setTable(id !== "board"); d.setChart(id === "chart");
            if (id === "board") { d.setFilter("all"); d.setKind(""); d.setAffordable(false); }
          }}><Icon size={15} />{name}</button>)}
      </div>
      {!table && <StageModes d={d} />}
      <div className={s.links}>
        <button type="button" onClick={() => setInventory(true)}><PackageOpen size={16} />보유 재료{stock > 0 && <b>{stock}</b>}</button>
        <Missed d={d}>{n => <><CircleAlert size={15} />놓친 내실 <b>{n}</b></>}</Missed>
        <Words />
      </div>
    </div>
    {inventory && <Modal title="보유 재료와 가격" onClose={() => setInventory(false)}>
      <Inventory market={d.market} settings={d.settings} update={d.update} optional expanded />
    </Modal>}
    {!table && <div className={s.kinds} role="group" aria-label="성장 분류">
      <button type="button" aria-pressed={!mark} onClick={() => setMark("")}>전체</button>
      {sums.map(({ kind, count, gain }) =>
        <button key={kind} type="button" aria-pressed={mark === kind} onClick={() => setMark(mark === kind ? "" : kind)}
          title={shortKind[kind] + " " + count + "개를 모두 올리면 +" + power(gain)}>
          <KindIcon kind={kind} size={14} />{shortKind[kind]}<small>{count}</small>
        </button>)}
      {!!d.p.grid?.cores.length && <button type="button" onClick={d.showGrid}><KindIcon kind="core" size={14} />아크 그리드<ArrowRight size={13} /></button>}
    </div>}
  </>;
}

function Equipment({ d, board }: { d: DashboardView; board: Board }) {
  const { mark, dim, sums } = board;
  const all = mark ? board.all.filter(l => l.row.kind === mark) : board.all;
  const gear = (id: number) => <Gear key={id} id={id} d={d} all={all} dim={dim} />;
  const focus = sums.find(x => x.kind === mark);
  return <>
    {focus && <div className={s.filter}>
      <b>{shortKind[focus.kind]} {focus.count}개</b> 모두 올리면 <em>+{power(focus.gain)}</em>
      <button type="button" onClick={() => board.setMark("")}>전체 보기<X size={14} /></button>
    </div>}
    <div className={s.board} data-filtered={!!mark}>
      <div className={s.column}><h2>무기 · 방어구</h2>{leftSlots.map(gear)}</div>
      <div className={s.column}><h2>장신구 · 보구</h2>{rightSlots.map(gear)}</div>
      <div className={s.column}><h2>각인 · 보석 · 기타</h2><OtherTiles d={d} all={all} dim={dim} /></div>
    </div>
  </>;
}

export function StrategyResult({ d: source }: { d: DashboardView }) {
  const board = useBoard(source);
  const { goal, tab, plan, excluded, settings, prices } = source;
  const [before, setBefore] = useState<{ gold: number; goal: Goal; settings: typeof settings; prices: typeof prices }>();
  function restore(id: string) {
    source.setExcluded(prev => prev.filter(x => x !== id));
    setBefore(undefined);
  }
  const d: DashboardView = { ...source, pin(row) { setBefore(undefined); source.pin(row); }, toggle(row) {
    if (excluded.includes(row.id)) return restore(row.id);
    if (source.inverse && source.selected.has(row.id) && !plan.missing && plan.power >= source.target!) {
      setBefore({ gold: plan.gold, goal, settings, prices });
    } else setBefore(undefined);
    source.toggle(row);
  } };
  const diff = before && !d.customized && before.goal === goal && before.settings === settings && before.prices === prices &&
    !plan.missing && !d.unreachable && d.inverse && plan.power >= d.target! ? Math.round(plan.gold - before.gold) : null;
  return <div className={b.view + " " + s.view}>
    <Command d={d} />
    {d.gridSeen && <GridView d={d} />}
    {tab === "gems" && <GemsView d={d} />}
    {tab === "main" ? <>
      <Summary d={d} board={board} exclusions={!!excluded.length && <div className={s.excluded}>
        <span>추천 제외 {excluded.length}개</span>
        {diff !== null && <b>직전 조합보다 {diff > 0 ? "+" : ""}{num(diff)} G</b>}
        {excluded.map(id => {
          const row = d.rows.find(r => r.id === id);
          return <button key={id} type="button" onClick={() => restore(id)}>
            <RotateCcw size={14} />{row ? label(row) : "항목"} 다시 포함
          </button>;
        })}
      </div>} />
      <Tools d={d} board={board} />
      {board.table ? <Comparisons d={d} separateViews /> : <>
        <PendingStages d={d} />
        <Equipment d={d} board={board} />
      </>}
    </> : <PlanBar d={d} always />}
    <Details d={d} />
  </div>;
}
