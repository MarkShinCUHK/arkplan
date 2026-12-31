import { useMemo, useState } from "react";
import { scoreModel } from "@/lib/growth/projection";
import { coreSteps } from "@/lib/growth/dealer";
import { type Collected, isProgress, Kind, Snapshot } from "@/lib/growth/types";
import { allTargets, Comparison } from "@/lib/growth/cost";
import { candidates } from "@/lib/growth/power";
import { powerPlanner, suggest, total } from "@/lib/growth/plan";
import { allocate, finiteStock, stockPlan } from "@/lib/growth/resource-plan";
import { comparisonRows, stageChanges, withStages, type StageMode } from "@/lib/growth/stages";
import { groupGems, sameGems, type Line } from "@/lib/growth/gem-groups";
import { type Refining, initialRefining } from "@/lib/growth/refine";
import type { Prices } from "@/lib/growth/grid-compare";
import { gridId } from "@/lib/growth/grid-gems";
import { nextStop, valueRanks } from "@/lib/growth/route";
import { belowCurrent, type Goal } from "./goal";
import type { Look } from "./look";

export type Sort = "gain" | "gold" | "efficiency";
export type Filter = "all" | "gold" | "progress";
export const shortKind: Record<Kind, string> = {
  polish: "연마", slot: "각인 슬롯", core: "아크 그리드", avatar: "아바타",
  refine: "재련", phase: "마력 주입", book: "유각", gem: "보석"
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
  return String(stage);
}

export type DashboardProps = {
  settings: Refining; update: (next:Refining)=>void;
  data: Snapshot; initialGoal: Goal; compare: (slot: number, phase: number) => void;
  showPolish: (slot: number, line: number) => void;
  showGrid: () => void;
  tab?: "main" | "gems" | "grid";
  checking?: boolean;
  collection?: Collected[];
  look?: Look;
};

