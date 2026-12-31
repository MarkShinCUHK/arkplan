import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Gem, Layers3, LoaderCircle, Plus, Shuffle, X } from "lucide-react";
import Image from "next/image";
import {
  applyLayout, chaosCores, coreGrades, coreIcon, coreTitle, coreType, equippedGems, gemLabel, holdsWorn, layoutReady,
  layoutSetup, slotName, stackCut, supplies, validGem,
  type CoreGrade, type GemPlace, type Layout, type LayoutCore, type OwnedCore, type OwnedGem
} from "@/lib/growth/grid-layout";
import { solveGrid, type SolverInput, type SolverResult } from "@/lib/growth/grid-solve";
import SolveWorker from "@/lib/growth/grid-solve.worker?worker";
import { family, readCore } from "@/lib/growth/grid-gems";
import { useful } from "@/lib/growth/grid-roll";
import { scoreModel } from "@/lib/growth/projection";
import type { Prices } from "@/lib/growth/grid-compare";
import type { Comparison } from "@/lib/growth/cost";
import type { GridCore, Role, Snapshot } from "@/lib/growth/types";
import { GridPanel, type BestCut } from "./grid-gems";
import { GemInventory } from "./gem-inventory";
import { Grade, num, power } from "./shared";
import s from "./planner.module.css";
import t from "./grid-tab.module.css";

type Owned = { gems:OwnedGem[]; cores:OwnedCore[]; minimum:Record<string,number> };
const nothing:Owned = {gems:[],cores:[],minimum:{}};
const store = (name:string) => "arkplan-grid:"+name;

function load(name:string):Owned {
  try {
    const saved=JSON.parse(localStorage.getItem(store(name))??"null") as Partial<Owned> | null;
    return {
      gems:(saved?.gems??[]).filter(g=>(g.family===0 || g.family===1) && typeof g.id==="string" && validGem(g)),
      cores:(saved?.cores??[]).filter(c=>coreGrades.includes(c.grade) && typeof c.slot==="string" && typeof c.type==="string"),
      minimum:saved?.minimum??{}
    };
  } catch { return nothing; }
}

function useSolver(input?:SolverInput) {
  const [state,setState]=useState<{input:SolverInput; result:SolverResult | null}>();
  useEffect(()=>{
    if (!input) return;
    const worker=new SolveWorker();
    worker.onmessage=(event:MessageEvent<SolverResult | null>)=>{ setState({input,result:event.data}); worker.terminate(); };
    worker.onerror=()=>{ worker.terminate(); setState({input,result:solveGrid(input)}); };
    worker.postMessage(input);
    return ()=>worker.terminate();
  },[input]);
  return state && state.input===input ? state : undefined;
}

const signed = (n:number) => (n>=0?"+":"")+power(n);
const stages = [10,14,17,18,19,20];

function CoreOptions({core,role,owned,add,remove}:{
  core:GridCore; role:Role; owned:OwnedCore[]; add:(c:OwnedCore)=>void; remove:(c:OwnedCore)=>void;
}) {
  const slot=slotName(core), order=!family(core), now=coreType(core);
  const mine=owned.filter(c=>c.slot===slot), kind=slot.at(-1)!;
  const better=(grade:CoreGrade)=>coreGrades.indexOf(grade)>coreGrades.indexOf(core.grade as CoreGrade);
  const types=order ? [now] : chaosCores[role][kind];
  const choices=types.map(type=>({type,grades:[...coreGrades].reverse().filter(grade=>(better(grade) || (!order && type!==now)) &&
    !mine.some(c=>c.type===type && c.grade===grade))})).filter(c=>c.grades.length);
  return <div className={t.coreOwned}>
    {mine.map(c=><span key={c.type+c.grade}><Grade name={c.grade} />{order?"":" "+c.type}
      <button aria-label={slot+" "+c.grade+" 후보 삭제"} onClick={()=>remove(c)}><X size={12}/></button></span>)}
    {!!choices.length && <select aria-label={slot+" 보유 코어 추가"} value="" onChange={e=>{
      const [type,grade]=e.target.value.split("|");
      add({slot,type,grade:grade as CoreGrade});
    }}><option value="" disabled>+ 보유 코어</option>
      {choices.map(({type,grades})=>order ? grades.map(grade=><option key={grade} value={type+"|"+grade}>{grade}</option>) :
        <optgroup key={type} label={type}>{grades.map(grade=><option key={grade} value={type+"|"+grade}>{grade} {type}</option>)}</optgroup>)}
    </select>}
    {!mine.length && !choices.length && <small>더 높은 등급 없음</small>}
  </div>;
}

