import { useMemo, useState } from "react";
import { ChevronRight, PackageOpen, Pencil, RotateCcw } from "lucide-react";
import { bestValue, openRaids, planRoute, stagesAhead, stagesTo, type RouteStep } from "@/lib/growth/route";
import { Comparisons, GemsView, GridView } from "./dashboard-parts";
import { PowerSteps, type Goal } from "./goal";
import { Count, Gauge } from "./gauge";
import { Equipment } from "./board";
import { aimAt, Dock, DockOpening, type Change } from "./dock";
import { Details, goalOf, KindIcon, limitOf, Missed, NameLink, Portrait, PowerNote } from "./result-parts";
import { Inventory, StockMissing } from "./refine-controls";
import { Modal, num, power } from "./shared";
import { useBoard, type Board } from "./use-board";
import { type DashboardProps, type DashboardView, plainKind, useDashboard } from "./use-dashboard";
import { words } from "./words";
import { useDraft } from "./use-draft";
import s from "./result.module.css";
import o from "./planner.module.css";
import t from "./theme.module.css";
import f from "./refine.module.css";

/** Who it is and how far the next stop is. */
function Hero({ d, change, arriving, arrived }: { d: DashboardView; change: Change; arriving: boolean; arrived: () => void }) {
  const { p, plan, goal, target, unreachable } = d;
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
          : unreachable ? <>{stop.label}까지 <mark data-short="true">{num(Math.ceil(unreachable.short))}</mark> 모자라요</>
          : <>{stop.label}까지 <mark>{num(Math.ceil(stop.cut - p.power))}</mark> 남았어요</>}</h2>
        <p>{unreachable ? <>{limitOf(d)} <b>{power(unreachable.maximum)}</b>까지 올릴 수 있어요</>
          : open.length ? <>지금 갈 수 있는 곳 <b>{open.map(r => r.name + " " + r.difficulty).join(", ")}</b></> : "아직 입장할 수 있는 2부 레이드가 없어요"}</p>
        <Missed d={d} />
        <PowerSteps current={p.power} goal={goal} change={change} brief="전체 구간" />
      </div>
      <div className={s.gauge}><Gauge now={p.power} plan={plan.power} target={target} limit={d.furthest} aim={to => change(aimAt(goal, to))} arriving={arriving} arrived={arrived} /></div>
    </>}
  </section>;
}

/** While the character is read: the same places, still empty, so the result fills them without a jump. */
export function ResultOpening({ name }: { name: string }) {
  return <div className={s.view} data-fill="true" aria-busy="true">
    <section className={t.band + " " + s.hero}>
      <div className={s.profile}><div className={s.face} /><div>
        <h1>{name}</h1><p>&nbsp;</p><strong>&nbsp;</strong><span role="status">장비와 시세를 불러오고 있어요</span></div></div>
      <div className={s.say} aria-hidden="true"><h2>&nbsp;</h2></div>
      <div className={s.gauge}><Gauge /></div>
    </section>
    <div className={o.opening + " " + s.blank} aria-hidden="true">{[0, 1, 2].map(x =>
      <div key={x} className={o.openingRows}>{Array.from({ length: 8 }, (_, i) => <div key={i}><i /><i /><i /><i /></div>)}</div>)}</div>
    <DockOpening />
  </div>;
}

