import { scoreModel } from "@/lib/growth/projection";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, CircleHelp, Gem, Layers3, Plus, RotateCcw } from "lucide-react";
import { asPlan, compareGrid, gridOptions, priceOf, priced, type GridOption, type Prices, type Priced } from "@/lib/growth/grid-compare";
import { family, gridId, readCore, requirement, type GridSelection } from "@/lib/growth/grid-gems";
import { cuts, gemKinds, trialCount, useful } from "@/lib/growth/grid-roll";
import type { Comparison } from "@/lib/growth/cost";
import type { GridCore, Profile, Snapshot } from "@/lib/growth/types";
import { digits, num, power } from "./shared";
import { ArkGridGemPanel } from "./naesil-panel";
import s from "./planner.module.css";
import g from "./grid.module.css";

const signed=(n:number)=> (n>=0?"+":"")+power(n);
const count=(n:number)=>n.toLocaleString("ko-KR",{maximumFractionDigits:1});
const keyOf=(s:Pick<GridSelection,"core"|"slot">)=>s.core+":"+s.slot;
const title=(c:GridCore)=>c.name.split(" 코어")[0];
const sortValue=(r:Priced,byPower:boolean)=>r.hits<20 || (r.scored && !(r.gain!>0)) ?
  Infinity : (byPower?r.efficiency:r.gold)??Infinity;

function useComparisons(p:Profile, next:boolean, enabled:boolean, minLevel:number, line:string, minPower:number) {
  const options=useMemo(()=>gridOptions(p,{next,minLevel,line,minPower}),[p,next,minLevel,line,minPower]);
  const cache=useRef<GridSelection[] | null>(null);
  const [state,setState]=useState<{options:GridSelection[]; done:number; results:GridOption[]}>();
  useEffect(()=>{
    if (!enabled || cache.current===options) return;

    const iterator=compareGrid(p,options);
    let timer:number;
    const run=()=>{
      const deadline=performance.now()+10;
      let item=iterator.next();
      while (!item.done && performance.now()<deadline) item=iterator.next();
      if (item.done) {
        cache.current=options;
        setState({options,done:options.length,results:item.value});
      } else {
        const {done,results}=item.value;
        setState({options,done,results:[...results]});
        timer=window.setTimeout(run,0);
      }
    };
    timer=window.setTimeout(run,40);
    return ()=>window.clearTimeout(timer);
  },[p,options,enabled]);
  return {results:state?.options===options?state.results:[],done:state?.options===options?state.done:0,total:options.length};
}

type RowProps = {
  children?:React.ReactNode;
  data:Snapshot; next:boolean; expanded:boolean; onExpand:()=>void;
  plan?:Comparison; choose:(r?:Comparison)=>void;
  prices:Prices; change:(prices:Prices)=>void; budget:number;
};

