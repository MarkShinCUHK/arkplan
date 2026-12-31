import { useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, ChevronUp, CircleAlert, PackageOpen, Pencil, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { groupGems, type Line } from "@/lib/growth/gem-groups";
import { bestValue, freeCost, openRaids, planRoute } from "@/lib/growth/route";
import { isProgress } from "@/lib/growth/types";
import { Comparisons, GemsView, GridView } from "./dashboard-parts";
import { GoalAmount, GoalModes, PowerSteps, type Goal } from "./goal";
import { Count, Gauge } from "./gauge";
import { Equipment } from "./look-e-board";
import { Details, goalOf, KindIcon, limitOf, Missed, NameLink, PendingStages, PlanBar, Portrait, PowerNote, StageModes, Words } from "./look-shared";
import { Inventory } from "./refine-controls";
import { label, Mark, Modal, num, power } from "./shared";
import { useBoard, type Board } from "./use-board";
import { type DashboardView, plainKind } from "./use-dashboard";
import { shortGold, words } from "./words";
import s from "./look-e.module.css";
import o from "./planner.module.css";
import t from "./look.module.css";

const budgets = [10, 50, 100, 300];

type Change = (goal: Goal) => void;
const aimAt = (goal: Goal, cut: number): Goal => ({ ...goal, mode: "target", target: String(cut) });

/** Asta Sans (42dot, SIL OFL 1.1). Google serves it in small parts, so a page loads only the letters it shows. */
export const LookFont = () => <>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
  {/* eslint-disable-next-line @next/next/no-page-custom-font -- only version E uses it until a version is picked */}
  <link rel="stylesheet" precedence="default" href="https://fonts.googleapis.com/css2?family=Asta+Sans:wght@300..800&display=swap" />
</>;

/** Who it is and how far the next stop is. */
function Hero({ d, change, arriving, arrived }: { d: DashboardView; change: Change; arriving: boolean; arrived: () => void }) {
  const { p, plan, goal, target } = d;
  const stop = goalOf(d), open = openRaids(p.power);
  const reached = !!stop && plan.power > p.power && plan.power >= stop.cut;
  return <section className={t.band + " " + s.hero} aria-label="캐릭터 전투력">
    <div className={s.profile}>
      <Portrait p={p} size={84} />
      <div>
        <h1><NameLink p={p} /></h1>
        <p>{p.server} · {p.job} · {power(p.level)}</p>
        <strong><Count value={p.power} run={arriving} /></strong>
        <PowerNote d={d} />
      </div>
    </div>
    {d.tab === "main" && <>
      <div className={s.say}>
        <h2>{!stop ? "모든 구간을 넘었어요" : reached ? <>{stop.label} <em>도달 예상</em></>
          : <>{stop.label}까지 <mark>{num(Math.ceil(stop.cut - p.power))}</mark> 남았어요</>}</h2>
        <p>{open.length ? <>지금 갈 수 있는 곳 <b>{open.map(r => r.name + " " + r.difficulty).join(", ")}</b></> : "아직 입장할 수 있는 2부 레이드가 없어요"}</p>
        <Missed d={d} />
        <PowerSteps current={p.power} goal={goal} change={change} brief="전체 구간" />
      </div>
      <div className={s.gauge}><Gauge now={p.power} plan={plan.power} target={target} pick={cut => change(aimAt(goal, cut))} arriving={arriving} arrived={arrived} /></div>
    </>}
  </section>;
}

/** What the reader wants to reach or spend. On a phone it is one button until they want to type an amount. */
function Ask({ d, change }: { d: DashboardView; change: Change }) {
  const { p, plan, goal, target, next } = d;
  const [typing, setTyping] = useState(false);
  const asked = !!goal[goal.mode];
  return <section className={s.ask} aria-label="예산과 목표" data-open={typing || asked}>
    <GoalModes goal={goal} change={change} />
    <GoalAmount goal={goal} change={change} current={p.power} />
    {d.invalid ? <p id="target-warning">현재 전투력 {power(p.power)} 이상으로 입력하세요.</p>
      : asked ? <p>{[
        d.budget ? plan.missing ? "입력하지 않은 가격이 있어요" : (plan.gold > d.limit ? "예산 초과 " : "남은 예산 ") + num(Math.abs(d.limit - plan.gold)) + " G"
          : goal.mode === "gain" && "목표 전투력 " + power(target!),
        d.unpriced && "시세를 모르는 항목은 뺐어요"].filter(Boolean).join(", ")}</p>
      : goal.mode === "budget" ? <div className={s.budgets}>{budgets.map(n =>
        <button type="button" key={n} onClick={() => change({ ...goal, budget: String(n * 10000) })}>{n}만</button>)}</div>
      : next && <button type="button" className={s.find} onClick={() => change(aimAt(goal, next.cut))}>{num(next.cut)}까지 가장 싼 조합 찾기</button>}
    {!asked && <button type="button" className={s.type} aria-expanded={typing} onClick={() => setTyping(!typing)}>
      <SlidersHorizontal size={14} />{typing ? "접기" : "예산이나 목표 직접 정하기"}</button>}
  </section>;
}

/** While the character is read: the same places, still empty, so the result fills them without a jump. */
export function StrategyOpening({ name }: { name: string }) {
  return <div className={s.view} aria-busy="true">
    <section className={t.band + " " + s.hero}>
      <div className={s.profile}><div className={s.face} /><div>
        <h1>{name}</h1><p>&nbsp;</p><strong>&nbsp;</strong><span role="status">장비와 시세를 불러오고 있어요</span></div></div>
      <div className={s.say} aria-hidden="true"><h2>&nbsp;</h2></div>
      <div className={s.gauge}><Gauge /></div>
    </section>
    <div className={s.deal} aria-hidden="true"><div className={s.ask} data-empty="true" /></div>
    <div className={o.opening + " " + s.blank} aria-hidden="true">{[0, 1, 2].map(x =>
      <div key={x} className={o.openingRows}>{Array.from({ length: 8 }, (_, i) => <div key={i}><i /><i /><i /><i /></div>)}</div>)}</div>
  </div>;
}

/** Before a goal is set: the upgrades that give the most for their gold. */
function Best({ d, best }: { d: DashboardView; best: Line[] }) {
  const top = best.map((line, i) => ({ line, place: i + 1 })).filter(x => !d.pickedOf(x.line).length).slice(0, 3);
  return <section className={s.best}>
    <h2>골드 대비 이득 순위<small>{top.length ? "하나만 올린다면 여기부터예요" : "골드로 올릴 것이 남아 있지 않아요"}</small></h2>
    <ol>{top.map(({ line: { row: r, members }, place }) => <li key={r.id}>
      <button type="button" onClick={() => d.edit(r)} title="누르면 단계별 비용">
        <strong aria-label={place + "위"}>{place}</strong><Mark row={r} />
        <span><b>{label(r)}</b><small>{d.stageLabel(r, r.from)} → {d.stageLabel(r, r.to)}{members.length > 1 && <i> ({members.length}개 중 1개)</i>}</small></span>
        <span><em>+{power(r.gain)}</em><small>{shortGold(r.gold!)} G</small></span>
        <span><b>{num(r.efficiency!)} G</b><small>1점당</small></span>
      </button>
    </li>)}</ol>
  </section>;
}

type Step = ReturnType<typeof planRoute>[number];
const costText = (n: number | null, row: Line["row"]) => n !== null ? (row.kind === "polish" ? "장비 " + (row.to - row.from) + "개 + " : "") + num(n) + " G" : isProgress(row.kind) ? row.kind === "slot" ? "비법서" : "같은 장비" : "가격 미확인";

function Route({ d, steps, children }: { d: DashboardView; steps: Step[]; children?: React.ReactNode }) {
  return <section id="upgrade-route" className={s.route} aria-label="올리는 순서">
    <p>{d.allocation ? "가진 재료를 위에서부터 먼저 씁니다. 그래서 이득이 큰 순서와 다를 수 있어요." : "남은 것 중 골드 대비 이득이 가장 큰 것부터예요. 위에서부터 차례로 올리세요."}
      {" "}오르는 전투력은 앞 순서를 끝낸 뒤의 값이라 장비창의 숫자와 조금 다릅니다.</p>
    <header aria-hidden="true"><span>올릴 것</span><span>드는 골드</span><span>오르는 전투력</span><span>여기까지 골드</span><span>여기까지 전투력</span></header>
    <ol>{steps.map(({ line, power: after, gold, cost, gain }) => {
      const { row, members } = line, name = label(row);
      return <li key={row.id}>
        <button type="button" onClick={() => row.gridSwap ? d.showGrid() : d.edit(row, true)}>
          <Mark row={row} />
          <span><b>{name}{members.length > 1 && " × " + members.length}</b>
            <small>{d.stageLabel(row, row.from)} → {d.stageLabel(row, row.to)}{members.some(m => d.pinned[m.id] !== undefined) && " · 직접 담음"}</small></span>
          <strong>{costText(cost, row)}</strong><em>+{power(gain)}</em>
          <span>{gold === null ? "가격 미확인" : num(gold) + " G"}</span><span>{power(after)}</span>
        </button>
        <button type="button" aria-label={name + " 순서에서 빼기"} title="계획에서 빼기" onClick={() => members.forEach(d.toggle)}><X size={16} /></button>
      </li>;
    })}</ol>
    {children}
  </section>;
}

/** Items the reader took out of the recommendation. Equal gems come back together. */
function Excluded({ d, diff, restore }: { d: DashboardView; diff: number | null; restore: (ids: string[]) => void }) {
  const lines = groupGems(d.p, d.rows.filter(r => d.excluded.includes(r.id)));
  if (!lines.length) return null;
  return <div className={s.note} data-kind="excluded">
    <span>추천에서 뺀 것 {lines.length}가지{diff !== null && <> · 빼기 전보다 <b>{diff > 0 ? "+" : ""}{num(diff)} G</b></>}</span>
    {lines.map(({ row, members }) => <button key={row.id} type="button" onClick={() => restore(members.map(m => m.id))}>
      <RotateCcw size={14} />{label(row)}{members.length > 1 && " " + members.length + "개"} 다시 넣기
    </button>)}
  </div>;
}

/** What to raise: the best three before anything is asked, the plan for it after. */
function Deal({ d, change, best, diff, restore }: { d: DashboardView; change: Change; best: Line[]; diff: number | null; restore: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const { p, plan, chosenLines, target, unreachable, allocation, eligible, manual, swap, customized, inverse } = d;
  const steps = useMemo(() => planRoute(p, chosenLines, !!allocation), [p, chosenLines, allocation]);
  // Items added by hand keep their stage, so the search has to work around them.
  const fixed = groupGems(p, manual).length, reached = !plan.missing && target !== null && plan.power >= target;
  const free = useMemo(() => inverse && fixed && !customized && !allocation && !swap && reached ? freeCost(p, eligible, target!) : null,
    [inverse, fixed, customized, allocation, swap, reached, p, eligible, target]);
  const saved = free === null ? 0 : Math.round(plan.gold - free), planned = !!chosenLines.length;
  const gems = chosenLines.length < d.chosen.length ? d.chosen.filter(r => r.kind === "gem").length : 0;
  function clear() {
    d.setPinned({}); d.setExcluded([]); d.setSwap(undefined);
    d.changeGoal({ ...d.goal, [d.goal.mode]: "" });
    d.resetStages(); setOpen(false);
  }
  function show() {
    setOpen(!open);
    // A sticky bar is already in view even when the steps are far above it.
    if (!open) requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: "start" }));
  }
  // Only what was added by hand is left when nothing else fits the budget.
  const found = d.optimizing && !customized && manual.length < d.chosen.length;
  const over = d.budget && !plan.missing ? plan.gold - d.limit : 0;
  const excluded = <Excluded d={d} diff={diff} restore={restore} />;
  const short = unreachable && <div className={s.note} data-kind="short" role="status">
    <span><CircleAlert size={16} />{limitOf(d)} <b>{power(unreachable.maximum)}</b>까지예요. 목표에 {power(unreachable.short)} 모자라요.</span>
    <button type="button" onClick={() => change(aimAt(d.goal, unreachable.maximum))}>{power(unreachable.maximum)}까지 비용 보기</button>
    <small>비법서나 같은 장비로 올리는 항목은 추천에 넣지 않아요. 장비창에서 직접 담으면 더 올라갑니다.</small>
  </div>;
  return <>
    <div className={s.anchor} ref={anchor} />
    <div className={s.deal} data-planned={planned || undefined}>
      <Ask d={d} change={change} />
      {planned ? <section className={s.summary}>
        <div className={s.total} aria-live="polite">
          <span>{found ? "추천 조합" : "직접 담은 것"} <b>{chosenLines.length}가지</b>{!!gems && <small> (보석 {gems}개 포함)</small>}</span>
          <strong>{plan.missing ? "가격 확인 필요" : num(plan.gold) + " G"}</strong>
          <span className={s.after}><i>하고 나면 </i><b>{power(plan.power)}</b> <em>+{power(plan.gain)}</em></span>
          {plan.value !== null && plan.value !== plan.gold && <span>가진 재료까지 치면 {num(plan.value)} G</span>}
          {!unreachable && target !== null && (reached ? <em className={s.reached}><Check size={15} /><span>목표에 닿아요</span></em>
            : !plan.missing && <span>목표에 {power(target - plan.power)} 모자라요</span>)}
          {over > 0 && <span className={s.over}>예산보다 {num(over)} G 많아요</span>}
        </div>
        <ol className={s.peek} aria-label="먼저 올릴 것">
          {steps.slice(0, 3).map(({ line: { row, members }, cost }, i) => <li key={row.id}>
            <button type="button" onClick={() => row.gridSwap ? d.showGrid() : d.edit(row, true)}>
              <strong>{i + 1}</strong><b>{label(row)}{members.length > 1 && " × " + members.length}</b>
              <span>{d.stageLabel(row, row.from)} → {d.stageLabel(row, row.to)}</span><small>{costText(cost, row)}</small>
            </button></li>)}
        </ol>
        <div className={s.actions}>
          <button type="button" className={s.show} aria-expanded={open} aria-controls="upgrade-route" onClick={show}>
            올리는 순서{steps.length > 3 && " " + steps.length + "가지"} {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          <button type="button" onClick={clear} title="계획 비우기" aria-label="계획 비우기"><RotateCcw size={16} /></button>
        </div>
      </section> : !d.optimizing ? <Best d={d} best={best} /> : short || <p className={s.note} data-kind="none">
        {target === p.power ? "현재 전투력으로 이미 달성한 목표예요." : "현재 조건에 맞는 골드 성장 항목이 없어요."}</p>}
    </div>
    {planned && short}
    {saved > 0 && <div className={s.note} role="status">
      <span>직접 담은 {fixed}가지의 단계를 그대로 둔 조합이에요. 고정을 풀면 <b>{num(saved)} G</b> 덜 들어요.</span>
      <button type="button" onClick={() => d.setPinned({})}><RotateCcw size={14} />고정 풀기</button>
    </div>}
    {open && planned ? <Route d={d} steps={steps}>{excluded}</Route> : excluded}
  </>;
}

