import { dealerVersion } from "@/lib/growth/dealer";
import { Fragment, useMemo, useState } from "react";
import Image from "next/image";
import {
  ArrowDown, ArrowRight, ArrowUp, ArrowUpDown, ChartScatter, Check, ChevronDown, ChevronLeft, ChevronRight, Gem,
  CirclePlus, Coins, ExternalLink, ListChecks, Plus, RotateCcw, SlidersHorizontal, Sparkles,
  Swords, TableProperties, TrendingUp, X, ChartNoAxesCombined
} from "lucide-react";
import { categories, isProgress, Kind, Snapshot } from "@/lib/growth/types";
import { allTargets, Comparison } from "@/lib/growth/cost";
import { candidates } from "@/lib/growth/power";
import { powerPlanner, suggest, total } from "@/lib/growth/plan";
import { allocate, finiteStock, stockPlan } from "@/lib/growth/resource-plan";
import { comparisonRows, stageChanges, withStages, type StageMode } from "@/lib/growth/stages";
import { gemCost } from "@/lib/growth/gems";
import { type Refining } from "@/lib/growth/refine";
import { Energy, Inventory, Strategies, money } from "./refine-controls";
import f from "./refine.module.css";
import { digits, label, Mark, Modal, ModelLink, num, power } from "./shared";
import { belowCurrent, type Goal, GoalAmount, GoalModes, RaidPresets } from "./goal";
import { Scatter } from "./scatter";
import { RosterGems } from "./roster-gems";
import s from "./planner.module.css";

type Sort = "gain" | "gold" | "efficiency";
type Filter = "all" | "gold" | "progress";
const filters = { all: "전체", gold: "골드 성장", progress: "플레이 성장" };
const pageSize = 10;

function updated(date: string | null) {
  if (!date) return "미수신";
  return new Date(date).toLocaleString("ko-KR", {
    month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
    hour12: false, timeZone: "Asia/Seoul"
  });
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
  return (
    <Modal title={label(row)} onClose={close}>
      <div className={s.details}>
        <div>{row.from} → {row.to}단계 · 예상 전투력 +{power(row.gain)} ({row.percent.toFixed(2)}%)</div>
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
            <Sparkles size={16} />고대 연마 옵션과 변환 비용
          </button>}
        {row.kind === "phase" &&
          <button className={s.primary} onClick={() => { close(); compare(row.index, row.to); }}>
            <Sparkles size={16} />보유 마력핵과 주문서 비용 비교
          </button>}
        {paths.length > 1 && <div className={s.ladder}>
          <div><b>목표</b><b>예상 상승</b><b>누적 골드</b><b>계획</b></div>
          {paths.map(path => <button key={path.to} aria-label={label(path) + " " + path.to + "단계 계획에 적용"}
            aria-pressed={path.to === row.to} onClick={() => apply(path)}>
            <span>{path.from} → {path.to}</span>
            <span className={s.gain}>+{power(path.gain)}</span>
            <span className={(path.gold ?? 0) > limit ? s.over : ""}>
              {path.gold === null ? path.kind === "slot" ? "비법서" : "미입력" : num(path.gold)}
            </span>
            <Plus size={16} />
          </button>)}
        </div>}
        {row.kind !== "slot" &&
          <form onSubmit={e => { e.preventDefault(); if (price) change(Number(price)); }}>
            <label>목표까지 필요한 총 골드
              <input inputMode="numeric" value={price ? num(+price) : ""}
                placeholder="골드 직접 입력" onChange={e => setPrice(digits(e.target.value))} />
            </label>
            <div className={s.between}>
              <button type="button" onClick={() => change()}><RotateCcw size={15} />기본값 복원</button>
              <button className={s.primary} disabled={!price}>적용</button>
            </div>
          </form>}
      </div>
    </Modal>
  );
}

