import { useMemo, useState } from "react";
import { scoreModel } from "@/lib/growth/projection";
import { coreSteps } from "@/lib/growth/dealer";
import { type Collected, isProgress, Kind, Snapshot } from "@/lib/growth/types";
import { allTargets, Comparison, evaluate } from "@/lib/growth/cost";
import { type Graded, gradedText, infusionGoal, wantedLines } from "@/lib/growth/options";
import type { Effect } from "@/lib/growth/infusion";
import { lastPolish, polishAt } from "@/lib/growth/polish-stages";
import { candidates } from "@/lib/growth/power";
import { powerPlanner, suggest, total } from "@/lib/growth/plan";
import { allocate, finiteStock, planStock } from "@/lib/growth/resource-plan";
import { comparisonRows, infusionStage, infusionTo, leadsTo, openingStage, stageChanges, withStages, type Span, type StageMode } from "@/lib/growth/stages";
import { groupGems, sameGems, type Line } from "@/lib/growth/gem-groups";
import type { Refining } from "@/lib/growth/refine";
import type { Prices } from "@/lib/growth/grid-compare";
import { gridId } from "@/lib/growth/grid-gems";
import { nextStop, stagesTo } from "@/lib/growth/route";
import { keepLast, share, type Work } from "@/lib/growth/work";
import { belowCurrent, type Goal, initialGoal } from "./goal";
import { bare, phaseName } from "./words";

export type Sort = "gain" | "gold" | "efficiency";
export type Filter = "all" | "gold" | "progress";
export const shortKind: Record<Kind, string> = {
  polish: "연마", slot: "각인 슬롯", core: "아크 그리드", avatar: "아바타",
  refine: "재련", phase: "마력 주입", tune: "연마 옵션", book: "유각", gem: "보석"
};
/** Names for a reader who has not met the short ones. */
export const plainKind: Record<Kind, string> = { ...shortKind, book: "각인서" };

export function formatStage(p: Snapshot["profile"], row: Pick<Comparison, "kind" | "index">, stage: number) {
  if (row.kind === "core") {
    const core = p.combat?.arkGrid?.cores?.[row.index];
    return (core ? coreSteps(core.name)[stage]?.label : undefined) ?? String(stage);
  }
  if (row.kind === "avatar") {
    if (p.avatarSlots?.length === 4) return stage === 0 ? "없음" : stage === 1 ? "영웅 1%" : "전설 2%";
    return "+" + stage + "%";
  }
  if (row.kind === "phase") {
    const { phase, goal } = infusionGoal(p, row.index, stage);
    return (phase || bare) + (goal ? " · " + gradedText(wantedLines(goal.lines)) : "");
  }
  if (row.kind === "tune") return stage === 0 ? "지금" : stage + "줄";
  if (row.kind === "polish" && stage > lastPolish) {
    const { grade, polish } = polishAt(p.gear.find(g => g.id === row.index)!, stage);
    return grade + " " + polish;
  }
  return String(stage);
}

/** What a row changes, from the stage before it to its own. An infusion raises the phase, asks for better lines, or both. */
export function formatStretch(p: Snapshot["profile"], row: Comparison): Graded {
  if (row.kind !== "phase") return [formatStage(p, row, row.from) + " → " + formatStage(p, row, row.to)];
  const from = infusionGoal(p, row.index, row.from), { phase, goal } = infusionGoal(p, row.index, row.to);
  const raised = from.phase !== phase, drawn = goal && goal !== from.goal;
  return [raised ? phaseName(from.phase) + " → " + (from.phase ? phase : phaseName(phase)) : "", raised && drawn ? " · " : "", ...drawn ? wantedLines(goal.lines) : []];
}

export type DashboardProps = {
  settings: Refining; update: (next:Refining)=>void;
  data: Snapshot; compare: (slot: number, phase: number, lines?: Effect[]) => void;
  paused?: boolean;
  showPolish: (slot: number, line: number) => void;
  showGrid: () => void;
  tab?: "main" | "gems" | "grid";
  checking?: boolean;
  collection?: Collected[];
};