function Tools({ d, board }: { d: DashboardView; board: Board }) {
  const [inventory, setInventory] = useState(false);
  const { mark, setMark, sums, table, setTable } = board;
  const view = !table ? "board" : d.chart ? "chart" : "table";
  const stock = Object.values(d.settings.stock).filter(Boolean).length;
  const typed = Object.values(d.prices).filter(n => n !== undefined).length;
  // A category picked in one view stays picked in the others.
  function show(id: "board" | "table" | "chart") {
    if (id === "board" && table) {
      setMark(d.kind); d.setFilter("all"); d.setKind(""); d.setAffordable(false);
    } else if (id !== "board" && !table) d.setKind(mark);
    setTable(id !== "board"); d.setChart(id === "chart");
  }
  return <>
    <div className={s.tools}>
      <div className={s.views} role="group" aria-label="보는 방식">
        {([["board", "장비창"], ["table", "표"], ["chart", "그래프"]] as const)
          .map(([id, name]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => show(id)}>{name}</button>)}
      </div>
      {!table && <StageModes d={d} className={s.views} />}
      {!table && <div className={s.kinds} role="group" aria-label="분류마다 모두 올렸을 때">
        <button type="button" aria-pressed={!mark} onClick={() => setMark("")}>전체</button>
        {sums.map(({ kind, count, gain }) =>
          <button key={kind} type="button" aria-pressed={mark === kind} onClick={() => setMark(mark === kind ? "" : kind)}
            title={plainKind[kind] + " " + count + "개를 모두 올리면 +" + power(gain) + " · " + words[kind].what}>
            <KindIcon kind={kind} size={14} />{plainKind[kind]}<small>+{num(gain)}</small>
          </button>)}
        {!!d.p.grid?.cores.length && <button type="button" onClick={d.showGrid}><KindIcon kind="core" size={14} />아크 그리드<ChevronRight size={13} /></button>}
      </div>}
      <div className={s.links}>
        <button type="button" onClick={() => setInventory(true)}><PackageOpen size={16} />가진 재료{stock > 0 && <b>{stock}</b>}</button>
        <Words />
      </div>
    </div>
    {inventory && <Modal title="가진 재료와 가격" onClose={() => setInventory(false)}>
      <Inventory market={d.market} settings={d.settings} update={d.update} optional expanded />
    </Modal>}
    {!!typed && <div className={s.note} data-kind="typed">
      <span><Pencil size={14} />직접 넣은 가격 {typed}개로 계산하고 있어요.</span>
      <button type="button" onClick={() => d.setPrices({})}><RotateCcw size={14} />시세로 되돌리기</button>
    </div>}
  </>;
}