function GemLine({gem,role,tag}:{gem:GemPlace; role:Role; tag?:string}) {
  return <li data-new={!!tag}>
    <Image unoptimized src={gem.icon} width={28} height={28} alt={gemLabel(gem)} title={gemLabel(gem)}/>
    <span><b>의지력 {gem.will} · {gem.points}P</b>
      <small>{gem.effects.map(e=><i key={e.name} data-good={useful(role,e.name)}>{e.name} {e.level}</i>)}</small></span>
    {tag && <em>{tag}</em>}
  </li>;
}

function CoreCard({item,cores,role}:{item:LayoutCore; cores:GridCore[]; role:Role}) {
  const {core,before,index}=item, up=core.point-before.point;
  return <article className={t.core} data-changed={item.changed || item.gems.some(g=>g.from?.core!==index)}>
    <header><Image unoptimized src={coreIcon(slotName(core))} width={34} height={34} alt="" className={s.graded} data-grade={core.grade}/>
      <div><b>{slotName(core)}</b><small>{item.changed && <em>교체 </em>}<Grade name={core.grade} /> {coreTitle(core)}</small></div>
      <strong data-up={Math.sign(up)}>{up ? before.point+" → " : ""}{core.point}P</strong></header>
    <ul>{item.gems.map((g,i)=><GemLine key={i} gem={g} role={role} tag={g.from?.core===index ? undefined :
      g.from ? slotName(cores[g.from.core]).replace("의 "," ")+"에서" : "보유 젬"}/>)}
      {!item.gems.length && <li className={t.blank}>장착할 젬 없음</li>}</ul>
    <footer>의지력 {item.used}/{core.supply} · 포인트 합 {item.sum}{!core.isActive && " · 비활성 코어"}</footer>
  </article>;
}

function LayoutResult({layout,role,power:now,cores,picked,choose,limited}:{
  layout:Layout; role:Role; power:number; cores:GridCore[]; picked:boolean; choose:()=>void; limited:boolean;
}) {
  const changed=layout.cores.filter(c=>c.changed).length;
  const out=layout.spare.filter(g=>g.from);
  return <>
    <div className={t.result} data-better={layout.gain>0}>
      <div><span>현재</span><b>{power(now)}</b></div><ArrowRight size={18}/>
      <div><span>재배치 후</span><b>{power(layout.power)}</b></div>
      <strong>{layout.gain ? signed(layout.gain) : "변화 없음"}</strong>
      <p>{layout.gain>0 ? "젬 "+layout.moves+"개 이동"+(changed ? " · 코어 "+changed+"개 교체" : "")+" · 새로 사거나 깎는 젬 없음"
        : layout.gain<0 ? "정한 최소 포인트를 지키면 전투력이 내려갑니다."
        : limited ? "정한 최소 포인트 안에서는 지금 배치가 가장 높습니다." : layout.cores.some(c=>c.gems.length) ? "지금 배치가 이미 가장 높습니다." : "장착하거나 등록한 젬이 없습니다."}</p>
      {layout.row && <button className={picked ? t.outline : s.primary} aria-pressed={picked} onClick={choose}>
        {picked ? <Check size={15}/> : <Plus size={15}/>}{picked ? "계획에 담음" : "계획에 담기"}</button>}
    </div>
    {layout.approx && <p className={t.hint}>이 캐릭터는 공개 정보만으로 숨은 능력치를 확정하지 못해 일반적인 값으로 계산했습니다. 배치 순위용 근사치라 계획에는 담지 않습니다.</p>}
    {!layout.exact && <p className={t.hint}>후보가 많아 더 나은 조합이 없다는 것까지는 확인하지 못했습니다.</p>}
    <div className={t.cores}>{layout.cores.map(item=><CoreCard key={item.index} item={item} cores={cores} role={role}/>)}</div>
    {!!out.length && <details className={t.owned}><summary>장착에서 빠지는 젬 <b>{out.length}개</b></summary>
      <ul className={t.out}>{out.map((g,i)=><GemLine key={i} gem={g} role={role} tag={slotName(cores[g.from!.core]).replace("의 "," ")}/>)}</ul></details>}
    <p className={t.hint}>코어를 바꿨다면 먼저 장착한 뒤 게임의 젬 자동 장착을 쓰면 편합니다. 전투력 기준이라 코어 효과의 실제 피해 차이는 따로 확인해 주세요.</p>
  </>;
}

type View = "layout" | "cut" | "core";
type Props = {
  data:Snapshot; active:boolean; plan?:Comparison; choose:(r?:Comparison)=>void;
  prices:Prices; change:(prices:Prices)=>void; budget:number; children?:React.ReactNode;
};