type Picks = Record<string, number>;
const priceAll = keepLast(function* (p: Snapshot["profile"], market: Snapshot["market"], owned: boolean, prices: Record<string, number | undefined>,
  settings: Refining, reuse: boolean, replaceBound: boolean): Work<Comparison[][]> {
  const bases = candidates(p, replaceBound), groups: Comparison[][] = [];
  for (const base of bases) {
    groups.push(allTargets(p, market, base, owned, prices, settings, reuse));
    yield groups.length / bases.length;
  }
  return groups;
});
/** Stages the reader put together in a popup, which are not among those the plan chooses from. */
const priceOwn = keepLast(function* (p: Snapshot["profile"], market: Snapshot["market"], groups: Comparison[][], own: string[], owned: boolean,
  prices: Record<string, number | undefined>, settings: Refining): Work<Comparison[]> {
  return own.map(key => {
    const [id, to] = key.split(":"), [base] = groups.find(g => g[0].id === id)!;
    return evaluate(p, market, { ...base, to: Number(to) }, owned, prices[key], settings);
  });
});
const ownStages = (groups: Comparison[][], picks: Picks) => groups.flatMap(g => g[0].kind === "phase" && picks[g[0].id] !== undefined &&
  !g.some(r => r.to === picks[r.id]) ? [g[0].id + ":" + picks[g[0].id]] : []);
const planAll = keepLast(planStock);
const pinnedRows = (paths: Comparison[], pinned: Picks, swap?: Comparison) => paths.filter(r => pinned[r.id] === r.to).concat(swap ? [swap] : []);
const openRows = (paths: Comparison[], excluded: string[], swap?: Comparison) => paths.filter(r => !excluded.includes(r.id) &&
  !(r.kind === "core" && (swap?.gridSwap?.layout || r.index === swap?.index)));
/** A target out of reach is planned as far as it goes. */
const within = (target: number | null, planner: ReturnType<typeof powerPlanner>) => target === null || !planner ? target : Math.min(target, planner.maximum);

