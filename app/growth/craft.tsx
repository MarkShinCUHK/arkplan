import { useEffect, useState } from "react";
import { Factory, RotateCcw } from "lucide-react";
import { craftOptions, recipes } from "@/lib/growth/craft";
import type { Market } from "@/lib/growth/types";
import { digits, num } from "./shared";
import { money } from "./refine-controls";
import { ToolTitle } from "./tool-title";
import s from "./planner.module.css";
import f from "./craft.module.css";

type Feed = Market & {crystalTime:string|null};
type Field = "amount" | "crystals" | "price" | "bundle" | "fee" | "runs";
const defaults:Record<Field,string>={amount:"100",crystals:"",price:"",bundle:"",fee:"",runs:""};

export function Craft({ alone }: { alone: boolean }) {
  const [market,setMarket]=useState<Feed|null>();
  const [id,setId]=useState(0);
  const [v,set]=useState(defaults);
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/growth/market?craft=1",{signal:controller.signal})
      .then(async r=>{if(!r.ok) throw Error();setMarket(await r.json() as Feed);})
      .catch(()=>{if(!controller.signal.aborted)setMarket(null);});
    return ()=>controller.abort();
  },[]);
  const item=recipes[id];
  const unit=market?.prices[item.name];
  const crystal=market?.prices["생명의 결정"];
  const pack=crystal ? Math.round(crystal*100) : undefined;
  const price=Number(v.price || unit || 0);
  const fee=Number(v.fee || item.fee);
  const bundle=Number(v.bundle || pack || 0);
  const count=Number(v.amount);
  const {best,purchase,partial,craft}=craftOptions({
    item,wanted:count,stock:Number(v.crystals),bundle,price,fee,
    maxRuns:v.runs===""?undefined:Number(v.runs)
  });
  const field=(key:Field,title:string,fallback?:number)=>(
    <label>{title}<input inputMode="numeric" value={v[key] ? num(Number(v[key])) : ""}
      placeholder={fallback!==undefined ? num(fallback) : key==="runs" ? "제한 없음" :
        key==="bundle" || key==="price" ? "시세 없음" : "0"} onChange={e=>
          set({...v,[key]:digits(e.target.value).slice(0,8)})}/></label>
  );
  const ways=[purchase,partial,craft].filter((r,i,all)=>all.findIndex(x=>x.runs===r.runs)===i);
  function title(row:typeof purchase) {
    return !row.runs ? "전량 구매" : row.remaining ? "제작 + 구매" : "전량 제작";
  }
  return <section className={s.quick}>
    <div className={s.between}>
      <ToolTitle topic="craft" alone={alone}><Factory size={20}/>영지 제작</ToolTitle>
      <button className={s.icon} aria-label="제작 조건 초기화" title="제작 조건 초기화" onClick={()=>set(defaults)}><RotateCcw size={17}/></button>
    </div>
    <div className={f.items}>{recipes.map((r,i)=>
      <button key={r.name} aria-pressed={id===i} onClick={()=>{
        if(i!==id){setId(i);set({...v,price:"",fee:""});}
      }}>{r.name}</button>)}</div>
    <div className={f.inputs}>
      {field("amount","필요 수량")}{field("crystals","보유 생명의 결정",0)}{field("runs","최대 제작 횟수")}
      {field("price","완제품 1개 (G)",unit)}{field("bundle","결정 100개 (G)",pack)}{field("fee","1회 제작 수수료 (G)",item.fee)}
    </div>
    {!!count && best ? <>
      <div className={f.result} aria-live="polite"><span><b>{title(best)}</b> · 제작 {num(best.runs)}회 · 구매 {num(best.remaining)}개</span>
        <strong>추가 골드 {money(best.cash)}</strong></div>
      <p>총비용 {money(best.value)} · {best.runs ? "전량 구매보다 "+money(purchase.value-best.value)+" 절약" :
        "보유 결정은 그대로 둠"}{best.leftover>0 && " · 남는 완제품 "+best.leftover+"개"}</p>
      <div className={f.table}>
        <div><b>방식</b><b>총비용</b><b>추가 골드</b></div>
        {ways.map(r=><div data-best={best.runs===r.runs} key={r.runs}>
          <span>{title(r)}<small>제작 {num(r.runs)}회 · 구매 {num(r.remaining)}개</small></span>
          <span>{money(r.value)}</span><b>{money(r.cash)}</b>
          {r.runs>0 && <small>결정 {num(r.amount)}개 소모 · {num(r.bundles)}묶음 구매 · 남는 결정 {num(r.unused)}개 · 수수료 {money(r.fees)} · 기본 활동력 {num(r.activity)}</small>}
        </div>)}
      </div>
    </> : <p role="status">{!count ? "필요 수량을 입력해 주세요." : market===undefined ? "거래소 시세 조회 중" : "완제품과 결정 가격을 확인해 주세요."}</p>}
    <div className={f.note}>
      <p>기본 1회: 결정 {item.crystals}개와 {num(fee)} G로 10개 제작 · 활동력 360 · 75분</p>
      <p>총비용은 보유 결정 가격까지 포함합니다. 추가 골드는 결정 100개 묶음 구매 기준이며, 대성공·남은 재료 판매는 제외합니다. 할인 수수료와 제작 한도는 영지에 따라 다릅니다.</p>
      <p>스펙업 비교는 거래소 가격 기준입니다. {market?.crystalTime && market.updated && "시세 "+new Date(Math.min(Date.parse(market.updated),Date.parse(market.crystalTime))).toLocaleString("ko-KR",{
        month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul"
      })+" KST"}</p>
      <a href={"https://loatool.taeu.kr/calculator/craft/"+item.ref} target="_blank" rel="noreferrer">제작 기준 · 로아도구</a>
      <a href={"https://lostark.game.onstove.com/News/Notice/Views/"+(id===0?"13631":"13623")} target="_blank" rel="noreferrer">공식 변경 내역</a>
    </div>
  </section>;
}
