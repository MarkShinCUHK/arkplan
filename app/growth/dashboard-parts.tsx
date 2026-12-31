import { Fragment, type CSSProperties } from "react";
import {
   ArrowDown, ArrowUp, ArrowUpDown, ChartScatter, Check, ChevronDown, ChevronRight, Gem, ExternalLink, Layers3,
   ListChecks, Plus, RotateCcw, SlidersHorizontal, Sparkles, TableProperties, X
} from "lucide-react";
import { categories, isProgress, type Kind } from "@/lib/growth/types";
import { total } from "@/lib/growth/plan";
import { stageChanges } from "@/lib/growth/stages";
import { type Line } from "@/lib/growth/gem-groups";
import { Energy, Inventory, Strategies, money } from "./refine-controls";
import f from "./refine.module.css";
import { label, Mark, num, power } from "./shared";
import { GoalAmount, GoalModes } from "./goal";
import { GemLine } from "./gem-line";
import { Scatter } from "./scatter";
import { RosterGems } from "./roster-gems";
import { ArkGridGemPanel, NaesilPanel } from "./naesil-panel";
import { GridTab } from "./grid-tab";
import { type DashboardView, type Filter, type Sort } from "./use-dashboard";
import s from "./planner.module.css";

const filters = { all: "전체", gold: "골드", progress: "내실" };

/** One table row for a group of gems, wired to the plan. */
function gemLineOf(d: DashboardView, line: Line) {
  const { p, focus, selected, changes, category, edit, pin, toggle, pickedOf, aim } = d;
  const { row, members } = line, picked = pickedOf(line);
  return <GemLine key={row.id} line={line} picked={picked.length} source={category(row)}
    gain={members.length > 1 ? total(p, members).gain : row.gain}
    pending={members.some(r => !!changes[r.id])} focused={members.some(r => r.id === focus)}
    edit={() => edit(row)} aim={to => aim(line, to)}
    add={() => pin(members.find(r => !selected.has(r.id))!)} remove={() => toggle(picked[picked.length - 1])} />;
}

export function GridView({ d }: { d: DashboardView }) {
  const { p, setPinned, swap, setSwap, gridPrices, setGridPrices, limit, coreRows, stageLabel, edit, data,
    tab } = d;
  return (
    <section id="grid-view" className={s.compare} hidden={tab !== "grid"}>
      <div className={s.compareHead}>
        <h2><Layers3 size={19} />아크 그리드 <span>{p.grid?.cores.length ?? 0}</span></h2>
      </div>
      <div className={s.gemWorkspace}>
        {!p.grid?.cores.length ? <>
          <div className={s.empty}>장착한 아크 그리드 코어 정보가 없습니다.</div>
          <ArkGridGemPanel profile={p} />
        </> : <GridTab data={data} active={tab === "grid"} prices={gridPrices} budget={limit} plan={swap}
          change={v => { setGridPrices(v); if (swap?.gold) setSwap(undefined); }}
          choose={r => {
            if (r) setPinned(prev => Object.fromEntries(Object.entries(prev).filter(([id]) =>
              r.gridSwap?.layout ? !id.startsWith("core-") : id !== "core-" + r.index)));
            setSwap(r);
          }}>
          {coreRows.length > 0 && <details className={s.manualCores}>
            <summary>코어 등급·포인트 직접 비교</summary>
            <p>젬 효과는 그대로 두고 코어만 바꾼 가정입니다. 같은 코어의 젬 교체안과 중복 적용하지 않습니다.</p>
            {coreRows.map(r => <button key={r.id} onClick={() => edit(r)}>
              <b>{r.name}</b><span>{stageLabel(r, r.from)} → {stageLabel(r, r.to)}</span>
              <strong className={s.gain}>+{power(r.gain)}</strong><ExternalLink size={13} />
            </button>)}
          </details>}
        </GridTab>}
      </div>
    </section>
  );
}