/** Everything the result screen knows and can do, apart from how it is drawn. */
export function useDashboard({ data, compare, showPolish, settings, update, showGrid, tab = "main", checking, collection }: DashboardProps) {
  const { profile: p, market } = data;
  const model = scoreModel(p);
  const [goal, setGoal] = useState(initialGoal);
  const next = nextStop(p.power);
  const [targets, setTargets] = useState<Record<string, number>>({});
  const [prices, setPrices] = useState<Record<string, number | undefined>>({});
  const [pinned, setPinned] = useState<Record<string, number>>({});
  const [excluded, setExcluded] = useState<string[]>([]);
  const [mode, setMode] = useState<StageMode>("step");
  const [applied, setApplied] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [kind, setKind] = useState<Kind | "">("");
  // The table opens by gold per point, cheapest first, until the reader sorts it.
  const [sort, setSort] = useState<Sort>("efficiency");
  const [planFirst, setPlanFirst] = useState(true);
  const [asc, setAsc] = useState(true);
  const [owned, setOwned] = useState(false);
  const [reuse, setReuse] = useState(false);
  const [replaceBound, setReplaceBound] = useState(false);
  // Keep finished gem simulations while the user visits another menu.
  const [gridSeen, setGridSeen] = useState(tab === "grid");
  if (tab === "grid" && !gridSeen) setGridSeen(true);
  const [gridPick,setGridPick] = useState<{profile:Snapshot["profile"];row:Comparison}>();
  const swap = gridPick?.profile===p ? gridPick.row : undefined;
  const setSwap = (row?:Comparison)=>setGridPick(row ? {profile:p,row} : undefined);
  const [gridPrices,setGridPrices] = useState<Prices>({manual:{},pheon:""});
  const [affordable, setAffordable] = useState(false);
  const [chart, setChart] = useState(false);
  const [editing, setEditing] = useState("");
  const [editPlan, setEditPlan] = useState(false);
  const [editSpan, setEditSpan] = useState<Span>();
  const [focus, setFocus] = useState("");
  const budget = goal.mode === "budget" ? goal.budget : "";
  const limit = budget ? Number(budget) : Infinity;
  const invalid = belowCurrent(goal, p.power);
  const target = invalid || goal.mode === "budget" || !goal[goal.mode] ? null :
    Math.round((Number(goal[goal.mode]) + (goal.mode === "gain" ? p.power : 0)) * 100) / 100;
  const optimizing = !!budget || target !== null;
  const inverse = optimizing && target !== null;

  const groups = useMemo(() => priceAll.now(p, market, owned, prices, settings, reuse, replaceBound), [p, market, owned, prices, settings, reuse, replaceBound]);
  const own = useMemo(() => priceOwn.now(p, market, groups, ownStages(groups, pinned), owned, prices, settings), [p, market, groups, pinned, owned, prices, settings]);
  const paths = useMemo(() => [...groups.flat(), ...own], [groups, own]);
  const manual = useMemo(() => pinnedRows(paths, pinned, swap), [paths, pinned, swap]);
  const eligible = useMemo(() => openRows(paths, excluded, swap), [paths, excluded, swap]);
  // Made when it is first asked for: by a target, or by the bar when it is taken hold of.
  const plannerOf = useMemo(() => {
    let made: ReturnType<typeof powerPlanner> | undefined;
    return () => made === undefined ? made = powerPlanner(p, eligible, manual) : made;
  }, [p, eligible, manual]);
  const planner = inverse ? plannerOf() : null;
  /** The most that gold alone can reach. */
  const furthest = () => Math.max(p.power, plannerOf()?.maximum ?? 0);
  const aimed = within(target, planner);
  const recommendationStock = useMemo(()=>finiteStock(settings,owned) ?
    planAll.now(p,market,eligible,manual,settings,owned,limit,aimed,optimizing) : null,
    [p,market,eligible,manual,settings,owned,limit,aimed,optimizing]);
  /** Makes the answers for other materials ahead of showing them, in parts. The two above then find them ready. */
  function* recalculate(next: Refining): Work<void> {
    const groups = yield* share(priceAll.inParts(p, market, owned, prices, next, reuse, replaceBound), 0, .1);
    const paths = [...groups.flat(), ...yield* priceOwn.inParts(p, market, groups, ownStages(groups, pinned), owned, prices, next)];
    if (!finiteStock(next, owned)) return;
    const manual = pinnedRows(paths, pinned, swap), eligible = openRows(paths, excluded, swap);
    const aimed = within(target, inverse ? powerPlanner(p, eligible, manual) : null);
    yield* share(planAll.inParts(p, market, eligible, manual, next, owned, limit, aimed, optimizing), .1, 1);
  }
  const recommended = useMemo(() => {
    if (recommendationStock) return recommendationStock.rows;
    if (!optimizing) return manual;
    if (aimed !== null) return planner?.cheapest(aimed) ?? manual;
    return suggest(p, eligible, manual, limit);
  }, [p, optimizing, aimed, planner, eligible, manual, limit, recommendationStock]);

  // Keep the optimizer result intact so changing the comparison cannot mutate the plan.
  const adjusted = useMemo(() => withStages(groups, recommended, applied), [groups, recommended, applied]);
  const customized = adjusted.some((r, i) => r.to !== recommended[i].to);
  const allocation = useMemo(() => customized && recommendationStock
    ? allocate(p, market, adjusted, owned, settings) : recommendationStock, [p, market, adjusted, owned, settings, customized, recommendationStock]);
  const chosen = allocation?.rows ?? adjusted;
  const selected = useMemo(() => new Map(chosen.map(row => [row.id, row.to])), [chosen]);
  const rows = comparisonRows(groups, mode, targets, own);
  const coreRows = rows.filter(r=>r.kind==="core");
  const plan = total(p, chosen);
  // How far gold alone gets when it cannot reach the target. The plan goes that far.
  const unreachable = !customized && planner && target !== null && target > planner.maximum
    ? { maximum: planner.maximum, short: target - planner.maximum } : null;
  const unpriced = !customized && inverse && eligible.some(r => !isProgress(r.kind) && r.gold == null && pinned[r.id] === undefined);
  const filtered = rows.filter(r =>
    !(p.grid?.cores.length && r.kind==="core") &&
    (filter === "all" || isProgress(r.kind) === (filter === "progress")) &&
    (!kind || kind === r.kind) &&
    (!affordable || !budget || r.kind === "slot" || (r.gold !== null && r.gold <= limit))
  );
  // Rows show one stage while the plan may go further. Only a stage the reader picked differs from it.
  const changes = stageChanges(chosen, filtered.filter(r => mode === "max" || targets[r.id] !== undefined));
  const changeCount = Object.keys(changes).length;
  const draft = changeCount ? withStages(groups, chosen, changes) : chosen;
  const previewStock = changeCount && allocation ? allocate(p, market, draft, owned, settings) : allocation;
  const preview = previewStock?.rows ?? draft;
  // A row in the plan costs what the materials left for it make of it.
  const shown = (row: Comparison) => preview.find(r => r.id === row.id && r.to === row.to) ?? row;
  const previewTotal = changeCount ? total(p, preview) : plan;
  const list = filtered.map(shown).sort((a, b) => {
    if (planFirst && optimizing) {
      const order = Number(selected.has(b.id)) - Number(selected.has(a.id));
      if (order) return order;
    }
    const x = sort === "efficiency" && isProgress(a.kind) ? null : a[sort];
    const y = sort === "efficiency" && isProgress(b.kind) ? null : b[sort];
    if (x === null || y === null) return x === y ? b.gain - a.gain : x === null ? 1 : -1;
    return (asc ? x - y : y - x) || b.gain - a.gain;
  });
  const lines = groupGems(p, list);
  const gemRows = rows.filter(r => r.kind === "gem")
    .map(shown).sort((a, b) => b.gain - a.gain);
  const gemLines = groupGems(p, gemRows), chosenLines = useMemo(() => groupGems(p, chosen), [p, chosen]);
  const stageModes: { id: StageMode; text: string; title: string }[] = [
    { id: "step", text: "한 단계씩", title: "지금보다 한 단계 위" },
    { id: "max", text: "끝까지", title: "마지막 단계" }
  ];
  const modeIdx = Math.max(0, stageModes.findIndex(m => m.id === mode));
  const gridVisible=!!p.grid?.cores.length && filter!=="progress" && (!kind || kind==="core") && !chart;
  const editingBase = (editPlan ? chosen : list).find(r => r.id === editing) ??
    rows.find(r => r.id === editing) ??
    [...coreRows, ...gemRows].find(r=>r.id===editing);
  const editStock = editPlan ? allocation : previewStock;
  const editSettings = editStock?.before[editing] ?? settings;
  /** Every stage of a row, at what the materials left for it make of the price. */
  function pathsOf(row: Comparison, stock = allocation) {
    const before = stock?.before[row.id];
    return before ? allTargets(p, market, row, owned, prices, before, reuse) : paths.filter(r => r.id === row.id);
  }
  /** The way to a planned row, stage by stage. An infusion asks for the wanted lines from its first phase on. */
  function wayTo(row: Comparison) {
    if (row.kind !== "phase") return stagesTo(pathsOf(row), row);
    const { phase, rank } = infusionStage(row.to), first = infusionStage(row.from).phase + 1;
    const before = Array.from({ length: Math.max(0, phase - first) }, (_, i) => infusionTo(first + i, rank));
    return stagesTo(before.map(to => evaluate(p, market, { ...row, to }, owned, prices[row.id + ":" + to], allocation?.before[row.id] ?? settings)), row);
  }
  const editingPaths = editingBase ? pathsOf(editingBase, editStock) : [];
  const editingRow = openingStage(editingPaths, editSpan) ?? editingBase;
  const bound = p.gems.filter(g=>g.source==="character");
  const free = p.rosterSlots?.filter(l=>l===0).length ?? 0;
  const shared = p.gems.length-bound.length;
  function category(row: Comparison) {
    if (row.kind!=="gem") return plainKind[row.kind];
    return p.gems.find(g=>g.id===row.index)?.source==="character" ? "귀속 교체" : "원정대 보석";
  }
  function stageLabel(r: Comparison, stage: number) {
    return formatStage(p, r, stage);
  }
  const stretch = (r: Comparison) => formatStretch(p, r);
  function changeGoal(next: Goal) {
    setGoal(next);
    setPlanFirst(true);
    resetStages();
  }

  function resetStages() {
    setMode("step");
    setTargets({});
    setApplied({});
  }

  /** span: the stages the pressed row stands for. It opens at the first of them. */
  function edit(row: Comparison, fromPlan = false, span?: Span) {
    setEditPlan(fromPlan);
    setEditSpan(span);
    setEditing(row.id);
  }

  function clearStage(id: string) {
    setApplied(prev => { const copy = { ...prev }; delete copy[id]; return copy; });
  }

  function pin(row: Comparison) {
    if (row.kind==="core" && (swap?.gridSwap?.layout || row.index===swap?.index)) setSwap(undefined);
    clearStage(row.id);
    setTargets(prev => ({ ...prev, [row.id]: row.to }));
    setPinned(prev => ({ ...prev, [row.id]: row.to }));
    setExcluded(prev => prev.filter(id => id !== row.id));
  }

  function toggle(row: Comparison) {
    if (row.id===gridId) { setSwap(undefined); return; }
    if (!selected.has(row.id)) return pin(row);
    clearStage(row.id);
    setTargets(prev => { const copy = { ...prev }; delete copy[row.id]; return copy; });
    setPinned(prev => { const copy = { ...prev }; delete copy[row.id]; return copy; });
    if (optimizing) setExcluded(prev => [...prev, row.id]);
  }

  const pickedOf = (line: Line) => line.members.filter(r => selected.has(r.id));

  /** The stage a line reaches in the plan when that is past the one it shows. */
  function plannedPast(line: Line) {
    const to = Math.max(0, ...pickedOf(line).map(r => selected.get(r.id)!));
    return leadsTo(line.row.kind, line.row.to, to) ? to : undefined;
  }

  function aim(line: Line, to: number) {
    setTargets(prev => ({ ...prev, ...Object.fromEntries(line.members.map(r => [r.id, to])) }));
  }

  // A target chosen for a line of gems moves the ones in the plan, or puts the first one in.
  function applyPath(path: Comparison) {
    const line = [...lines, ...gemLines, ...chosenLines].find(l => l.members.some(r => r.id === path.id));
    if (path.kind !== "gem" || !line) return pin(path);
    const picked = pickedOf(line);
    aim(line, path.to);
    for (const r of picked.length ? picked : [path]) pin({ ...r, to: path.to });
  }

  function setPrice(row: Comparison, gold?: number) {
    setPrices({ ...prices, ...Object.fromEntries(sameGems(p, row, rows).map(r => [r.id + ":" + row.to, gold])) });
  }

  function reveal(row: Comparison) {
    setFocus(row.id);
    setChart(false);
    const id = lines.find(l => l.members.some(r => r.id === row.id))?.row.id ?? row.id;
    requestAnimationFrame(() => {
      const item = document.getElementById(id);
      item?.scrollIntoView({ block: "center" });
      item?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    });
  }

  return {
    p, market, model, goal, setTargets, prices, setPrices, pinned, setPinned, excluded, setExcluded, mode,
    setMode, setApplied, filter, setFilter, kind, setKind, sort, setSort, planFirst, setPlanFirst, asc, setAsc,
    owned, setOwned, reuse, setReuse, replaceBound, setReplaceBound, gridSeen, swap,
    setSwap, gridPrices, setGridPrices, affordable, setAffordable, chart, setChart, setEditing, focus, setFocus,
    budget, limit, target, optimizing, inverse, groups, manual, eligible, recommended, customized, allocation,
    chosen, selected, rows, coreRows, plan, unreachable, furthest, unpriced, changes, changeCount, previewStock, preview,
    previewTotal, list, lines, gemLines, chosenLines, stageModes, modeIdx, gridVisible, editingRow,
    editSettings, editingPaths, editSpan, bound, free, shared, category, stageLabel, stretch, changeGoal, resetStages, edit, pin,
    toggle, pickedOf, plannedPast, pathsOf, wayTo, aim, applyPath, setPrice, reveal, data, settings, update, recalculate, compare, showPolish, showGrid,
    tab, checking, collection, next
  };
}

export type DashboardView = ReturnType<typeof useDashboard>;
