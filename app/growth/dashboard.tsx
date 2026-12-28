import { scoreModel } from "@/lib/growth/projection";
import { coreSteps } from "@/lib/growth/dealer";
import { Fragment, useMemo, useState, type CSSProperties } from "react";
import Image from "next/image";
import {
  ArrowDown, ArrowRight, ArrowUp, ArrowUpDown, ChartScatter, Check, ChevronDown, ChevronLeft, ChevronRight, Gem,
  CirclePlus, Coins, ExternalLink, Layers3, ListChecks, Plus, RotateCcw, SlidersHorizontal, Sparkles,
  Swords, TableProperties, TrendingUp, X
} from "lucide-react";
import { categories, isProgress, isRelic, Kind, Snapshot } from "@/lib/growth/types";
import { allTargets, Comparison } from "@/lib/growth/cost";
import { candidates } from "@/lib/growth/power";
import { powerPlanner, suggest, total } from "@/lib/growth/plan";
import { allocate, finiteStock, stockPlan } from "@/lib/growth/resource-plan";
import { comparisonRows, stageChanges, withStages, type StageMode } from "@/lib/growth/stages";
import { gemCost } from "@/lib/growth/gems";
import { type Refining, initialRefining } from "@/lib/growth/refine";
import { Energy, Inventory, Strategies, money } from "./refine-controls";
import f from "./refine.module.css";
import { digits, label, Mark, Modal, ModelLink, num, power } from "./shared";
import { belowCurrent, type Goal, GoalAmount, GoalModes, RaidPresets } from "./goal";
import { Scatter } from "./scatter";
import { RosterGems } from "./roster-gems";
import { ArkGridGemPanel, NaesilPanel } from "./naesil-panel";
import { GridPanel } from "./grid-gems";
import { gridId } from "@/lib/growth/grid-gems";
import type { Prices } from "@/lib/growth/grid-compare";
import s from "./planner.module.css";

type Sort = "gain" | "gold" | "efficiency";
type Filter = "all" | "gold" | "progress";
const filters = { all: "전체", gold: "골드", progress: "내실" };
const shortKind: Record<Kind, string> = {
  polish: "연마", slot: "각인 슬롯", core: "아크 그리드", avatar: "아바타",
  refine: "재련", phase: "마력 주입", book: "유각", gem: "보석"
};
const pageSize = 10;

function updated(date: string | null) {
  if (!date) return "미수신";
  return new Date(date).toLocaleString("ko-KR", {
    month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
    hour12: false, timeZone: "Asia/Seoul"
  });
}