export function StrategyResult({ d: source }: { d: DashboardView }) {
  const board = useBoard(source);
  const { goal, tab, plan, excluded, settings, prices, p } = source;
  const best = useMemo(() => bestValue(board.all.filter(l => !(l.row.kind === "core" && p.grid?.cores.length))), [board.all, p]);
  const places = useMemo(() => new Map(best.slice(0, 3).map((l, i) => [l.row.id, i + 1])), [best]);
  // The bar fills once per search. Coming back from another menu shows it filled.
  const [arriving, setArriving] = useState(true);
  const [before, setBefore] = useState<{ gold: number; goal: Goal; settings: typeof settings; prices: typeof prices }>();
  function restore(ids: string[]) {
    source.setExcluded(prev => prev.filter(x => !ids.includes(x)));
    setBefore(undefined);
  }
  const d: DashboardView = { ...source, pin(row) { setBefore(undefined); source.pin(row); }, toggle(row) {
    if (excluded.includes(row.id)) return restore([row.id]);
    if (source.inverse && source.selected.has(row.id) && !plan.missing && plan.power >= source.target!) {
      setBefore({ gold: plan.gold, goal, settings, prices });
    } else setBefore(undefined);
    source.toggle(row);
  } };
  const diff = before && !d.customized && before.goal === goal && before.settings === settings && before.prices === prices &&
    !plan.missing && !d.unreachable && d.inverse && plan.power >= d.target! ? Math.round(plan.gold - before.gold) : null;
  function change(value: Goal) {
    d.changeGoal(value);
    d.setAuto(true);
  }
  return <div className={s.view} data-arriving={arriving || undefined}>
    <Hero d={d} change={change} arriving={arriving} arrived={() => setArriving(false)} />
    {d.gridSeen && <GridView d={d} />}
    {tab === "gems" && <GemsView d={d} />}
    {tab === "main" ? <>
      <Deal d={d} change={change} best={best} diff={diff} restore={restore} />
      <Tools d={d} board={board} />
      <PendingStages d={d} />
      {board.table ? <Comparisons d={d} separateViews /> : <Equipment d={d} board={board} places={places} />}
    </> : <PlanBar d={d} always />}
    <Details d={d} />
  </div>;
}