export function GridRow({data,next,expanded,onExpand,plan,choose,prices,change,budget,children}:RowProps) {
  const {profile:p,market}=data;
  const cores=p.grid!.cores;
  const [minLevel,setLevel]=useState(next?0:4);
  const [line,setLine]=useState("any");
  const [minimum,setMinimum]=useState("0.01");
  const [byPower,setByPower]=useState(false);
  const [focus,setFocus]=useState("");
  const [kind,setKind]=useState<number>();
  const [grade,setGrade]=useState<number>();
  const [filter,setFilter]=useState(-1);
  const minPower=minimum==="" ? -Infinity : Number(minimum);
  const {results,done,total}=useComparisons(p,next,expanded,minLevel,line,minPower);
  const ready=done===total;
  const list=useMemo(()=>results.filter(r=>filter<0 || r.selection.core===filter)
    .map(r=>priced(p,market,prices,r)).sort((a,b)=>sortValue(a,byPower)-sortValue(b,byPower)),[results,p,market,prices,filter,byPower]);
  const slots=cores.flatMap((c,core)=>{
    const r=readCore(c);
    if ((filter>=0 && core!==filter) || (next && !r.next)) return [];
    return c.slots.flatMap((old,slot)=>{
      if (!old && (!next || slot!==r.count)) return [];
      const key=keyOf({core,slot});
      const matches=list.filter(t=>keyOf(t.selection)===key);
      const best=matches.find(t=>Number.isFinite(sortValue(t,byPower)));
      return [{c,core,slot,key,old,r,matches,best}];
    });
  });
  const best=ready ? list.find(t=>Number.isFinite(sortValue(t,byPower))) : undefined;
  const current=slots.find(t=>t.key===focus)??slots.find(t=>t.key===(best && keyOf(best.selection)))??slots[0];
  const type=kind??current?.best?.selection.type??current?.matches[0]?.selection.type??0;
  const matches=current?.matches.filter(t=>t.selection.type===type)??[];
  const result=matches.find(t=>t.grade===grade)??matches[0];
  const selection=current && {core:current.core,slot:current.slot,next,type,minLevel,line,minPower};
  const req=selection && requirement(p,selection);
  const pick=ready && result ? asPlan(p,result) : undefined;
  const picked=!!plan && plan.id===gridId;
  const same=picked && pick && plan?.name===pick.name && plan.gold===pick.gold && plan.gain===pick.gain && plan.gridSwap?.goal===pick.gridSwap?.goal;
  const heading=next?"코어 포인트 활성화":"아크 그리드 젬 변경";
  function reset(key="") { setFocus(key); setKind(undefined); setGrade(undefined); }
  function selectSlot(key:string) {
    reset(key);
    document.getElementById("grid-detail-"+next)?.scrollIntoView({block:"start"});
  }
  const Icon=next?Layers3:Gem;
  const powerEnabled=p.role==="dealer" || !!scoreModel(p);
  const target=current && (next?current.r.sum+" → "+current.r.next?.point+"P":"Lv."+minLevel+" 이상");
  const countGems=cores.reduce((n,c)=>n+c.slots.filter(Boolean).length,0);
  const summary=ready ? result : undefined;
  const price=summary?.gold;
  return <>
    <tr data-picked={!!same} id={"grid-"+next} className={g.head}>
      <td><button type="button" className={s.item} aria-expanded={expanded} onClick={onExpand}>
        <span className={s.mark} data-kind="core"><Icon size={18}/></span>
        <span><b>{heading}</b><span className={s.combinations}>{expanded?"접기":next?"교체 후보 비교":"장착 젬 "+countGems+"개"}<ChevronDown size={14}/></span></span>
      </button></td>
      <td><button type="button" className={g.trigger} onClick={onExpand}>
        {summary && current ? target : next ? "다음 단계" : "유효 한 줄"}<small>{summary ? cuts[summary.grade].grade+" "+gemKinds[summary.selection.type].names[family(current.c)] : "등급별 비교"}</small>
      </button></td>
      <td>{summary?.scored && summary.gain!==null ? <><b className={summary.gain>0?s.gain:s.over}>{signed(summary.gain)}</b><small>성공 평균</small></> : expanded && !ready ? "계산 중" : "—"}</td>
      <td><button className={s.price} onClick={onExpand}>{price!=null?num(price):"비용 비교"}<small>{price!=null?"평균 골드":"고급·희귀·영웅"}</small></button></td>
      <td data-unit="1당 골드">{summary?.efficiency?num(summary.efficiency):"—"}</td>
      <td>{pick && expanded ? <button className={s.pick} aria-pressed={!!same} aria-label={heading+(same?" 빼기":" 담기")} title={same?"계획에서 빼기":"교체안 담기"}
        onClick={()=>choose(same?undefined:pick)}>{same?<Check size={16}/>:<Plus size={16}/>}</button> :
        <button className={s.pick} aria-label={heading+(expanded?" 접기":" 펼치기")} onClick={onExpand}><ChevronDown size={16} className={expanded?g.flip:""}/></button>}</td>
    </tr>
    {expanded && <tr className={s.combinationRow}><td colSpan={6}><section className={g.box} aria-label={heading+" 비교"}>
      <div className={g.tools}>
        <label>코어<select value={filter} onChange={e=>{setFilter(+e.target.value);reset();}}>
          <option value={-1}>전체 코어</option>
          {cores.map((c,i)=><option key={i} value={i} disabled={next&&!readCore(c).next}>{title(c)} · {readCore(c).sum}P</option>)}
        </select></label>
        <label>새 젬의 효과<select value={line} onChange={e=>{setLine(e.target.value);setLevel(minLevel||4);setGrade(undefined);}}>
          <option value="any">유효 한 줄 이상</option><option value="both">유효 두 줄 각각</option>
          {Array.from(new Set(gemKinds.flatMap(k=>k.pool))).filter(name=>useful(p.role,name)).map(name=><option key={name}>{name}</option>)}
        </select></label>
        <label>최소 레벨<select value={minLevel} onChange={e=>{setLevel(+e.target.value);setGrade(undefined);}}>
          {next && <option value={0}>효과 무관</option>}
          {[1,2,3,4,5].map(n=><option key={n} value={n}>Lv.{n} 이상</option>)}
        </select></label>
        {powerEnabled && <label>최소 순상승<input type="number" step="0.01" min="0" max="9999" placeholder="제한 없음" value={minimum}
          onChange={e=>{setMinimum(e.target.value===""?"":String(Math.max(0,Math.min(9999,+e.target.value))));setGrade(undefined);}}/></label>}
      </div>
      <div className={g.bar}>
        {next && powerEnabled && <label><input type="checkbox" checked={!minimum&&!minLevel} onChange={e=>{setMinimum(e.target.checked?"":"0.01");setLevel(0);setGrade(undefined);}}/>포인트만 충족</label>}
        <label>페온 1개당 골드<input inputMode="numeric" placeholder="별도" value={prices.pheon} onChange={e=>change({...prices,pheon:digits(e.target.value).slice(0,6)})}/></label>
        {powerEnabled && <div className={s.segment}>{["기대 비용순","1당 골드순"].map((name,i)=><button key={name} aria-pressed={byPower===!!i}
          onClick={()=>{setByPower(!!i);reset();}}>{name}</button>)}</div>}
      </div>
      {!ready ? <div className={g.status} role="status">젬 종류별 가공 계산 중 · {done} / {total}<progress value={done} max={total}/></div> :
        best ? <button className={g.top} onClick={()=>reset()}><b>{byPower?"효율 추천":"비용 추천"}</b>
          {title(cores[best.selection.core])} {best.selection.slot+1}번 · {best.name} <strong>{num(best.gold!)} G{best.scored?" · "+signed(best.gain!):""}</strong></button> :
          <p className={g.status}>{!slots.length?"모든 코어가 현재 등급의 마지막 단계입니다.":"추천 가능한 결과가 없습니다. 목표와 시세를 확인하세요."}</p>}
      {current && req && <div id={"grid-detail-"+next} className={g.focus}>
        <div className={g.line}><strong>{current.c.name} · {current.slot+1}번</strong><span>{current.c.grade} · 의지력 {current.r.used}/{current.c.supply} · {current.r.sum}P</span></div>
        <p>현재 {current.old ? current.old.name+" "+current.old.points+"P · "+current.old.effects.map(e=>e.name+" Lv."+e.level).join(" / ") : "빈 슬롯"}</p>
        {next && <p className={g.stage}>{current.r.next?.point}P 활성화 · {current.r.next?.text}</p>}
        <div className={g.bar}>
          <div className={s.segment}>{gemKinds.map((t,i)=><button key={i} aria-pressed={i===type} onClick={()=>{setFocus(current.key);setKind(i);setGrade(undefined);}}>{t.names[family(current.c)]}</button>)}</div>
          <span>필요 의지력 ≤ {req.will} · 효율 {req.efficiency} 이상 · {req.points}P 이상</span>
        </div>
        <p>유효 효과 · {gemKinds[type].pool.filter(n=>useful(p.role,n)).join(" / ")}</p>
        {req.error ? <p className={s.over}>{req.error}</p> : <>
        <div className={g.gradeHead}><span>시작 등급</span><span>구매가 (G)</span><span>성공 확률</span><span>평균 젬 수</span><span>예상 증감</span><span>기대 비용 (G)</span></div>
        {cuts.map((cut,i)=>{
          const t=matches.find(t=>t.grade===i);
          const {name,price,count:pe}=priceOf(p,market,prices,selection!,i);
          return <div className={g.grade} key={i} data-active={!!t && t===result}>
            <button aria-pressed={!!t && t===result} disabled={!t} onClick={()=>{setFocus(current.key);setKind(type);setGrade(i);}}>
              <span data-grade={i}>{cut.grade}{t && t===current.best?" · 추천":""}</span><small>{cut.turns}회 · 갱신 {cut.rerolls}</small>
            </button>
            <div><input aria-label={name+" 구매가"} inputMode="numeric" placeholder="시세 없음" value={price===null?"":num(price)}
              onChange={e=>{setFocus(current.key);setKind(type);change({...prices,manual:{...prices.manual,[name]:digits(e.target.value).slice(0,8)}});}}/>
              <small>{price===0?"보유 가정":pe+" 페온"}</small></div>
            <span data-label="성공 확률">{t?(t.hits?(t.chance*100).toFixed(3)+"%":"관측 없음"):"—"}<small>{t?num(t.hits)+"회 성공":""}</small></span>
            <span data-label="평균 젬 수">{t?.attempts?count(t.attempts)+"개":"—"}<small>{t?"개당 "+num(t.perGem)+" G":""}</small></span>
            <span data-label="전투력">{t?.scored && t.gain!==null?signed(t.gain):"—"}</span>
            <strong data-label="기대 비용">{t?.gold?num(t.gold):"—"}<small>{t && t.hits<20?"표본 부족":t?.efficiency?num(t.efficiency)+" G/1":""}</small></strong>
          </div>;
        })}
        {result?.hits ? <>
          {result.scored && <div className={g.totals}>
            <span>코어 활성화<b>{signed(result.coreGain)}</b></span><span>젬 옵션 차이<b>{signed((Math.round(result.gain!*100)-Math.round(result.coreGain*100))/100)}</b></span>
            <span>평균 순상승<b className={result.gain!>0?s.gain:s.over}>{signed(result.gain!)}</b></span>
          </div>}
          {result.scored && result.least<0 && <p className={g.warning}>목표를 달성해도 전투력이 내려갈 수 있습니다. 성공 중 하락 {(result.loss*100).toFixed(1)}%</p>}
          <p>성공한 젬 중 유효 한 줄 · Lv.4 이상 <b>{(result.oneFour*100).toFixed(1)}%</b> · Lv.5 <b>{(result.oneFive*100).toFixed(1)}%</b></p>
          <p>{num(Math.ceil(result.attempts!))}개 안에 한 번 이상 성공할 확률 <b>{((1-(1-result.chance)**Math.ceil(result.attempts!))*100).toFixed(1)}%</b></p>
          <p>{cuts[result.grade].grade} {gemKinds[type].names[family(current.c)]} 성공 시 · 유효 레벨 합 {req.oldLevels} → 평균 {power(result.goodLevels)}
            {" · "}유효 없음 {(result.noGood*100).toFixed(1)}%{result.scored?" · 관측 최저 "+signed(result.least):""}</p>
          <div className={g.line}><span>평균 가공비 {num(result.perGem*result.attempts!)} G · 구매 {result.price===null?"시세 없음":num(result.price*result.attempts!)+" G"}
            {result.count>0?" · 페온 "+count(result.count*result.attempts!)+"개"+(prices.pheon?" (환산 포함)":" (별도)"):""}</span>
          {pick && <button type="button" className={s.primary} onClick={()=>choose(same?undefined:pick)}>
            {same?<Check size={15}/>:<Plus size={15}/>}{same?"계획에서 빼기":picked?"교체안 바꾸기":"계획에 담기"}</button>}</div>
          {result.gold!==null && result.gold>budget && <p className={s.over}>평균 비용이 예산을 {num(result.gold-budget)} G 초과합니다.</p>}
        </> : ready && <p>조건을 만족하는 결과가 없거나 표본에서 관측되지 않았습니다.</p>}
        </>}
      </div>}
      {current && !powerEnabled && <p>기존 서포터 추정식은 코어 단계와 유효 효과 레벨만 비교합니다. 전투력 예측과 계획 담기는 제외합니다.</p>}
      {current && powerEnabled && ready && result && !result.scored && <p>수식에서 지원하지 않는 코어 또는 젬 수치입니다. 확률과 비용만 비교합니다.</p>}
      <div className={g.line}><strong>{next?"다음 단계 교체 후보":"장착 중인 젬"} · {slots.length}</strong>
        <button onClick={()=>{reset();change({manual:{},pheon:""});}}><RotateCcw size={13}/>시세 복원</button></div>
      <div className={g.scroll}>
        <div className={g.slotHead}><span>코어 · 슬롯</span><span>기존 젬 / 효과</span><span>추천 젬</span><span>평균 개수</span><span>순상승</span><span>기대 비용 (G)</span></div>
        {slots.map(({key,c,r,slot,old,best:t})=>{
          const currentPoints=r.sum-(old?.points??0);
          const why=!r.valid?"장착 조건 확인 필요":next && r.next!.point-currentPoints>5?"한 개로 부족":
            c.supply-r.used+(old?.will??0)<3?"의지력 부족":!ready?"계산 중":"추천 없음";
          return <button className={g.slot} key={key} aria-pressed={key===current?.key} onClick={()=>selectSlot(key)}>
            <span>{title(c)} {slot+1}번<small>{next?r.sum+" → "+r.next?.point+"P":r.sum+"P · "+c.grade}</small></span>
            <span>{old?old.name.split(": ")[1]+" "+old.points+"P · 의지력 "+old.will:"빈 슬롯"}
              <small>{old?.effects.map(e=><span key={e.name} className={useful(p.role,e.name)?g.good:""}>{e.name} {e.level} </span>)}</small></span>
            {t ? <><span>{cuts[t.grade].grade} {gemKinds[t.selection.type].names[family(c)]}<small>{(t.chance*100).toFixed(2)}%</small></span>
              <span>{count(t.attempts!)}개</span><span className={s.gain}>{t.scored?signed(t.gain!):"—"}</span>
              <span>{num(t.gold!)}<small>{t.efficiency?num(t.efficiency)+" G/1":"골드"}</small></span></> :
              <span className={g.reason}>{why}</span>}
          </button>;
        })}
      </div>
      <details className={g.notes}><summary><CircleHelp size={14}/>계산 기준 · 등급별 {num(trialCount)}개 시뮬레이션</summary>
        <p>젬 하나만 바꾸고 원래 활성 단계와 다른 젬을 유지합니다. 빈 슬롯은 앞에서부터 채웁니다. 다른 젬을 함께 바꾸거나 코어 등급을 올리는 비용은 제외합니다.</p>
        <p>성공은 의지력·포인트·설정한 효과와 최소 순상승을 모두 충족한 경우입니다. 코어 단계만 바꾼 값과 젬까지 교체한 전투력을 따로 계산합니다. 전투력 계산이 불가능하면 단계 상승 또는 유효 레벨 합 증가를 기준으로 봅니다.</p>
        <p>첫 가공 이후 목표까지 남은 최소 횟수와 의지력·포인트 진전, 비용으로 네 후보를 평가하고 불리한 경우 다시 봅니다. 성공하거나 남은 횟수로 불가능해지면 멈춥니다. 최적 전략이나 확정 비용이 아닌 표본 추정치입니다. 젬 개수별 성공 확률은 독립 시행을 가정합니다.</p>
        <p>가공당 기본 900 G에 비용 증감을 적용합니다. (한 개 평균 가공비 + 구매가 + 입력한 페온 환산액) ÷ 성공 확률입니다. 초기화·융합·분해는 제외합니다. 구매가 0은 전량 보유, 빈칸은 거래소 시세입니다.</p>
        <p>순상승이 없거나 성공 표본이 20건 미만인 조합은 추천에서 제외됩니다. 계획에는 직접 선택한 젬 교체안 하나만 반영되며, 다른 강화와 함께 담으면 평균 상승 비율로 추정합니다.</p>
        <p>거래소 {market.gridUpdated?new Date(market.gridUpdated).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"}):"미수신"} · <a href="https://lostark.game.onstove.com/Probability/젬%20가공,%20젬%20융합" target="_blank" rel="noreferrer">공식 확률표</a> · <a href="https://lostark.game.onstove.com/GameGuide/Pages/아크%20그리드" target="_blank" rel="noreferrer">아크 그리드 가이드</a> · <a href="https://loagg.com/calc/gem" target="_blank" rel="noreferrer">가공비</a> · <a href="https://www.inven.co.kr/board/lostark/4821/107717" target="_blank" rel="noreferrer">페온 기준</a></p>
      </details>
      {!next && <ArkGridGemPanel profile={p}/>}
      {children}
    </section></td></tr>}
  </>;
}