export function Dashboard({ data, initialGoal, compare, showPolish, settings, update }: {
  settings: Refining; update: (next:Refining)=>void;
  data: Snapshot; initialGoal: Goal; compare: (slot: number, phase: number) => void;
  showPolish: (slot: number, line: number) => void;
}) {
  const { profile: p, market } = data;
  const dealerMode = p.role === "dealer";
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
  const manual = useMemo(() => paths.filter(r => pinned[r.id] === r.to), [paths, pinned]);
  const eligible = useMemo(() => paths.filter(r => !excluded.includes(r.id)), [paths, excluded]);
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
  const plan = total(p, chosen);
  const unreachable = !customized && planner && target !== null && target > planner.maximum;
  const unpriced = !customized && inverse && eligible.some(r => !isProgress(r.kind) && r.gold == null && pinned[r.id] === undefined);
  const filtered = rows.filter(r =>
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
  const pageCount = Math.ceil(list.length / pageSize);
  const current = Math.max(0, Math.min(page, pageCount - 1));
  const editingRow = (editPlan ? chosen : list).find(r => r.id === editing);
  const editStock = editPlan ? allocation : previewStock;
  const editSettings = editStock?.before[editing] ?? settings;
  const editingPaths = editingRow?.kind==="refine" && editSettings!==settings
    ? allTargets(p,market,editingRow,owned,prices,editSettings,reuse) : paths.filter(r=>r.id===editing);
  const bound = p.gems.filter(g=>g.source==="character");
  const free = p.rosterSlots?.filter(l=>l===0).length ?? 0;
  const shared = p.gems.length-bound.length;
  function category(row: Comparison) {
    if (row.kind!=="gem") return categories[row.kind];
    return p.gems.find(g=>g.id===row.index)?.source==="character" ? "캐릭터 귀속 교체" : "원정대 보석";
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
    clearStage(row.id);
    setTargets(prev => ({ ...prev, [row.id]: row.to }));
    setPinned(prev => ({ ...prev, [row.id]: row.to }));
    setExcluded(prev => prev.filter(id => id !== row.id));
  }

  function toggle(row: Comparison) {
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
          {p.portrait && <div className={s.portrait}>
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
          {plan.level !== p.level && <small>예상 {power(plan.level)}</small>}</div>
        <div className={s.metric}><span><Swords size={15} />현재 전투력</span><strong>{power(p.power)}</strong>
          <small>{dealerMode ? "자체 계산식 v"+dealerVersion.split("-")[0] : "로아스플릿 · 서포터"}</small></div>
        <ArrowRight className={s.forward} size={22} />
        <div className={s.metric}><span><TrendingUp size={16} />예상 전투력</span>
          <strong>{power(plan.power)}</strong><small>+{power(plan.gain)} ({plan.percent.toFixed(2)}%)</small></div>
      </section>

      <RaidPresets current={p.power} goal={goal} change={next => { changeGoal(next); setAuto(true); }} />
      <div className={s.layout}>
        <section id="comparison" className={s.compare}>
          <div className={s.between}>
            <h2>성장 경로 비교 <span>{list.length}</span></h2>
            <div className={s.segment}>
              <button aria-pressed={!chart} onClick={() => setChart(false)}><TableProperties size={16} />표</button>
              <button aria-pressed={chart} onClick={() => setChart(true)}><ChartScatter size={16} />그래프</button>
            </div>
          </div>
          <div className={s.tabbar}>
            {(Object.keys(filters) as Filter[]).map(f => (
              <button key={f} aria-pressed={filter === f} onClick={() => {
                setFilter(f); setKind(""); setPage(0); setFocus(""); setPlanFirst(f === "all");
                setSort(f === "gold" ? "efficiency" : "gain"); setAsc(f === "gold");
              }}>{filters[f]}</button>
            ))}
          </div>
          {filter!=="progress" && <div className={f.extra}>
            <button aria-pressed={kind==="gem"} onClick={()=>{
              setKind(kind==="gem"?"":"gem");setPage(0);setFocus("");setPlanFirst(false);setAffordable(false);
            }}><Gem size={16}/>보석 {p.gems.length}개</button>
            <span>{p.gemsIncomplete ? "장착 정보 불일치 · 보석 추천 제외" : "원정대 "+shared+"개 · 캐릭터 귀속 "+bound.length+"개"}</span>
            {!p.gemsIncomplete && !!bound.length && (kind==="gem" || replaceBound) && <label>
              <input type="checkbox" checked={replaceBound} disabled={free<bound.length}
                onChange={e=>{ setReplaceBound(e.target.checked); setPage(0); }}/>귀속 보석 교체 포함</label>}
            {!!shared && !p.gemsIncomplete && (kind==="gem" || reuse) && <label><input type="checkbox" checked={reuse}
              onChange={e=>setReuse(e.target.checked)}/>장착 보석 합성 허용</label>}
            {(kind==="gem" || settings.deepCraft) && <label><input type="checkbox" checked={!!settings.deepCraft}
              onChange={e=>update({...settings,deepCraft:e.target.checked})}/>1레벨부터 합성 비교</label>}
            {kind==="gem" && !p.gemsIncomplete && <>
              {!!bound.length && <p className={f.helper}>귀속 {bound.map(g=>g.level).sort((a,b)=>b-a).join(" / ")}레벨 · {free<bound.length ?
                "공유 슬롯에 미배치 보석이 있어 교체 추천 제외" : replaceBound ? "현재 레벨 대비 교체 차이만 반영" : "기존 보석 유지"}</p>}
              <RosterGems profile={p} market={market} reuse={reuse} deepCraft={settings.deepCraft}/>
            </>}
          </div>}
          <div className={s.tools}>
            <div className={s.stageControls}>
              <select className={s.mode} aria-label="목표 단계 기준" value={mode} onChange={e => {
                setMode(e.target.value as StageMode); setTargets({}); setPage(0); setFocus("");
              }}>
                <option value="best">{budget ? "예산별 목표" : "추천 목표"}</option>
                <option value="step">한 단계씩</option>
                <option value="max">최대 단계</option>
              </select>
              <button className={s.primary} disabled={!changeCount} aria-describedby="stage-status"
                onClick={() => setApplied(stageChanges(recommended, preview))}>
                <Check size={16} />계획에 적용
              </button>
            </div>
            <div className={s.selectBox}><SlidersHorizontal size={15} />
              <select aria-label="성장 종류" value={kind} onChange={e => {
                setKind(e.target.value as Kind | ""); setPage(0);
              }}>
                <option value="">모든 종류</option>
                {(Object.keys(categories) as Kind[]).filter(k => filter === "all" || isProgress(k) === (filter === "progress"))
                  .map(k => <option key={k} value={k}>{categories[k]}</option>)}
              </select>
            </div>
            {filter !== "progress" &&
              <label><input type="checkbox" checked={owned} onChange={e => {
                setOwned(e.target.checked); setPage(0);
              }} />필수 재련 재료·마력핵 전량 보유</label>}
            {!!budget && <label><input type="checkbox" checked={affordable} onChange={e => {
              setAffordable(e.target.checked); setPage(0);
            }} />예산 이내</label>}
            {optimizing && chosen.length > 0 &&
              <label><input type="checkbox" checked={planFirst} onChange={e => {
                setPlanFirst(e.target.checked); setPage(0);
              }} />계획 우선</label>}
          </div>
          <div className={s.stageStatus} id="stage-status" role="status" data-pending={!!changeCount}>
            {changeCount ? <>
              <strong>미리보기 · 선택 항목 {changeCount}개 변경</strong>
              <span>예상 전투력 <b>{power(previewTotal.power)}</b></span>
              <span>추가 지출 <b>{previewTotal.missing ? "가격 확인 필요" : num(previewTotal.gold) + " G"}</b></span>
              {!previewTotal.missing && previewTotal.gold > limit &&
                <strong className={s.over}>예산 {num(previewTotal.gold - limit)} G 초과</strong>}
              {target !== null && previewTotal.power < target &&
                <strong className={s.over}>목표까지 {power(target - previewTotal.power)} 부족</strong>}
            </> : !chosen.length ? "계획에 선택한 항목이 없습니다."
              : !list.some(r => selected.has(r.id)) ? "현재 조건에 해당하는 계획 항목이 없습니다."
              : customized ? <><Check size={15}/>계획에 적용됨 · 예상 전투력 {power(plan.power)}</>
              : "선택한 항목의 단계가 계획과 같습니다."}
          </div>

          {!list.length ? <div className={s.empty}>조건에 맞는 성장 경로가 없습니다.</div>
            : chart ? <Scatter rows={list} reveal={reveal} />
            : <>
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <thead><tr>
                    <th>성장 항목</th><th>현재 → 목표</th>
                    {heading("gain", "예상 상승")}{heading("gold", "추가 지출")}{heading("efficiency", "1당 총비용")}
                    <th>계획</th>
                  </tr></thead>
                  <tbody>{list.slice(current * pageSize, (current + 1) * pageSize).map(r => {
                    const picked = selected.has(r.id);
                    return (
                      <Fragment key={r.id}><tr id={r.id} data-picked={picked} data-focus={focus === r.id}>
                        <td><button className={s.item} onClick={() => r.kind==="refine" ?
                          setExpanded(expanded===r.id?"":r.id) : edit(r)} title={r.detail}
                          aria-expanded={r.kind==="refine" ? expanded===r.id : undefined}>
                          <Mark row={r} /><span><b>{r.name}</b><small data-kind={r.kind}>{category(r)}</small>
                            {r.kind==="refine" && <span className={s.combinations}>재료 조합<ChevronDown size={13}/></span>}
                          </span>
                        </button></td>
                        <td><div className={s.target} data-pending={!!changes[r.id]}>{r.from}<ChevronRight size={13} />
                          <select aria-label={label(r) + " 목표"} value={r.to} onChange={e => {
                            const to = Number(e.target.value);
                            setTargets({ ...targets, [r.id]: to });
                          }}>{Array.from({ length: r.max - r.min + 1 }, (_, i) =>
                            <option key={i} value={i+r.min}>{i+r.min}</option>)}</select>
                        </div>
                          {changes[r.id] && <small className={s.oldTarget}>계획 {selected.get(r.id)}단계</small>}
                          {r.max > r.min && <button className={s.expand} title="단계별 비용과 상승량 비교"
                            aria-label={label(r) + " 단계별 비교"} onClick={() => edit(r)}>
                            <ChartNoAxesCombined size={13} />단계별
                          </button>}
                        </td>
                        <td><b className={s.gain}>+{power(r.gain)}</b><small>{power(r.power)}</small></td>
                        <td><button className={s.price} onClick={() => edit(r)} title={r.detail}>
                          {r.gold !== null ? num(r.gold) : r.kind === "slot" ? "비법서" : "가격 입력"}
                          <small>{r.value!==r.gold ? "총 "+money(r.value) : r.manual ? "직접 입력" : r.kind === "slot" ? "실링" : r.kind === "polish" ? "동일 장비 필요"
                            : r.gold == null ? "시세 확인 필요" : r.source ?? (r.kind === "phase" || r.kind === "refine" ? "기댓값" : "최저가 기준")}</small>
                        </button></td>
                        <td data-unit={isProgress(r.kind) ? "" : "1당 총비용"}>{isProgress(r.kind) ? <span className={s.play}>플레이</span>
                          : r.efficiency !== null ? num(r.efficiency) : "-"}</td>
                        <td><button className={s.pick} aria-pressed={picked} aria-label={label(r) + (picked ? " 빼기" : " 추가")}
                          title={picked ? "계획에서 빼기" : "계획에 추가"} onClick={() => toggle(r)}>
                          {picked ? <Check size={17} /> : <Plus size={17} />}
                        </button></td>
                      </tr>
                      {expanded===r.id && r.kind==="refine" && <tr className={s.combinationRow}><td colSpan={6}>
                        <Energy index={r.index} settings={settings} update={update}/>
                        {r.manual && <p className={f.helper}>계획은 직접 입력한 총액 기준입니다.</p>}
                        {allocation && <p className={f.helper}>{picked ? "계획에서 앞 부위에 사용한 재료를 뺀 기준입니다." : "선택 전 단독 비교입니다."}</p>}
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

        <aside className={s.side}>
          <section className={s.plan}>
            <div className={s.between}>
              <h2><ListChecks size={21} />성장 계획 <span>{chosen.length}</span></h2>
              <button className={s.icon} aria-label="계획 비우기" title="계획 비우기" disabled={!chosen.length && !auto}
                onClick={() => { setPinned({}); setExcluded([]); setAuto(false); resetStages(); }}><RotateCcw size={16} /></button>
            </div>
            <GoalModes goal={goal} change={changeGoal} />
            <GoalAmount goal={goal} change={changeGoal} current={p.power} />
            <Inventory market={market} settings={settings} update={update}/>
            {goal.mode === "budget" && <div className={s.presets}>{[10,50,100,200].map(n =>
              <button key={n} onClick={() => changeGoal({...goal, budget: String(n * 10000)})}>{n}만</button>)}
            </div>}
            <button className={s.primary} disabled={!customized && (invalid || !goal[goal.mode] || (!auto && (!!plan.missing || plan.gold > limit)))}
              aria-pressed={optimizing && !customized} title={customized ? "변경 전 단계로 복원" : optimizing ? "자동 추천 해제" : "자동 추천 켜기"}
              onClick={() => {
                resetStages(); setPage(0);
                if (!customized) { setAuto(!auto); setExcluded([]); setPlanFirst(true); }
              }}>
              {customized ? <RotateCcw size={16} /> : optimizing ? <Check size={16} /> : <Sparkles size={16} />}
              {customized ? (optimizing ? "추천 단계로 복원" : "기존 단계로 복원")
                : goal.mode === "budget" ? (optimizing ? "예산 추천 켜짐" : "예산 내 조합 추천")
                : (optimizing ? "비용 자동 추천" : "저비용 조합 찾기")}
            </button>
            {optimizing && excluded.length > 0 &&
              <button className={s.resetExclusions} onClick={() => setExcluded([])}>
                <RotateCcw size={14} />추천에서 제외한 {excluded.length}개 복원
              </button>}
            {!customized && optimizing && budget && !plan.missing && chosen.length === manual.length && plan.gold < limit &&
              <p className={s.note} role="status">남은 예산으로 추가할 수 있는 골드 성장이 없습니다.</p>}
            <div className={s.summary} aria-live="polite">
              {dealerMode && optimizing && !customized && <p>조합이 많으면 비용과 상승량으로 후보를 추려 추천합니다. 실제 최적 조합과 다를 수 있습니다.</p>}
              {allocation && <p>보유분은 계획 순서대로 한 번만 차감합니다. 여러 부위 추천은 평균 소모량 기준 추정입니다.</p>}
              {(!market.updated || market.status==="partial") && <p className={s.over}>공식 시세 미수신 항목은 가격을 직접 입력해 주세요.</p>}
              {invalid && <p className={s.over} id="target-warning">현재 전투력 {power(p.power)} 이상의 목표를 입력해 주세요.</p>}
              {target !== null && <div>목표 전투력<b>{power(target)}</b></div>}
              {unreachable ? <>
                <div>검색한 최대치<b>{power(planner.maximum)}</b></div>
                <div className={s.over}>목표까지 부족<b>{power(target - planner.maximum)}</b></div>
                <p className={s.over}>현재 조건에서 목표에 도달하는 조합을 찾지 못했습니다.</p>
                {!!manual.length && <div>고정 항목 비용<b>{num(plan.gold)} G</b></div>}
              </> : !invalid && <>
                <div>예상 전투력<b>{power(plan.power)}</b></div>
                <div>전투력 상승<b className={s.gain}>+{power(plan.gain)}</b></div>
                {plan.value!==plan.gold && <div>보유분 포함 총비용<b>{money(plan.value)}</b></div>}
                <div>{inverse && !customized && !dealerMode ? "예상 최소 지출" : "예상 추가 지출"}
                  <b>{plan.missing ? "가격 확인 필요" : num(plan.gold) + " G"}</b></div>
                {target !== null && !plan.missing && <p className={plan.power >= target ? s.gain : s.over}>
                  {target <= p.power ? "이미 목표 전투력 이상입니다."
                    : plan.power < target ? "목표까지 " + power(target - plan.power) + " 부족"
                    : plan.power === target ? "목표 도달 예상" : "목표보다 " + power(plan.power - target) + " 높을 것으로 예상됩니다."}
                </p>}
              </>}
              {unpriced && <p>시세가 없는 단계는 추천에서 제외했습니다.</p>}
              {chosen.some(row => row.kind === "refine" || row.kind === "phase") &&
                <p>재련·주입은 평균 비용입니다. 실제 비용은 달라질 수 있습니다.</p>}
              {!!budget && !plan.missing && <div className={plan.gold > limit ? s.over : ""}>
                {plan.gold > limit ? "예산 초과" : "남은 골드"}<b>{num(Math.abs(limit - plan.gold))} G</b></div>}
              {!!plan.missing && <p className={s.over}>고정 항목 {plan.missing}건의 가격을 입력해야 비용을 계산할 수 있습니다.</p>}
              {chosen.some(row => isProgress(row.kind)) && <p>동일 장비·비법서·실링은 별도로 필요합니다.</p>}
              {inverse && manual.length > 0 && !unreachable && !plan.missing && <p>직접 고정한 항목을 포함한 비용입니다.</p>}
            </div>
            {!!chosen.length && <ul className={s.chosen}>
              {chosen.map(row => <li key={row.id}>
                <Mark row={row} />
                <button onClick={() => edit(row, true)}><b>{row.name}</b>
                  <small>{pinned[row.id] !== undefined ? "고정 · " : ""}{category(row)} {row.from} → {row.to}</small>
                </button>
                <strong>{row.gold !== null ? num(row.gold) + " G" : row.kind === "slot" ? "비법서" : "미입력"}</strong>
                <button className={s.icon} aria-label={label(row) + " 삭제"} onClick={() => toggle(row)}><X size={15} /></button>
              </li>)}
            </ul>}
          </section>
          <section className={s.highlights}>
            <h3><TrendingUp size={18} />주목할 성장</h3>
            {best && <Highlight title="골드 효율 1위" row={best} click={r => selected.get(r.id) === r.to ? toggle(r) : pin(r)}
              picked={chosen.some(r => r.id === best.id && r.to === best.to)} />}
            {top && <Highlight title="플레이 상승량 1위" row={top} click={r => selected.get(r.id) === r.to ? toggle(r) : pin(r)} picked={selected.get(top.id) === top.to} />}
          </section>
          <div className={s.foot}>
            <div><Coins size={14} />시세 기준 · 한국 시간</div>
            재료 {updated(market.updated)}<br />보석 {updated(market.gemsUpdated??null)}<br />유물 각인서 {updated(market.booksUpdated)}
          </div>
        </aside>
      </div>
      <footer className={s.foot}><ModelLink /> 기반 추정치 · 캐릭터 및 아이템 이미지 © Smilegate RPG · 시세 LOST ARK Open API</footer>
      {editingRow && <CostDialog row={editingRow} close={() => setEditing("")} limit={limit} compare={compare} showPolish={showPolish}
        data={data} reuse={reuse} deepCraft={settings.deepCraft} paths={editingPaths} apply={r => { pin(r); setEditing(""); }}
        change={n => {
        setPrices({ ...prices, [editingRow.id + ":" + editingRow.to]: n }); setEditing("");
      }} />}
    </>
  );
}

function Highlight({ title, row, click, picked }: {
  title: string; row: Comparison; click: (row: Comparison) => void; picked: boolean;
}) {
  return (
    <button className={s.highlight} aria-pressed={picked} onClick={() => click(row)}
      aria-label={title + " " + label(row) + (picked ? " 빼기" : " 추가")}>
      <span><small>{title}</small><b>{label(row)}</b><small>{row.from} → {row.to}단계</small></span>
      <strong>+{power(row.gain)}</strong>
      {picked ? <Check size={17} /> : <CirclePlus size={17} />}
    </button>
  );
}
