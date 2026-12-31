import { Fragment, type CSSProperties } from "react";
import {
   ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronDown, ChevronRight, Gem, ExternalLink, Layers3, Plus, SlidersHorizontal
} from "lucide-react";
import { categories, isProgress, type Kind } from "@/lib/growth/types";
import { total } from "@/lib/growth/plan";
import { stageChanges } from "@/lib/growth/stages";
import { type Line } from "@/lib/growth/gem-groups";
import { Energy, Strategies, money } from "./refine-controls";
import f from "./refine.module.css";
import { label, Mark, num, power } from "./shared";
import { GemLine } from "./gem-line";
import { Scatter } from "./scatter";
import { RosterGems } from "./roster-gems";
import { ArkGridGemPanel, NaesilPanel } from "./naesil-panel";
import { GridTab } from "./grid-tab";
import { type DashboardView, type Filter, plainKind, type Sort } from "./use-dashboard";
import s from "./planner.module.css";

const filters = { all: "전체", gold: "골드", progress: "내실" };

/** One table row for a group of gems, wired to the plan. */
function gemLineOf(d: DashboardView, line: Line) {
  const { p, focus, selected, changes, category, edit, pin, toggle, pickedOf, plannedPast, aim } = d;
  const { row, members } = line, picked = pickedOf(line);
  return <GemLine key={row.id} line={line} picked={picked.length} source={category(row)} past={plannedPast(line)}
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

/** Every upgrade as a table or a graph. */
export function Comparisons({ d }: { d: DashboardView }) {
  const { p, market, setTargets, mode, setMode, setApplied, filter, setFilter, kind, setKind, sort, setSort,
    planFirst, setPlanFirst, asc, setAsc, owned, setOwned, expanded, setExpanded, swap, affordable,
    setAffordable, chart, focus, setFocus, budget, limit, target, optimizing, recommended,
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
      </div>
      <div className={s.tools}>
        <div className={s.stageControls}>
          <div className={s.stepSwitch} role="group" aria-label="목표 단계 기준"
            style={{ "--step-idx": modeIdx } as CSSProperties}>
            <span className={s.stepThumb} aria-hidden="true" />
            {stageModes.map(item => (
              <button key={item.id} type="button" title={item.title} aria-pressed={mode === item.id}
                onClick={() => { setMode(item.id); setTargets({}); setFocus(""); }}>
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
          <select aria-label="분류 선택" value={kind} onChange={e => setKind(e.target.value as Kind | "")}>
            <option value="">전체 분류</option>
            {(Object.keys(categories) as Kind[]).filter(k => filter === "all" || isProgress(k) === (filter === "progress"))
              .map(k => <option key={k} value={k}>{plainKind[k]}</option>)}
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
          : "계획에 담은 단계는 항목마다 적혀 있습니다."}
      </div>

      {!list.length && !gridVisible ? <div className={s.empty}>조건에 맞는 항목이 없습니다.</div>
        : chart ? <Scatter rows={lines.map(l => l.row)} reveal={reveal} />
        : <>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr>
                <th>항목</th><th>단계</th>
                {heading("gain", "전투력 상승")}{heading("gold", "추가 골드")}{heading("efficiency", "점당 골드")}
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
                      {picked && selected.get(r.id) !== r.to && <small className={s.oldTarget}>계획 {stageLabel(r, selected.get(r.id)!)}까지</small>}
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