/** Everything the result screen knows and can do, apart from how it is drawn. */
export function useDashboard({ data, initialGoal, compare, showPolish, settings, update, showGrid, tab = "main", checking, collection, look }: DashboardProps) {
  const { profile: p, market } = data;
  const model = scoreModel(p);
  const jointPlan = !!model || p.role === "dealer";
  const fresh = !!look && look !== "now";
  const [asked, setGoal] = useState(initialGoal);
  const [touched, setTouched] = useState(false);
  // The guide starts from the next raid until the player names a goal.
  const next = nextStop(p.power);
  const guided = look === "b" && !touched && next && !asked.budget && !asked.target && !asked.gain;
  const goal: Goal = guided ? { ...asked, mode: "target", target: String(next.cut) }
    : look === "e" && !touched && !asked[asked.mode] ? { ...asked, mode: "target" } : asked;
  const [targets, setTargets] = useState<Record<string, number>>({});
  const [prices, setPrices] = useState<Record<string, number | undefined>>({});
  const [pinned, setPinned] = useState<Record<string, number>>({});
  const [auto, setAuto] = useState(true);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [mode, setMode] = useState<StageMode>("best");
  const [applied, setApplied] = useState<Record<string, number>>({});
  const [listFilter, setFilter] = useState<Filter>("all");
  // A and B group every upgrade themselves. C can still open the old table with its filter.
  const filter = look === "a" || look === "b" ? "all" : listFilter;
  const [kind, setKind] = useState<Kind | "">("");
  // E opens the table by gold per point, cheapest first, until the reader sorts it.
  const [sorted, setSort] = useState<Sort>();
  const sort = sorted ?? (look === "e" ? "efficiency" : "gain");
  const [planFirst, setPlanFirst] = useState(true);
  const [ascending, setAsc] = useState<boolean>();
  const asc = ascending ?? look === "e";
  const [owned, setOwned] = useState(false);
  const [reuse, setReuse] = useState(false);
  const [replaceBound, setReplaceBound] = useState(false);
  const [expanded, setExpanded] = useState("");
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
  const [focus, setFocus] = useState("");
  const budget = goal.mode === "budget" ? goal.budget : "";
  const limit = budget ? Number(budget) : Infinity;
  const invalid = belowCurrent(goal, p.power);
  const target = invalid || goal.mode === "budget" || !goal[goal.mode] ? null :
    Math.round((Number(goal[goal.mode]) + (goal.mode === "gain" ? p.power : 0)) * 100) / 100;
  const optimizing = auto && (!!budget || target !== null);
  const inverse = optimizing && target !== null;

  const groups = useMemo(() => candidates(p, replaceBound).map(base =>
    allTargets(p, market, base, owned, prices, settings, reuse)), [p, market, owned, prices, settings, reuse, replaceBound]);
  const paths = useMemo(() => groups.flat(), [groups]);
  const manual = useMemo(() => paths.filter(r => pinned[r.id] === r.to).concat(swap?[swap]:[]), [paths, pinned, swap]);
  const eligible = useMemo(() => paths.filter(r => !excluded.includes(r.id) &&
    !(r.kind==="core" && (swap?.gridSwap?.layout || r.index===swap?.index))), [paths, excluded, swap]);
  const planner = useMemo(() => inverse ? powerPlanner(p, eligible, manual) : null,
    [inverse, p, eligible, manual]);
  const recommendationStock = useMemo(()=>finiteStock(settings,owned) ?
    stockPlan(p,market,eligible,manual,settings,owned,limit,target,optimizing) : null,
    [p,market,eligible,manual,settings,owned,limit,target,optimizing]);
  const recommended = useMemo(() => {
    if (recommendationStock) return recommendationStock.rows;
    if (!optimizing) return manual;
    if (target !== null) return planner?.cheapest(target) ?? manual;
    return suggest(p, eligible, manual, limit);
  }, [p, optimizing, target, planner, eligible, manual, limit, recommendationStock]);

  // Keep the optimizer result intact so changing the comparison cannot mutate the plan.
  const adjusted = withStages(groups, recommended, applied);
  const customized = adjusted.some((r, i) => r.to !== recommended[i].to);
  const allocation = customized && recommendationStock
    ? allocate(p, market, adjusted, owned, settings) : recommendationStock;
  const chosen = allocation?.rows ?? adjusted;
  const selected = new Map(chosen.map(row => [row.id, row.to]));
  const rows = comparisonRows(groups, recommended, mode, targets, limit);
  const coreRows = rows.filter(r=>r.kind==="core");
  const plan = total(p, chosen);
  // How far gold alone gets when it cannot reach the target.
  const unreachable = !customized && planner && target !== null && target > planner.maximum
    ? { maximum: planner.maximum, short: target - planner.maximum } : null;
  const unpriced = !customized && inverse && eligible.some(r => !isProgress(r.kind) && r.gold == null && pinned[r.id] === undefined);
  const filtered = rows.filter(r =>
    !(p.grid?.cores.length && r.kind==="core") &&
    (filter === "all" || isProgress(r.kind) === (filter === "progress")) &&
    (!kind || kind === r.kind) &&
    (!affordable || !budget || r.kind === "slot" || (r.gold !== null && r.gold <= limit))
  );
  const changes = stageChanges(chosen, filtered);
  const changeCount = Object.keys(changes).length;
  const draft = changeCount ? withStages(groups, chosen, changes) : chosen;
  const previewStock = changeCount && allocation ? allocate(p, market, draft, owned, settings) : allocation;
  const preview = previewStock?.rows ?? draft;
  const previewTotal = changeCount ? total(p, preview) : plan;
  const list = filtered.map(r => preview.find(item => item.id === r.id) ?? r).sort((a, b) => {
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
  const ranks = valueRanks(rows);
  const gemRows = rows.filter(r => r.kind === "gem")
    .map(r => preview.find(item => item.id === r.id) ?? r)
    .sort((a, b) => b.gain - a.gain);
  const gemLines = groupGems(p, gemRows), chosenLines = groupGems(p, chosen);
  const stageModes: { id: StageMode; text: string; plain: string; title: string }[] = [
    { id: "best", text: budget ? "예산" : "추천", plain: budget ? "예산 안에서" : "추천 단계", title: budget ? "예산 기준 추천 단계" : "추천 단계" },
    { id: "step", text: "+1단계", plain: "한 단계만", title: "현재보다 한 단계 위" },
    { id: "max", text: "최대", plain: "끝까지", title: "최대 단계" }
  ];
  const modeIdx = Math.max(0, stageModes.findIndex(m => m.id === mode));
  const gridVisible=!!p.grid?.cores.length && filter!=="progress" && (!kind || kind==="core") && !chart;
  const editingRow = (editPlan ? chosen : list).find(r => r.id === editing) ??
    (look === "e" ? rows.find(r => r.id === editing) : undefined) ??
    [...coreRows, ...gemRows].find(r=>r.id===editing);
  const editStock = editPlan ? allocation : previewStock;
  const editSettings = editStock?.before[editing] ?? settings;
  const editingPaths = (editingRow?.kind==="refine" || editingRow?.kind==="phase") && editSettings!==settings
    ? allTargets(p,market,editingRow,owned,prices,editSettings,reuse) : paths.filter(r=>r.id===editing);
  const bound = p.gems.filter(g=>g.source==="character");
  const free = p.rosterSlots?.filter(l=>l===0).length ?? 0;
  const shared = p.gems.length-bound.length;
  const kinds = look === "e" ? plainKind : shortKind;
  function category(row: Comparison) {
    if (row.kind!=="gem") return kinds[row.kind];
    return p.gems.find(g=>g.id===row.index)?.source==="character" ? "귀속 교체" : "원정대 보석";
  }
  function stageLabel(r: Comparison, stage: number) {
    return formatStage(p, r, stage);
  }
  const best = paths.filter(r => !isProgress(r.kind) && r.efficiency !== null && r.gold! <= limit)
    .sort((a,b) => a.efficiency! - b.efficiency!)[0];
  const top = rows.filter(r => isProgress(r.kind)).sort((a,b) => b.gain - a.gain)[0];

  function changeGoal(next: Goal) {
    setGoal(next);
    setTouched(true);
    setPlanFirst(true);
    if (auto || goal.mode !== next.mode) resetStages();
    // Clearing the plan turns the search off. In the new looks a goal typed after that starts it again.
    if (fresh || goal.mode !== next.mode) setAuto(true);
  }

  function resetStages() {
    setMode("best");
    setTargets({});
    setApplied({});
  }

  function edit(row: Comparison, fromPlan = false) {
    setEditPlan(fromPlan);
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
    setPinned(prev => { const copy = { ...prev }; delete copy[row.id]; return copy; });
    if (optimizing) setExcluded(prev => [...prev, row.id]);
  }

  const pickedOf = (line: Line) => line.members.filter(r => selected.has(r.id));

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

  function reset() {
    setPinned({}); setExcluded([]); setAuto(false); setPrices({});
    setSwap(undefined); setGridPrices({ manual: {}, pheon: "" });
    setGoal({ ...initialGoal, mode: goal.mode });
    setTouched(true);
    update(initialRefining);
    resetStages();
  }

  function reveal(row: Comparison) {
    setFocus(row.id);
    setChart(false);
    requestAnimationFrame(() => document.getElementById(row.id)?.scrollIntoView({ block: "center" }));
  }

  return {
    p, market, model, jointPlan, goal, setGoal, targets, setTargets, prices, setPrices, pinned, setPinned, auto,
    setAuto, excluded, setExcluded, mode, setMode, applied, setApplied, filter, setFilter, kind, setKind, sort,
    setSort, planFirst, setPlanFirst, asc, setAsc, owned, setOwned, reuse, setReuse, replaceBound,
    setReplaceBound, expanded, setExpanded, gridSeen, setGridSeen, gridPick, setGridPick, swap, setSwap,
    gridPrices, setGridPrices, affordable, setAffordable, chart, setChart, editing, setEditing, editPlan,
    setEditPlan, focus, setFocus, budget, limit, invalid, target, optimizing, inverse, groups, paths, manual,
    eligible, planner, recommendationStock, recommended, adjusted, customized, allocation, chosen, selected,
    rows, coreRows, plan, unreachable, unpriced, filtered, changes, changeCount, draft, previewStock, preview,
    previewTotal, list, lines, gemRows, gemLines, chosenLines, stageModes, modeIdx, gridVisible, editingRow, editStock,
    editSettings, editingPaths, bound, free, shared, category, stageLabel, best, top, changeGoal, resetStages,
    edit, clearStage, pin, toggle, pickedOf, aim, applyPath, setPrice, reset, reveal, data, settings, update, compare,
    showPolish, showGrid, tab, checking, collection, initialGoal,
    fresh, next, ranks, look, kinds
  };
}

export type DashboardView = ReturnType<typeof useDashboard>;