function Tools({ d, board }: { d: DashboardView; board: Board }) {
  const [inventory, setInventory] = useState(false);
  const draft = useDraft(d.settings, d.update, d.recalculate);
  const { mark, setMark, sums, table, setTable } = board;
  const view = !table ? "board" : d.chart ? "chart" : "table";
  const stock = Object.values(d.settings.stock).filter(Boolean).length;
  const ask = !d.owned && !Object.keys(d.settings.stock).length;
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
      {!table && <div className={s.kinds} role="group" aria-label="분류마다 모두 한 단계씩 올렸을 때">
        <button type="button" aria-pressed={!mark} onClick={() => setMark("")}>전체</button>
        {sums.map(({ kind, count, gain }) =>
          <button key={kind} type="button" aria-pressed={mark === kind} onClick={() => setMark(mark === kind ? "" : kind)}
            title={plainKind[kind] + " " + count + "개를 모두 한 단계씩 올리면 +" + power(gain) + " · " + words[kind]}>
            <KindIcon kind={kind} size={14} />{plainKind[kind]}<small>+{num(gain)}</small>
          </button>)}
        {!!d.p.grid?.cores.length && <button type="button" onClick={d.showGrid}><KindIcon kind="core" size={14} />아크 그리드<ChevronRight size={13} /></button>}
      </div>}
      <div className={s.links}>
        <button type="button" className={f.stock} onClick={() => setInventory(true)}><PackageOpen size={16} />가진 재료{stock > 0 && <b>{stock}</b>}{ask && <StockMissing />}</button>
      </div>
    </div>
    {inventory && <Modal title="가진 재료와 가격" size="full" onClose={() => setInventory(false)}>
      <Inventory market={d.market} draft={draft} done={() => setInventory(false)} />
    </Modal>}
    {!!typed && <div className={s.note} data-kind="typed">
      <span><Pencil size={14} />직접 넣은 가격 {typed}개로 계산하고 있어요.</span>
      <button type="button" onClick={() => d.setPrices({})}><RotateCcw size={14} />시세로 되돌리기</button>
    </div>}
  </>;
}

export function Result(props: DashboardProps) {
  const source = useDashboard(props);
  const board = useBoard(source);
  const { goal, tab, plan, excluded, settings, prices, p } = source;
  const best = useMemo(() => bestValue(board.shown.filter(l => !(l.row.kind === "core" && p.grid?.cores.length))), [board.shown, p]);
  const places = useMemo(() => new Map(best.slice(0, 3).map((l, i) => [l.row.id, i + 1])), [best]);
  // The bar fills once per search. Coming back from another menu shows it filled.
  const [arriving, setArriving] = useState(true);
  const [joined, setJoined] = useState(false);
  const [before, setBefore] = useState<{ gold: number; goal: Goal; settings: typeof settings; prices: typeof prices }>();
  function restore(ids: string[]) {
    source.setExcluded(prev => prev.filter(x => !ids.includes(x)));
    setBefore(undefined);
  }
  // What a change to a plan that reaches its target costs is said next to it.
  function compareWith(changed: boolean) {
    setBefore(changed && source.inverse && !plan.missing && plan.power >= source.target! ? { gold: plan.gold, goal, settings, prices } : undefined);
  }
  const d: DashboardView = { ...source, pin(row) { setBefore(undefined); source.pin(row); }, toggle(row) {
    if (excluded.includes(row.id)) return restore([row.id]);
    compareWith(source.selected.has(row.id));
    source.toggle(row);
  } };
  /** Without a stage the ones after it go too, and the item stays where the stage before it left it. */
  function drop({ line, back }: RouteStep) {
    if (back === undefined) return line.members.forEach(d.toggle);
    compareWith(true);
    line.members.forEach(m => source.pin({ ...m, to: back }));
  }
  const diff = before && !d.customized && before.goal === goal && before.settings === settings && before.prices === prices &&
    !plan.missing && !d.unreachable && d.inverse && plan.power >= d.target! ? Math.round(plan.gold - before.gold) : null;
  const { chosen, chosenLines, allocation, groups } = d;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- pathsOf reads only groups, the prices behind them and the allocation
  const steps = useMemo(() => planRoute(p, chosenLines, !!allocation, row => stagesTo(source.pathsOf(row), row)), [p, chosenLines, allocation, groups]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the same as above
  const ahead = useMemo(() => stagesAhead(p, groups.filter(g => !(g[0].kind === "core" && p.grid?.cores.length)).map(g => source.selected.has(g[0].id) ? source.pathsOf(g[0]) : g), chosen), [p, groups, chosen, allocation]);
  return <div className={s.view} data-fill={tab === "main" && !board.table || undefined} data-arriving={arriving || undefined}>
    <Hero d={d} change={d.changeGoal} arriving={arriving} arrived={() => setArriving(false)} />
    {d.gridSeen && <GridView d={d} />}
    {tab === "gems" && <GemsView d={d} />}
    {tab === "main" && <>
      <Tools d={d} board={board} />
      {board.table ? <Comparisons d={d} /> : <Equipment d={d} board={board} places={places} />}
    </>}
    <Dock key={tab} d={d} change={d.changeGoal} ahead={ahead} steps={steps} joined={joined} setJoined={setJoined} diff={diff} drop={drop} restore={restore} />
    <Details d={d} />
  </div>;
}