export function GridTab({data,active,plan,choose,prices,change,budget,children}:Props) {
  const {profile:p}=data, cores=p.grid!.cores;
  const [view,setView]=useState<View>("layout");
  const [owned,setOwned]=useState<Owned>(()=>load(p.name));
  const [basis,setBasis]=useState<"now" | "best">();
  const [best,setBest]=useState<Record<"cut" | "core",BestCut | undefined>>({cut:undefined,core:undefined});
  const {gems,cores:mine,minimum}=owned;
  const worn=useMemo(()=>equippedGems(p).length,[p]);
  const held=useMemo(()=>holdsWorn(p,gems),[p,gems]);
  const ready=layoutReady(p);
  const setup=useMemo(()=>ready ? layoutSetup(p,gems,mine,minimum,held) : null,[ready,p,gems,mine,minimum,held]);
  const solved=useSolver(setup?.input);
  const layout=useMemo(()=>setup && solved?.result ? applyLayout(p,setup,solved.result) : null,[p,setup,solved]);

  const save=useCallback((next:Partial<Owned>)=>{
    const all={...owned,...next};
    setOwned(all);
    // A plan row describes the grid it was made from.
    if (plan?.gridSwap?.layout) choose(undefined);
    try { localStorage.setItem(store(p.name),JSON.stringify(all)); } catch { /* This visit only. */ }
  },[owned,plan,choose,p.name]);

  const usable=!!layout?.row;
  const registered=!!gems.length || !!mine.length;
  const after=usable && (basis ? basis==="best" : registered);
  const base=useMemo(()=>after ? {...data,profile:layout!.profile} : data,[after,data,layout]);
  const settled=!setup || !!solved;
  const report=useCallback((next:boolean,b:BestCut)=>setBest(old=>({...old,[next?"core":"cut"]:b})),[]);
  const toPlan=useCallback((r:Comparison)=>after ? stackCut(p,layout!,r) : r,[after,p,layout]);
  const {cut,core}=best;
  const scored=p.role==="dealer" || !!scoreModel(p);
  const a=cut?.best?.efficiency, b=core?.best?.efficiency;
  const winner=cut?.ready && core?.ready ? (a && (!b || a<=b) ? "cut" : b ? "core" : "") : "";
  const saving=a && b ? Math.round((1-Math.min(a,b)/Math.max(a,b))*100) : 0;
  const verdict=!winner || !a || !b ? "" : saving<5 ? "젬을 새로 깎는 것과 코어 포인트를 올리는 것의 골드 효율이 비슷합니다." :
    (winner==="cut" ? "지금 단계를 지키며 젬을 깎는 쪽이" : "코어의 다음 단계를 노리는 쪽이")+" 전투력 1당 골드가 "+saving+"% 적게 듭니다.";
  const limited=Object.values(minimum).some(n=>n>0);
  const [more,setMore]=useState(mine.length>0 || limited);

  function cutCard(id:"cut" | "core", title:string, Icon:typeof Gem) {
    const r=best[id], top=r?.best;
    return <button className={t.card} aria-pressed={view===id} onClick={()=>setView(id)}>
      <span><Icon size={16}/>{title}{winner===id && saving>=5 && <em>골드 효율 추천</em>}</span>
      {!scored ? <><strong>비용만 비교</strong><small>전투력 계산 근거 부족</small></> :
        !r?.ready ? <><strong className={t.wait}><LoaderCircle size={17}/>계산 중</strong><small>{r?.total ? Math.round(r.done/r.total*100)+"%" : "재배치 계산 뒤 시작"}</small></> :
        top ? <><strong>{signed(top.gain!)}</strong><small>기대 {num(top.gold!)} G · 1당 {num(top.efficiency!)} G</small></> :
        <><strong className={t.wait}>추천 없음</strong><small>{r.total ? "오르는 조합이 없습니다" : worn ? "더 올릴 단계가 없습니다" : "장착한 젬이 없습니다"}</small></>}
    </button>;
  }

  return <div className={t.tab}>
    <div className={t.cards} role="group" aria-label="아크 그리드 비교">
      <button className={t.card} aria-pressed={view==="layout"} onClick={()=>setView("layout")}>
        <span><Shuffle size={16}/>보유 젬 재배치</span>
        {!ready ? <><strong>계산 불가</strong><small>장착 정보 확인 필요</small></> :
          !solved ? <><strong className={t.wait}><LoaderCircle size={17}/>계산 중</strong><small>젬 {worn+gems.length}개</small></> :
          !layout ? <><strong>조합 없음</strong><small>최소 포인트를 낮춰 보세요</small></> :
          <><strong className={layout.gain ? undefined : t.wait}>{layout.gain ? signed(layout.gain) : worn+gems.length ? "이미 최적" : "젬 없음"}</strong>
            <small>{registered ? "구매 없이 · 젬 "+layout.moves+"개 이동" : worn ? "가방 젬을 더하면 더 정확합니다" : "가방 젬을 더하면 비교합니다"}</small></>}
      </button>
      {cutCard("cut","젬 새로 깎기",Gem)}
      {cutCard("core","코어 포인트 올리기",Layers3)}
    </div>
    {verdict && <p className={t.verdict}><b>{verdict}</b> {after ? "재배치를 마친 상태" : "현재 장착"} 기준 · 평균 비용</p>}

    <div className={t.panel} hidden={view!=="layout"}>
      <GemInventory role={p.role} worn={worn} gems={gems} save={next=>save({gems:next})} active={active && view==="layout"} held={held}/>
      <details className={t.owned} open={more} onToggle={e=>setMore(e.currentTarget.open)}>
        <summary>보유 코어와 최소 포인트 <span>{mine.length ? "비교할 코어 "+mine.length+"개" : "선택 사항"}{limited ? " · 최소 포인트 지정" : ""}</span></summary>
        <p>바꿔 낄 수 있는 코어를 넣으면 함께 비교합니다. 꼭 켜 둬야 하는 코어 단계가 있으면 최소 포인트를 정하세요.</p>
        <div className={t.coreRows}>{cores.map(c=>{
          const slot=slotName(c), list=stages.filter(n=>n<=(supplies[c.grade as CoreGrade]<12 ? 10 : supplies[c.grade as CoreGrade]<15 ? 14 : 20));
          return <div key={c.name}><b>{slot}<small><Grade name={c.grade} />{family(c) ? " "+coreType(c) : ""} · {readCore(c).sum}P</small></b>
            <CoreOptions core={c} role={p.role} owned={mine}
              add={x=>save({cores:[...mine,x]})} remove={x=>save({cores:mine.filter(y=>y!==x)})}/>
            <label>최소<select aria-label={slot+" 최소 포인트"} value={minimum[slot]??0} onChange={e=>save({minimum:{...minimum,[slot]:+e.target.value}})}>
              <option value={0}>제한 없음</option>{list.map(n=><option key={n} value={n}>{n}P</option>)}</select></label></div>;
        })}</div>
        <div className={t.coreButtons}>
          <button className={t.quiet} onClick={()=>save({minimum:Object.fromEntries(cores.map(c=>[slotName(c),c.point]))})}>지금 단계 아래로는 내리지 않기</button>
          {limited && <button className={t.quiet} onClick={()=>save({minimum:{}})}>최소 포인트 해제</button>}</div>
      </details>
      {!ready ? <p className={s.over}>장착 정보나 전투력 계산 근거가 부족해 배치를 비교할 수 없습니다.</p> :
        !solved ? <p className={t.busy} role="status"><LoaderCircle size={17}/>젬 {worn+gems.length}개로 만들 수 있는 배치를 비교하고 있습니다.</p> :
        !layout ? <p className={s.over}>최소 포인트를 모두 채우는 배치가 없습니다. 최소 포인트를 낮추거나 젬을 더해 주세요.</p> :
        <LayoutResult layout={layout} role={p.role} power={p.power} cores={cores} limited={limited}
          picked={!!plan?.gridSwap?.layout && !plan.gold} choose={()=>choose(plan?.gridSwap?.layout && !plan.gold ? undefined : layout.row)}/>}
      {!!setup?.unknown.length && <p className={t.hint}>{setup.unknown.join(", ")}의 높은 단계는 전투력 반영 값이 아직 확인되지 않아 확인된 단계까지만 반영했습니다.</p>}
    </div>

    {view!=="layout" && usable && <div className={t.basis}><span>비교 기준</span>
      <div className={s.segment}><button aria-pressed={!after} onClick={()=>setBasis("now")}>현재 장착</button>
        <button aria-pressed={after} onClick={()=>setBasis("best")}>재배치 후 ({signed(layout!.gain)})</button></div>
      <small>{after ? "재배치를 먼저 한 뒤 추가로 오르는 만큼입니다. 계획에는 재배치와 함께 담깁니다." : "지금 낀 젬 배치에서 하나만 바꿉니다."}</small></div>}
    {[false,true].map(next=><GridPanel key={String(next)} next={next} active={view===(next?"core":"cut")}
      compute={active && settled && (!next || view==="core" || !!cut?.ready)} onBest={report} toPlan={toPlan}
      data={base} prices={prices} budget={budget} plan={plan} change={change} choose={choose}>{next && children}</GridPanel>)}
  </div>;
}