export function GemsView({ d }: { d: DashboardView }) {
  const { p, market, reuse, setReuse, replaceBound, setReplaceBound, gemLines, bound, free, shared, settings,
    update } = d;
  return (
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
                onChange={e => setReplaceBound(e.target.checked)} />귀속 보석 교체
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
        {gemLines.length === 0 ? (
          <div className={s.empty}>올릴 수 있는 보석이 없습니다.</div>
        ) : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr>
                <th>보석</th><th>단계</th>
                <th>전투력 상승</th><th>추가 골드</th><th>1당 골드</th>
                <th>담기</th>
              </tr></thead>
              <tbody>{gemLines.map(line => gemLineOf(d, line))}</tbody>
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
  );
}

/** The upgrade list as the current design draws it. */
export function Comparisons({ d, separateViews }: { d: DashboardView; separateViews?: boolean }) {
  const { p, market, setTargets, mode, setMode, setApplied, filter, setFilter, kind, setKind, sort, setSort,
    planFirst, setPlanFirst, asc, setAsc, owned, setOwned, expanded, setExpanded, swap, affordable,
    setAffordable, chart, setChart, focus, setFocus, budget, limit, target, optimizing, recommended,
    customized, allocation, chosen, selected, plan, changes, changeCount, previewStock, preview, previewTotal,
    list, lines, stageModes, modeIdx, gridVisible, category, stageLabel, edit, toggle, reveal, settings,
    update, showGrid, checking, collection } = d;
  function heading(key: Sort, text: string) {
    const active = sort === key && !(planFirst && optimizing && chosen.length > 0);
    const Icon = !active ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
    return <th aria-sort={!active ? "none" : asc ? "ascending" : "descending"}>
      <button className={active ? s.activeText : ""} onClick={() => {
        setPlanFirst(false); setSort(key); setAsc(active ? !asc : key !== "gain");
      }}>{text}<Icon size={13} /></button>
    </th>;
  }

  return (
    <section id="comparison" className={s.compare}>
      <div className={s.compareHead}>
        <h2>업그레이드 목록 <span>{lines.length+(gridVisible?1:0)}</span></h2>
        <div className={s.tabbar} role="group" aria-label="항목 분류">
          {(Object.keys(filters) as Filter[]).map(f => (
            <button key={f} aria-pressed={filter === f} onClick={() => {
              setFilter(f); setKind(""); setFocus(""); setPlanFirst(f === "all");
              setSort(f === "gold" ? "efficiency" : "gain"); setAsc(f === "gold");
            }}>{filters[f]}</button>
          ))}
        </div>
        {!separateViews && <div className={s.segment}>
          <button aria-label="표" aria-pressed={!chart} onClick={() => setChart(false)}><TableProperties size={15} /><span>표</span></button>
          <button aria-label="그래프" aria-pressed={chart} onClick={() => setChart(true)}><ChartScatter size={15} /><span>그래프</span></button>
        </div>}
      </div>
      <div className={s.tools}>
        <div className={s.stageControls}>
          <div className={s.stepSwitch} role="group" aria-label="목표 단계 기준"
            style={{ "--step-idx": modeIdx } as CSSProperties}>
            <span className={s.stepThumb} aria-hidden="true" />
            {stageModes.map(item => (
              <button key={item.id} type="button" title={item.title} aria-pressed={mode === item.id}
                onClick={() => { setMode(item.id); setTargets({}); setFocus(""); }}>
                {separateViews ? item.plain : item.text}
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
          <select aria-label="분류 선택" value={kind} onChange={e => setKind(e.target.value as Kind | "")}>
            <option value="">전체 분류</option>
            {(Object.keys(categories) as Kind[]).filter(k => filter === "all" || isProgress(k) === (filter === "progress"))
              .map(k => <option key={k} value={k}>{d.kinds[k]}</option>)}
          </select>
        </div>
        {filter !== "progress" &&
          <label title="재료와 마력핵 가격을 빼고 누름 골드만 계산합니다"><input type="checkbox" checked={owned}
            onChange={e => setOwned(e.target.checked)} />재련 재료·마력핵 보유</label>}
        {!!budget && <label><input type="checkbox" checked={affordable}
          onChange={e => setAffordable(e.target.checked)} />예산 이내</label>}
        {optimizing && chosen.length > 0 &&
          <label><input type="checkbox" checked={planFirst}
            onChange={e => setPlanFirst(e.target.checked)} />담은 항목 위</label>}
      </div>
      {filter === "progress" && <NaesilPanel profile={p} collection={collection} checking={checking} />}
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
        : chart ? <Scatter rows={lines.map(l => l.row)} reveal={reveal} clear={separateViews} />
        : <>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr>
                <th>항목</th><th>단계</th>
                {heading("gain", "전투력 상승")}{heading("gold", "추가 골드")}{heading("efficiency", separateViews ? "1점당 골드" : "1당 골드")}
                <th>담기</th>
              </tr></thead>
              <tbody>
              {gridVisible && <tr data-picked={!!swap}>
                <td><button type="button" className={s.item} onClick={showGrid}>
                  <span className={s.mark} data-kind="core"><Layers3 size={18}/></span>
                  <span><b>아크 그리드</b><small data-kind="core">젬 변경 · 코어 활성화</small></span>
                </button></td>
                <td>{swap ? swap.name : "메뉴에서 비교"}</td>
                <td data-blank={!swap}>{swap ? <><b className={s.gain}>+{power(swap.gain)}</b><small>성공 평균</small></> : "—"}</td>
                <td data-blank={!swap}>{swap?.gold!=null ? <>{num(swap.gold)}<small>평균 골드</small></> : "—"}</td>
                <td data-blank={!swap}>{swap?.efficiency ? num(swap.efficiency) : "—"}</td>
                <td><button type="button" className={s.pick} aria-label="아크 그리드 메뉴 열기" title="아크 그리드 메뉴 열기"
                  onClick={showGrid}><ChevronRight size={16}/></button></td>
              </tr>}
              {lines.map(line => {
                if (line.row.kind === "gem") return gemLineOf(d, line);
                const r = line.row, picked = selected.has(r.id);
                return (
                  <Fragment key={r.id}><tr id={r.id} data-picked={picked} data-focus={focus === r.id}>
                    <td><button className={s.item} onClick={() => r.kind==="refine" ?
                      setExpanded(expanded===r.id?"":r.id) : edit(r)} title={r.detail}
                      aria-expanded={r.kind==="refine" ? expanded===r.id : undefined}>
                      <Mark row={r} /><span><b className={s.popTitle}>{r.name}{r.kind!=="refine" && <ExternalLink size={11} className={s.popIcon} aria-hidden="true" />}</b><small data-kind={r.kind}>{category(r)}
                        {r.kind==="refine" && <span className={s.combinations}>조합 보기<ChevronDown size={13}/></span>}</small>
                      </span>
                    </button></td>
                    <td><div className={r.kind === "core" || (r.kind === "avatar" && p.avatarSlots?.length === 4) ? s.target + " " + s.targetCore : s.target} data-pending={!!changes[r.id]}>
                      <span>{stageLabel(r, r.from)}<ChevronRight size={13} /></span>
                      <select aria-label={label(r) + " 목표"} value={r.to}
                        className={r.kind === "core" || (r.kind === "avatar" && p.avatarSlots?.length === 4) ? s.coreSelect : undefined}
                        onChange={e => {
                        const to = Number(e.target.value);
                        setTargets(prev => ({ ...prev, [r.id]: to }));
                      }}>{Array.from({ length: r.max - r.min + 1 }, (_, i) =>
                        <option key={i} value={i+r.min}>{stageLabel(r, i+r.min)}</option>)}</select>
                    </div>
                      {r.max > r.min && <button className={s.expand} title="단계별 비용과 상승량 비교"
                        aria-label={label(r) + " 단계 비교"} onClick={() => edit(r)}>
                        단계 비교<ExternalLink size={11} className={s.popIcon} aria-hidden="true" />
                      </button>}
                      {changes[r.id] && <small className={s.oldTarget}>계획 {stageLabel(r, selected.get(r.id)!)}</small>}
                    </td>
                    <td><b className={s.gain}>+{power(r.gain)}</b><small>{power(r.power)}</small></td>
                    <td><button className={s.price} onClick={() => edit(r)} title={r.detail}>
                      {r.gold !== null ? num(r.gold) : r.kind === "slot" ? "비법서" : isProgress(r.kind) ? "내실" : "가격 입력"}
                      <small>{r.value!==r.gold ? "총 "+money(r.value) : r.manual ? "직접 입력" : r.kind === "slot" ? "실링" : r.kind === "polish" ? "동일 장비 필요"
                        : r.kind === "core" ? "젬 비용 입력" : r.kind === "avatar" ? (r.gold !== null ? r.source ?? "거래소 최저가" : "아바타 시세 입력")
                        : r.gold == null ? "시세 확인 필요" : r.source ?? (r.kind === "phase" || r.kind === "refine" ? "평균" : "최저가")}</small>
                    </button></td>
                    <td>{isProgress(r.kind) ? <span className={s.play}>내실</span>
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
        </>}
    </section>
  );
}

export function PlanPanel({ d }: { d: DashboardView }) {
  const { p, market, jointPlan, goal, prices, pinned, auto, setAuto, excluded, setExcluded, setPlanFirst,
    budget, limit, invalid, target, optimizing, inverse, manual, customized, allocation, chosen, plan,
    unreachable, unpriced, chosenLines, category, stageLabel, changeGoal, resetStages, edit, toggle, reset,
    settings, update, fresh } = d;
  return (
    <section className={s.plan} data-idle={!chosen.length && !goal[goal.mode]}>
      <div className={s.between}>
        <h2><ListChecks size={19} />강화 계획 <span>{chosenLines.length}</span></h2>
        <button type="button" className={s.resetPlanBtn} title="계획과 입력 숫자 모두 초기화"
          disabled={!chosen.length && !auto && !goal.budget && !goal.target && !goal.gain &&
            !Object.keys(prices).length && !Object.keys(settings.stock).length &&
            !Object.keys(settings.prices).length && !Object.keys(settings.energy).length}
          onClick={reset}>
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
          resetStages();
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
      <Inventory market={market} settings={settings} update={update} optional={fresh}/>
      <div className={s.summary} aria-live="polite">
        {jointPlan && optimizing && !customized && <p>후보가 많으면 주요 항목만 추려 계산해 최저가와 다소 다를 수 있습니다.</p>}
        {allocation && <p>보유 재료는 위 항목부터 순서대로 한 번만 차감합니다.</p>}
        {(!market.updated || market.status==="partial") && <p className={s.over}>시세가 없는 항목은 가격을 직접 입력해 주세요.</p>}
        {invalid && <p className={s.over} id="target-warning">현재 전투력 {power(p.power)} 이상을 입력해 주세요.</p>}
        {target !== null && <div>목표 전투력<b>{power(target)}</b></div>}
        {unreachable ? <>
          <div>최대 도달치<b>{power(unreachable.maximum)}</b></div>
          <div className={s.over}>부족한 점수<b>{power(unreachable.short)}</b></div>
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
        {chosenLines.map(({ row, members }) => <li key={row.id}>
          <Mark row={row} />
          {row.gridSwap ? <div><b>{row.name}</b><small>{row.gridSwap.layout ? row.detail : "젬 교체"} · {row.gold ? "평균 " : ""}+{power(row.gain)}{row.gridSwap.pheons ? " · 페온 "+num(row.gridSwap.pheons)+"개" : ""}</small></div> :
          <button onClick={() => edit(row, true)}><b className={s.popTitle}>{row.name}<ExternalLink size={11} className={s.popIcon} aria-hidden="true" /></b>
            <small>{members.some(r => pinned[r.id] !== undefined) ? "직접 담음 · " : ""}{category(row)} {stageLabel(row, row.from)} → {stageLabel(row, row.to)}{members.length > 1 && " · " + members.length + "개"}</small>
          </button>}
          <strong>{row.gold !== null ? num(row.gold * members.length) + " G" : row.kind === "slot" ? "비법서" : isProgress(row.kind) ? "내실" : "미입력"}</strong>
          <button className={s.icon} aria-label={label(row) + " 삭제"} onClick={() => members.forEach(toggle)}><X size={15} /></button>
        </li>)}
      </ul>}
    </section>
  );
}