function formatStage(p: Snapshot["profile"], row: Pick<Comparison, "kind" | "index">, stage: number) {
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

function CostDialog({ row, close, change, paths, apply, limit, compare, showPolish, data, reuse, deepCraft }: {
  data: Snapshot; reuse: boolean; deepCraft?: boolean;
  row: Comparison; close: () => void; change: (n?: number) => void;
  paths: Comparison[]; apply: (r: Comparison) => void; limit: number;
  compare: (slot: number, phase: number) => void;
  showPolish: (slot: number, line: number) => void;
}) {
  const [price, setPrice] = useState(row.gold?.toString() ?? "");
  const gem = row.kind==="gem" ? gemCost(data.profile,data.market,row,reuse,deepCraft) : null;
  const stageSuffix = row.kind === "avatar" || row.kind === "core" ? "" : "단계";
  return (
    <Modal title={label(row)} onClose={close}>
      <div className={s.details}>
        <div>{formatStage(data.profile, row, row.from)} → {formatStage(data.profile, row, row.to)}{stageSuffix} · 전투력 +{power(row.gain)} ({row.percent.toFixed(2)}%)</div>
        <p>{row.detail}</p>
        {gem && <div className={f.gemDetail}>
          <div>목표 보석 바로 구매<b>{money(gem.direct)}</b></div>
          {gem.synthesis!==undefined && <div>하위 보석 합성<b>{money(gem.synthesis)}</b></div>}
          <p>{data.profile.gems.find(g=>g.id===row.index)?.source==="character" ?
            "캐릭터 귀속 보석은 합성하지 않습니다. 기존 스킬에 더 높은 원정대 보석으로 교체할 때의 차이입니다." :
            gem.canUse ? reuse ? "원정대 슬롯의 레벨이 오르면 같은 보석을 쓰는 캐릭터에도 적용됩니다." :
            "장착 보석은 유지합니다. 기존 보석을 합성에 쓰려면 보석 필터에서 선택하세요." :
            "빈 슬롯, 합성 범위 밖이거나 거래 가능 여부가 확인되지 않은 보석은 재료에서 제외합니다."}</p>
          <p>{deepCraft ? "1레벨부터" : "목표보다 두 단계 아래부터"} 비교합니다. 모든 수량을 최저가로 구매할 수 있다고 가정합니다.</p>
          <a href="https://lostark.game.onstove.com/GameGuide/Pages/보석" target="_blank" rel="noreferrer">공식 보석 합성 기준</a>
        </div>}
        {row.kind === "polish" &&
          <button className={s.primary} onClick={() => { close(); showPolish(row.index, row.to); }}>
            <Sparkles size={16} />고대 연마 옵션 · 변환 비용 보기
          </button>}
        {row.kind === "phase" &&
          <button className={s.primary} onClick={() => { close(); compare(row.index, row.to); }}>
            <Sparkles size={16} />{isRelic(row.index) || row.index === 26
              ? "마력핵 직접 주입 · 변성 비용 보기"
              : "마력핵 직접 주입 vs 주문서 비용 비교"}
          </button>}
        {paths.length > 1 && <div className={s.ladder}>
          <div><b>목표</b><b>전투력 상승</b><b>누적 골드</b><b>담기</b></div>
          {paths.map(path => <button key={path.to} aria-label={label(path) + " " + path.to + "단계 계획에 적용"}
            aria-pressed={path.to === row.to} onClick={() => apply(path)}>
            <span>{formatStage(data.profile, path, path.from)} → {formatStage(data.profile, path, path.to)}</span>
            <span className={s.gain}>+{power(path.gain)}</span>
            <span className={(path.gold ?? 0) > limit ? s.over : ""}>
              {path.gold === null ? isProgress(path.kind) ? "내실" : "미입력" : num(path.gold)}
            </span>
            <Plus size={16} />
          </button>)}
        </div>}
        {!isProgress(row.kind) &&
          <form onSubmit={e => { e.preventDefault(); if (price) change(Number(price)); }}>
            <label>직접 입력할 총 골드
              <input inputMode="numeric" value={price ? num(+price) : ""}
                placeholder="골드 직접 입력" onChange={e => setPrice(digits(e.target.value))} />
            </label>
            <div className={s.between}>
              <button type="button" onClick={() => change()}><RotateCcw size={15} />시세로 복원</button>
              <button className={s.primary} disabled={!price}>적용</button>
            </div>
          </form>}
      </div>
    </Modal>
  );
}

export function Dashboard({ data, initialGoal, compare, showPolish, settings, update, showGrid, tab = "main" }: {
  settings: Refining; update: (next:Refining)=>void;
  data: Snapshot; initialGoal: Goal; compare: (slot: number, phase: number) => void;
  showPolish: (slot: number, line: number) => void;
  showGrid: () => void;
  tab?: "main" | "gems" | "grid";
}) {
  const { profile: p, market } = data;
  const model = scoreModel(p);
  const jointPlan = !!model || p.role === "dealer";
  const [goal, setGoal] = useState(initialGoal);
  const [targets, setTargets] = useState<Record<string, number>>({});
  const [prices, setPrices] = useState<Record<string, number | undefined>>({});
  const [pinned, setPinned] = useState<Record<string, number>>({});
  const [auto, setAuto] = useState(true);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [mode, setMode] = useState<StageMode>("best");
  const [applied, setApplied] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [kind, setKind] = useState<Kind | "">("");
  const [sort, setSort] = useState<Sort>("gain");
  const [planFirst, setPlanFirst] = useState(true);
  const [asc, setAsc] = useState(false);
  const [page, setPage] = useState(0);
  const [owned, setOwned] = useState(false);
  const [reuse, setReuse] = useState(false);
  const [replaceBound, setReplaceBound] = useState(false);
  const [expanded, setExpanded] = useState("");
  const [gridNext, setGridNext] = useState(false);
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
    !(r.kind==="core" && r.index===swap?.index)), [paths, excluded, swap]);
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
  const unreachable = !customized && planner && target !== null && target > planner.maximum;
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
  const gemRows = rows.filter(r => r.kind === "gem")
    .map(r => preview.find(item => item.id === r.id) ?? r)
    .sort((a, b) => b.gain - a.gain);
  const stageModes: { id: StageMode; text: string; title: string }[] = [
    { id: "best", text: budget ? "예산" : "추천", title: budget ? "예산 기준 추천 단계" : "추천 단계" },
    { id: "step", text: "+1단계", title: "현재보다 한 단계 위" },
    { id: "max", text: "최대", title: "최대 단계" }
  ];
  const modeIdx = Math.max(0, stageModes.findIndex(m => m.id === mode));
  const pageCount = Math.ceil(list.length / pageSize);
  const current = Math.max(0, Math.min(page, pageCount - 1));
  const gridVisible=!!p.grid?.cores.length && filter!=="progress" && (!kind || kind==="core") && !chart;
  const editingRow = (editPlan ? chosen : list).find(r => r.id === editing) ?? coreRows.find(r=>r.id===editing);
  const editStock = editPlan ? allocation : previewStock;
  const editSettings = editStock?.before[editing] ?? settings;
  const editingPaths = editingRow?.kind==="refine" && editSettings!==settings
    ? allTargets(p,market,editingRow,owned,prices,editSettings,reuse) : paths.filter(r=>r.id===editing);
  const bound = p.gems.filter(g=>g.source==="character");
  const free = p.rosterSlots?.filter(l=>l===0).length ?? 0;
  const shared = p.gems.length-bound.length;
  function category(row: Comparison) {
    if (row.kind!=="gem") return shortKind[row.kind];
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
    setPage(0);
    setPlanFirst(true);
    if (auto || goal.mode !== next.mode) resetStages();
    if (goal.mode !== next.mode) setAuto(true);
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
    if (row.kind==="core" && row.index===swap?.index) setSwap(undefined);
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

  function reveal(row: Comparison) {
    setFocus(row.id);
    setPage(Math.floor(list.indexOf(row) / pageSize));
    setChart(false);
    requestAnimationFrame(() => document.getElementById(row.id)?.scrollIntoView({ block: "center" }));
  }

  function heading(key: Sort, text: string) {
    const active = sort === key && !(planFirst && optimizing && chosen.length > 0);
    const Icon = !active ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
    return <th aria-sort={!active ? "none" : asc ? "ascending" : "descending"}>
      <button className={active ? s.activeText : ""} onClick={() => {
        setPlanFirst(false); setSort(key); setAsc(active ? !asc : key !== "gain"); setPage(0);
      }}>{text}<Icon size={13} /></button>
    </th>;
  }

  function goPage(n: number) {
    setPage(n);
    document.getElementById("comparison")?.scrollIntoView({ block: "start" });
  }

  return (
    <>
      <section className={s.profile} aria-label="캐릭터 현황">
        <div className={s.identity}>
          {p.portrait && <div className={s.portrait}
            data-portrait={p.job === "도화가" || p.job === "기상술사" || p.job === "환수사" ? "yozz" : p.job === "차원술사" ? "dim" : undefined}>
            <Image unoptimized width={86} height={86} alt="" src={p.portrait} />
          </div>}
          <div>
            <div className={s.server}>{p.server} · {p.job}</div>
            <h1><a target="_blank" rel="noreferrer" href={"https://lostark.game.onstove.com/Profile/Character/" + encodeURIComponent(p.name)}>
              {p.name}<ExternalLink size={14} /></a></h1>
            <div>{p.style} · {p.role === "support" ? "서포터" : "딜러"}</div>
          </div>
        </div>
        <div className={s.metric}><span>아이템 레벨</span><strong>{power(p.level)}</strong>
          {plan.level !== p.level && <small>변경 후 {power(plan.level)}</small>}</div>
        <div className={s.metric}><span><Swords size={14} />현재 전투력</span><strong>{power(p.power)}</strong>
          <small>공식 전투정보실</small></div>
        <ArrowRight className={s.forward} size={20} />
        <div className={s.metric}><span><TrendingUp size={15} />변경 후 예상 전투력</span>
          <strong>{power(plan.power)}</strong><small>+{power(plan.gain)} ({plan.percent.toFixed(2)}%)</small></div>
      </section>

      <div className={s.scoreSource} role="status">
        {model ? <>장비 기준 추정 <b>{power(model.before.power)}</b> · lostark-score</> :
          <>기존 추정식 · {p.role==="dealer" ? "장착 비율" : "로아스플릿"}</>}
      </div>
      <RaidPresets current={p.power} goal={goal} change={next => { changeGoal(next); setAuto(true); }} />
      <div className={s.layout}>
        {gridSeen && (
          <section id="grid-view" className={s.compare} hidden={tab !== "grid"}>
            <div className={s.compareHead}>
              <h2><Layers3 size={19} />아크 그리드 <span>{p.grid?.cores.length ?? 0}</span></h2>
              {!!p.grid?.cores.length && <div className={s.tabbar} role="group" aria-label="아크 그리드 비교">
                {["젬 변경", "코어 활성화"].map((text, i) => <button key={text} type="button"
                  aria-pressed={gridNext === !!i} onClick={() => setGridNext(!!i)}>{text}</button>)}
              </div>}
            </div>
            <div className={s.gemWorkspace}>
              {!p.grid?.cores.length ? <>
                <div className={s.empty}>장착한 아크 그리드 코어 정보가 없습니다.</div>
                <ArkGridGemPanel profile={p} />
              </> : [false, true].map(next => <GridPanel key={String(next)} next={next} active={tab === "grid" && gridNext === next}
                data={data} prices={gridPrices} budget={limit} plan={swap}
                change={v => { setGridPrices(v); setSwap(undefined); }}
                choose={r => {
                  if (r) setPinned(prev => { const copy = { ...prev }; delete copy["core-" + r.index]; return copy; });
                  setSwap(r);
                }}>
                {next && coreRows.length > 0 && <details className={s.manualCores}>
                  <summary>코어 등급·포인트 직접 비교</summary>
                  <p>젬 효과는 그대로 두고 코어만 바꾼 가정입니다. 같은 코어의 젬 교체안과 중복 적용하지 않습니다.</p>
                  {coreRows.map(r => <button key={r.id} onClick={() => edit(r)}>
                    <b>{r.name}</b><span>{stageLabel(r, r.from)} → {stageLabel(r, r.to)}</span>
                    <strong className={s.gain}>+{power(r.gain)}</strong><ExternalLink size={13} />
                  </button>)}
                </details>}
              </GridPanel>)}
            </div>
          </section>
        )}
        {tab === "grid" ? null : tab === "gems" ? (
          <section id="gems-view" className={s.compare}>
            <div className={s.compareHead}>
              <h2><Gem size={19} />보석 <span>{p.gems.length}</span></h2>
              <span className={s.gemMeta}>
                {p.gemsIncomplete ? "보석 정보 불일치 (추천 제외)" : `원정대 ${shared}개 · 귀속 ${bound.length}개`}
              </span>
            </div>
            <div className={s.gemWorkspace}>
              <div className={s.gemOpts}>
                {!p.gemsIncomplete && !!bound.length && (
                  <label>
                    <input type="checkbox" checked={replaceBound} disabled={free < bound.length}
                      onChange={e => { setReplaceBound(e.target.checked); setPage(0); }} />귀속 보석 교체
                  </label>
                )}
                {!!shared && !p.gemsIncomplete && (
                  <label>
                    <input type="checkbox" checked={reuse} onChange={e => setReuse(e.target.checked)} />낀 보석으로 합성
                  </label>
                )}
                <label>
                  <input type="checkbox" checked={!!settings.deepCraft}
                    onChange={e => update({ ...settings, deepCraft: e.target.checked })} />1렙부터 합성
                </label>
              </div>
              {!!bound.length && !p.gemsIncomplete && (
                <p className={f.helper}>
                  귀속 {bound.map(g => g.level).sort((a, b) => b - a).join(" / ")}레벨 · {free < bound.length
                    ? "공유 슬롯에 미배치 보석이 있어 교체 추천 제외"
                    : replaceBound ? "현재 레벨 대비 교체 차이만 반영" : "기존 보석 유지"}
                </p>
              )}
              {gemRows.length === 0 ? (
                <div className={s.empty}>올릴 수 있는 보석이 없습니다.</div>
              ) : (
                <div className={s.tableWrap}>
                  <table className={s.table}>
                    <thead><tr>
                      <th>보석</th><th>단계</th>
                      <th>전투력 상승</th><th>추가 골드</th><th>1당 골드</th>
                      <th>담기</th>
                    </tr></thead>
                    <tbody>{gemRows.map(r => {
                      const picked = selected.has(r.id);
                      return (
                        <tr key={r.id} id={r.id} data-picked={picked} data-focus={focus === r.id}>
                          <td><button className={s.item} onClick={() => edit(r)} title={r.detail}>
                            <Mark row={r} /><span><b className={s.popTitle}>{r.name}<ExternalLink size={11} className={s.popIcon} aria-hidden="true" /></b><small data-kind={r.kind}>{category(r)}</small></span>
                          </button></td>
                          <td><div className={s.target} data-pending={!!changes[r.id]}>{r.from}<ChevronRight size={13} />
                            <select aria-label={label(r) + " 목표"} value={r.to} onChange={e => {
                              setTargets({ ...targets, [r.id]: Number(e.target.value) });
                            }}>{Array.from({ length: r.max - r.min + 1 }, (_, i) =>
                              <option key={i} value={i + r.min}>{i + r.min}</option>)}</select>
                          </div>
                            {r.max > r.min && <button className={s.expand} onClick={() => edit(r)}>
                              단계 비교<ExternalLink size={11} className={s.popIcon} aria-hidden="true" />
                            </button>}
                          </td>
                          <td><b className={s.gain}>+{power(r.gain)}</b><small>{power(r.power)}</small></td>
                          <td><button className={s.price} onClick={() => edit(r)} title={r.detail}>
                            {r.gold !== null ? num(r.gold) : "가격 입력"}
                            <small>{r.manual ? "직접 입력" : r.gold == null ? "시세 확인 필요" : r.source ?? "최저가"}</small>
                          </button></td>
                          <td data-unit="1당 골드">{r.efficiency !== null ? num(r.efficiency) : "-"}</td>
                          <td><button className={s.pick} aria-pressed={picked} aria-label={label(r) + (picked ? " 빼기" : " 담기")}
                            title={picked ? "계획에서 빼기" : "계획에 담기"} onClick={() => toggle(r)}>
                            {picked ? <Check size={16} /> : <Plus size={16} />}
                          </button></td>
                        </tr>
                      );
                    })}</tbody>
                  </table>
                </div>
              )}
              {!p.gemsIncomplete && (
                <div className={s.rosterCard}>
                  <RosterGems profile={p} market={market} reuse={reuse} deepCraft={settings.deepCraft} />
                </div>
              )}
            </div>
          </section>
        ) : (
        <section id="comparison" className={s.compare}>
          <div className={s.compareHead}>
            <h2>업그레이드 목록 <span>{list.length+(gridVisible?1:0)}</span></h2>
            <div className={s.tabbar} role="group" aria-label="항목 분류">
              {(Object.keys(filters) as Filter[]).map(f => (
                <button key={f} aria-pressed={filter === f} onClick={() => {
                  setFilter(f); setKind(""); setPage(0); setFocus(""); setPlanFirst(f === "all");
                  setSort(f === "gold" ? "efficiency" : "gain"); setAsc(f === "gold");
                }}>{filters[f]}</button>
              ))}
            </div>
            <div className={s.segment}>
              <button aria-pressed={!chart} onClick={() => setChart(false)}><TableProperties size={15} />표</button>
              <button aria-pressed={chart} onClick={() => setChart(true)}><ChartScatter size={15} />그래프</button>
            </div>
          </div>
          <div className={s.tools}>
            <div className={s.stageControls}>
              <div className={s.stepSwitch} role="group" aria-label="목표 단계 기준"
                style={{ "--step-idx": modeIdx } as CSSProperties}>
                <span className={s.stepThumb} aria-hidden="true" />
                {stageModes.map(item => (
                  <button key={item.id} type="button" title={item.title} aria-pressed={mode === item.id}
                    onClick={() => { setMode(item.id); setTargets({}); setPage(0); setFocus(""); }}>
                    {item.text}
                  </button>
                ))}
              </div>
              <button className={s.primary} disabled={!changeCount} aria-describedby="stage-status"
                title={changeCount ? "미리보기 단계를 계획에 반영합니다" : "표에서 목표 단계를 바꾼 뒤 눌러 주세요"}
                onClick={() => setApplied(stageChanges(recommended, preview))}>
                <Check size={15} />단계 반영
              </button>
            </div>
            <div className={s.selectBox}><SlidersHorizontal size={14} />
              <select aria-label="분류 선택" value={kind} onChange={e => {
                setKind(e.target.value as Kind | ""); setPage(0);
              }}>
                <option value="">전체 분류</option>
                {(Object.keys(categories) as Kind[]).filter(k => filter === "all" || isProgress(k) === (filter === "progress"))
                  .map(k => <option key={k} value={k}>{shortKind[k]}</option>)}
              </select>
            </div>
            {filter !== "progress" &&
              <label title="재료와 마력핵 가격을 빼고 누름 골드만 계산합니다"><input type="checkbox" checked={owned} onChange={e => {
                setOwned(e.target.checked); setPage(0);
              }} />재련 재료·마력핵 보유</label>}
            {!!budget && <label><input type="checkbox" checked={affordable} onChange={e => {
              setAffordable(e.target.checked); setPage(0);
            }} />예산 이내</label>}
            {optimizing && chosen.length > 0 &&
              <label><input type="checkbox" checked={planFirst} onChange={e => {
                setPlanFirst(e.target.checked); setPage(0);
              }} />담은 항목 위</label>}
          </div>
          {filter === "progress" && <NaesilPanel profile={p} />}
          {!p.grid?.cores.length && kind==="core" && <ArkGridGemPanel profile={p} />}
          <div className={s.stageStatus} id="stage-status" role="status" data-pending={!!changeCount}>
            {changeCount ? <>
              <strong>{changeCount}개 단계 변경 대기 중</strong>
              <span>변경 후 <b>{power(previewTotal.power)}</b></span>
              <span>추가 골드 <b>{previewTotal.missing ? "가격 확인 필요" : num(previewTotal.gold) + " G"}</b></span>
              {!previewTotal.missing && previewTotal.gold > limit &&
                <strong className={s.over}>예산 {num(previewTotal.gold - limit)} G 초과</strong>}
              {target !== null && previewTotal.power < target &&
                <strong className={s.over}>목표까지 {power(target - previewTotal.power)} 부족</strong>}
            </> : !chosen.length ? "항목의 + 버튼으로 담거나, 강화 계획에 예산·목표를 넣어 보세요."
              : !(gridVisible && chosen.some(r=>r.kind==="core")) && !list.some(r => selected.has(r.id)) ? "현재 필터에 맞는 담은 항목이 없습니다."
              : customized ? <><Check size={14}/>수동 조정됨 · 변경 후 {power(plan.power)}</>
              : "표의 단계가 강화 계획과 같습니다."}
          </div>

          {!list.length && !gridVisible ? <div className={s.empty}>조건에 맞는 항목이 없습니다.</div>
            : chart ? <Scatter rows={list} reveal={reveal} />
            : <>
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead><tr>
                    <th>항목</th><th>단계</th>
                    {heading("gain", "전투력 상승")}{heading("gold", "추가 골드")}{heading("efficiency", "1당 골드")}
                    <th>담기</th>
                  </tr></thead>
                  <tbody>
                  {gridVisible && current===0 && <tr data-picked={!!swap}>
                    <td><button type="button" className={s.item} onClick={showGrid}>
                      <span className={s.mark} data-kind="core"><Layers3 size={18}/></span>
                      <span><b>아크 그리드</b><small data-kind="core">젬 변경 · 코어 활성화</small></span>
                    </button></td>
                    <td>{swap ? swap.name : "메뉴에서 비교"}</td>
                    <td>{swap ? <><b className={s.gain}>+{power(swap.gain)}</b><small>성공 평균</small></> : "—"}</td>
                    <td>{swap?.gold!=null ? <>{num(swap.gold)}<small>평균 골드</small></> : "—"}</td>
                    <td data-unit={swap?.efficiency ? "1당 골드" : ""}>{swap?.efficiency ? num(swap.efficiency) : "—"}</td>
                    <td><button type="button" className={s.pick} aria-label="아크 그리드 메뉴 열기" title="아크 그리드 메뉴 열기"
                      onClick={showGrid}><ChevronRight size={16}/></button></td>
                  </tr>}
                  {list.slice(current * pageSize, (current + 1) * pageSize).map(r => {
                    const picked = selected.has(r.id);
                    return (
                      <Fragment key={r.id}><tr id={r.id} data-picked={picked} data-focus={focus === r.id}>
                        <td><button className={s.item} onClick={() => r.kind==="refine" ?
                          setExpanded(expanded===r.id?"":r.id) : edit(r)} title={r.detail}
                          aria-expanded={r.kind==="refine" ? expanded===r.id : undefined}>
                          <Mark row={r} /><span><b className={s.popTitle}>{r.name}{r.kind!=="refine" && <ExternalLink size={11} className={s.popIcon} aria-hidden="true" />}</b><small data-kind={r.kind}>{category(r)}</small>
                            {r.kind==="refine" && <span className={s.combinations}>조합 보기<ChevronDown size={13}/></span>}
                          </span>
                        </button></td>
                        <td><div className={r.kind === "core" || (r.kind === "avatar" && p.avatarSlots?.length === 4) ? s.target + " " + s.targetCore : s.target} data-pending={!!changes[r.id]}>
                          <span>{stageLabel(r, r.from)}<ChevronRight size={13} /></span>
                          <select aria-label={label(r) + " 목표"} value={r.to}
                            className={r.kind === "core" || (r.kind === "avatar" && p.avatarSlots?.length === 4) ? s.coreSelect : undefined}
                            onChange={e => {
                            const to = Number(e.target.value);
                            setTargets({ ...targets, [r.id]: to });
                          }}>{Array.from({ length: r.max - r.min + 1 }, (_, i) =>
                            <option key={i} value={i+r.min}>{stageLabel(r, i+r.min)}</option>)}</select>
                        </div>
                          {changes[r.id] && <small className={s.oldTarget}>계획 {stageLabel(r, selected.get(r.id)!)}</small>}
                          {r.max > r.min && <button className={s.expand} title="단계별 비용과 상승량 비교"
                            aria-label={label(r) + " 단계 비교"} onClick={() => edit(r)}>
                            단계 비교<ExternalLink size={11} className={s.popIcon} aria-hidden="true" />
                          </button>}
                        </td>
                        <td><b className={s.gain}>+{power(r.gain)}</b><small>{power(r.power)}</small></td>
                        <td><button className={s.price} onClick={() => edit(r)} title={r.detail}>
                          {r.gold !== null ? num(r.gold) : r.kind === "slot" ? "비법서" : isProgress(r.kind) ? "내실" : "가격 입력"}
                          <small>{r.value!==r.gold ? "총 "+money(r.value) : r.manual ? "직접 입력" : r.kind === "slot" ? "실링" : r.kind === "polish" ? "동일 장비 필요"
                            : r.kind === "core" ? "젬 비용 입력" : r.kind === "avatar" ? (r.gold !== null ? r.source ?? "거래소 최저가" : "아바타 시세 입력")
                            : r.gold == null ? "시세 확인 필요" : r.source ?? (r.kind === "phase" || r.kind === "refine" ? "평균" : "최저가")}</small>
                        </button></td>
                        <td data-unit={isProgress(r.kind) ? "" : "1당 골드"}>{isProgress(r.kind) ? <span className={s.play}>내실</span>
                          : r.efficiency !== null ? num(r.efficiency) : "-"}</td>
                        <td><button className={s.pick} aria-pressed={picked} aria-label={label(r) + (picked ? " 빼기" : " 담기")}
                          title={picked ? "계획에서 빼기" : "계획에 담기"} onClick={() => toggle(r)}>
                          {picked ? <Check size={16} /> : <Plus size={16} />}
                        </button></td>
                      </tr>
                      {expanded===r.id && r.kind==="refine" && <tr className={s.combinationRow}><td colSpan={6}>
                        <Energy index={r.index} settings={settings} update={update}/>
                        {r.manual && <p className={f.helper}>직접 입력한 총액으로 계산 중입니다.</p>}
                        {allocation && <p className={f.helper}>{picked ? "앞 부위에서 쓴 재료를 뺀 기준입니다." : "담기 전 단독 기준입니다."}</p>}
                        <Strategies row={r} market={market} owned={owned} settings={previewStock?.before[r.id]??settings} expanded/>
                      </td></tr>}</Fragment>
                    );
                  })}</tbody>
                </table>
              </div>
              {pageCount > 1 && <div className={s.pages}>
                <button aria-label="이전 페이지" disabled={current === 0} onClick={() => goPage(current - 1)}><ChevronLeft size={16} /></button>
                {Array.from({ length: pageCount }, (_, n) =>
                  <button key={n} aria-current={current === n ? "page" : undefined} onClick={() => goPage(n)}>{n + 1}</button>)}
                <button aria-label="다음 페이지" disabled={current === pageCount-1} onClick={() => goPage(current + 1)}><ChevronRight size={16} /></button>
              </div>}
            </>}
        </section>
        )}

        <aside className={s.side}>
          <section className={s.plan}>
            <div className={s.between}>
              <h2><ListChecks size={19} />강화 계획 <span>{chosen.length}</span></h2>
              <button type="button" className={s.resetPlanBtn} title="계획과 입력 숫자 모두 초기화"
                disabled={!chosen.length && !auto && !goal.budget && !goal.target && !goal.gain &&
                  !Object.keys(prices).length && !Object.keys(settings.stock).length &&
                  !Object.keys(settings.prices).length && !Object.keys(settings.energy).length}
                onClick={() => {
                  setPinned({}); setExcluded([]); setAuto(false); setPrices({});
                  setSwap(undefined);setGridPrices({manual:{},pheon:""});
                  setGoal({ ...initialGoal, mode: goal.mode });
                  update(initialRefining);
                  resetStages();
                }}>
                <RotateCcw size={13} />초기화
              </button>
            </div>
            <GoalModes goal={goal} change={changeGoal} />
            <GoalAmount goal={goal} change={changeGoal} current={p.power} />
            {goal.mode === "budget" && <div className={s.presets}>{[10,50,100,200].map(n =>
              <button key={n} onClick={() => changeGoal({...goal, budget: String(n * 10000)})}>{n}만</button>)}
            </div>}
            <button className={s.primary} disabled={!customized && (invalid || !goal[goal.mode] || (!auto && (!!plan.missing || plan.gold > limit)))}
              aria-pressed={optimizing && !customized} title={customized ? "추천대로 되돌리기" : optimizing ? "자동 추천 끄기" : "자동 추천 켜기"}
              onClick={() => {
                resetStages(); setPage(0);
                if (!customized) { setAuto(!auto); setExcluded([]); setPlanFirst(true); }
              }}>
              {customized ? <RotateCcw size={15} /> : optimizing ? <Check size={15} /> : <Sparkles size={15} />}
              {customized ? (optimizing ? "추천대로 되돌리기" : "원래대로 되돌리기")
                : goal.mode === "budget" ? (optimizing ? "자동 추천 중" : "예산 맞춰 추천")
                : (optimizing ? "자동 추천 중" : "최저가 조합 찾기")}
            </button>
            {!customized && !invalid && !goal[goal.mode] &&
              <p className={s.planHint}>{goal.mode === "budget" ? "예산을 넣으면 추천 조합을 담아 줍니다." : "목표를 넣으면 최저가 조합을 찾아 줍니다."}</p>}
            {optimizing && excluded.length > 0 &&
              <button className={s.resetExclusions} onClick={() => setExcluded([])}>
                <RotateCcw size={14} />제외한 {excluded.length}개 다시 포함
              </button>}
            {!customized && optimizing && budget && !plan.missing && chosen.length === manual.length && plan.gold < limit &&
              <p className={s.note} role="status">남은 예산으로 더 올릴 항목이 없습니다.</p>}
            <Inventory market={market} settings={settings} update={update}/>
            <div className={s.summary} aria-live="polite">
              {jointPlan && optimizing && !customized && <p>후보가 많으면 주요 항목만 추려 계산해 최저가와 다소 다를 수 있습니다.</p>}
              {allocation && <p>보유 재료는 위 항목부터 순서대로 한 번만 차감합니다.</p>}
              {(!market.updated || market.status==="partial") && <p className={s.over}>시세가 없는 항목은 가격을 직접 입력해 주세요.</p>}
              {invalid && <p className={s.over} id="target-warning">현재 전투력 {power(p.power)} 이상을 입력해 주세요.</p>}
              {target !== null && <div>목표 전투력<b>{power(target)}</b></div>}
              {unreachable ? <>
                <div>최대 도달치<b>{power(planner.maximum)}</b></div>
                <div className={s.over}>부족한 점수<b>{power(target - planner.maximum)}</b></div>
                <p className={s.over}>현재 조건으로는 목표 전투력에 닿지 않습니다.</p>
                {!!manual.length && <div>고정 항목 비용<b>{num(plan.gold)} G</b></div>}
              </> : !invalid && <>
                <div>변경 후 전투력<b>{power(plan.power)}</b></div>
                <div>상승량<b className={s.gain}>+{power(plan.gain)}</b></div>
                {plan.value!==plan.gold && <div>재료 포함 총액<b>{money(plan.value)}</b></div>}
                <div>{inverse && !customized && !jointPlan ? "최소 추가 골드" : "추가 골드"}
                  <b>{plan.missing ? "가격 확인 필요" : num(plan.gold) + " G"}</b></div>
                {target !== null && !plan.missing && <p className={plan.power >= target ? s.gain : s.over}>
                  {target <= p.power ? "이미 목표 전투력 이상입니다."
                    : plan.power < target ? "목표까지 " + power(target - plan.power) + " 부족"
                    : plan.power === target ? "목표 도달 예상" : "목표보다 " + power(plan.power - target) + " 높습니다."}
                </p>}
              </>}
              {unpriced && <p>시세가 없는 단계는 추천에서 뺐습니다.</p>}
              {chosen.some(row => row.kind === "refine" || row.kind === "phase") &&
                <p>재련·주입은 평균 비용입니다.</p>}
              {!!budget && !plan.missing && <div className={plan.gold > limit ? s.over : ""}>
                {plan.gold > limit ? "예산 초과" : "남은 예산"}<b>{num(Math.abs(limit - plan.gold))} G</b></div>}
              {!!plan.missing && <p className={s.over}>직접 담은 항목 {plan.missing}건의 가격을 입력해 주세요.</p>}
              {chosen.some(row => isProgress(row.kind)) && <p>동일 장비·비법서·실링·내실 비용은 별도.</p>}
              {inverse && manual.length > 0 && !unreachable && !plan.missing && <p>직접 담은 항목을 포함한 금액입니다.</p>}
            </div>
            {!!chosen.length && <ul className={s.chosen}>
              {chosen.map(row => <li key={row.id}>
                <Mark row={row} />
                {row.gridSwap ? <div><b>{row.name}</b><small>젬 교체 · 평균 +{power(row.gain)} · 페온 {num(row.gridSwap.pheons)}개</small></div> :
                <button onClick={() => edit(row, true)}><b className={s.popTitle}>{row.name}<ExternalLink size={11} className={s.popIcon} aria-hidden="true" /></b>
                  <small>{pinned[row.id] !== undefined ? "직접 담음 · " : ""}{category(row)} {stageLabel(row, row.from)} → {stageLabel(row, row.to)}</small>
                </button>}
                <strong>{row.gold !== null ? num(row.gold) + " G" : row.kind === "slot" ? "비법서" : isProgress(row.kind) ? "내실" : "미입력"}</strong>
                <button className={s.icon} aria-label={label(row) + " 삭제"} onClick={() => toggle(row)}><X size={15} /></button>
              </li>)}
            </ul>}
          </section>
          <section className={s.highlights}>
            <h3><TrendingUp size={17} />먼저 볼 항목</h3>
            {best && <Highlight title="가성비 1위" row={best} p={p} click={r => selected.get(r.id) === r.to ? toggle(r) : pin(r)}
              picked={chosen.some(r => r.id === best.id && r.to === best.to)} />}
            {top && <Highlight title="상승량 1위 · 내실" row={top} p={p} click={r => selected.get(r.id) === r.to ? toggle(r) : pin(r)} picked={selected.get(top.id) === top.to} />}
          </section>
          <div className={s.foot}>
            <div><Coins size={14} />시세 갱신 (KST)</div>
            재료 {updated(market.updated)} · 보석 {updated(market.gemsUpdated??null)}<br />유각 {updated(market.booksUpdated)}
          </div>
        </aside>
      </div>
      <footer className={s.foot}>{!model && p.role==="support" && <><ModelLink /> · </>} 캐릭터 및 아이템 이미지 © Smilegate RPG · 시세 LOST ARK Open API</footer>
      {editingRow && <CostDialog row={editingRow} close={() => setEditing("")} limit={limit} compare={compare} showPolish={showPolish}
        data={data} reuse={reuse} deepCraft={settings.deepCraft} paths={editingPaths} apply={r => { pin(r); setEditing(""); }}
        change={n => {
        setPrices({ ...prices, [editingRow.id + ":" + editingRow.to]: n }); setEditing("");
      }} />}
    </>
  );
}

function Highlight({ title, row, p, click, picked }: {
  title: string; row: Comparison; p: Snapshot["profile"]; click: (row: Comparison) => void; picked: boolean;
}) {
  const suffix = row.kind === "avatar" || row.kind === "core" ? "" : "단계";
  return (
    <button className={s.highlight} aria-pressed={picked} onClick={() => click(row)}
      aria-label={title + " " + label(row) + (picked ? " 빼기" : " 담기")}>
      <span><small>{title}</small><b>{label(row)}</b><small>{formatStage(p, row, row.from)} → {formatStage(p, row, row.to)}{suffix}</small></span>
      <strong>+{power(row.gain)}</strong>
      {picked ? <Check size={16} /> : <CirclePlus size={16} />}
    </button>
  );
}
