import { useState } from "react";
import { ChevronDown, PackageOpen, RotateCcw } from "lucide-react";
import { compareStrategies, supplyGroups, tuners, withSupply, type Refining, type Supply,
  type RefinementCost, type Step } from "@/lib/growth/refine";
import { slots, type Market, type Upgrade } from "@/lib/growth/types";
import { digits, num } from "./shared";
import f from "./refine.module.css";

export type Controls = { market: Market; settings: Refining; update: (next: Refining) => void };
export const money = (n: number | null) => n !== null && Number.isFinite(n) ? num(n) + " G" : "시세 없음";
const units = (n: number) => n.toLocaleString("ko-KR",{maximumFractionDigits:1});
const actions = [
  ["none","미사용"], ["always","매번 사용"], ["mixed","시도별 선택"]
] as const;

const short = (k: Supply) => k.replace(/생명의 |루멘테르 |위대한 /g,"");
const everything = supplyGroups.map(g => g.name);

export function Inventory({market, settings, update, groups=everything, optional, expanded}: Controls & { groups?: string[]; optional?: boolean; expanded?: boolean }) {
  const shown = supplyGroups.filter(g => groups.includes(g.name));
  const count = (items: readonly Supply[]) => items.filter(k => settings.stock[k]).length;
  const sum = shown.reduce((n,g) => n + count(g.items), 0);
  const hasAny = shown.some(g => g.items.some(k => settings.stock[k] || settings.prices[k]));
  const prices = {...market.prices, ...settings.prices};
  const box = [3*(prices["위대한 불씨"]??0),9*(prices["위대한 바늘"]??0)];
  function clear() {
    const keys = shown.flatMap(g => g.items);
    update(keys.reduce((next,k) => withSupply(withSupply(next,k,"stock",0),k,"prices",0), settings));
  }
  return <details className={f.storage} open={expanded}>
    <summary><PackageOpen size={17}/>현재 보유 재료 입력
      <span className={sum ? f.stockDone : optional ? undefined : f.stockNeed}>{sum ? sum+"종 입력됨" : optional ? "안 넣어도 됨" : "입력 필요"}</span><ChevronDown size={16}/></summary>
    {shown.map(({name, items}) => {
      const priced = !items.includes(tuners[0]);
      return <section key={name} className={f.inventory} aria-label={name+" 재료"}>
        <div><h4>{name}</h4><span>보유량</span><span>{priced ? "개당 G" : ""}</span></div>
        {items.map(k=><div key={k}>
          <span>{short(k)}</span>
          <input inputMode="numeric" aria-label={k+" 보유량"} placeholder="0"
            value={settings.stock[k] ? num(settings.stock[k]!) : ""}
            onChange={e=>update(withSupply(settings,k,"stock",Number(digits(e.target.value))))}/>
          {priced ? <input type="number" min="0" max="999999999" step="any" aria-label={k+" 개당 골드"}
            placeholder={market.prices[k] ? String(+market.prices[k].toFixed(2)) : "미수신"} value={settings.prices[k] ?? ""}
            onChange={e=>update(withSupply(settings,k,"prices",Number(e.target.value)))}/> : <small>거래 불가</small>}
        </div>)}
        {name === "재련" && box.every(n=>n>0) && <div className={f.box}>
          <b>재련 보조 재료 선택 상자</b>
          <span>불씨 3개 <b>{money(box[0])}</b></span>
          <span>바늘 9개 <b>{money(box[1])}</b></span>
          <p>{box[0]===box[1] ? "두 선택의 구매가가 같습니다." :
            "둘 다 필요하다면 "+(box[0]>box[1]?"불씨":"바늘")+"의 구매가가 "+money(Math.abs(box[0]-box[1]))+" 더 높습니다."} 귀속 재료로 판매는 불가합니다.</p>
        </div>}
        {name === "연마" && <p>고대 연마 메뉴의 효과 변환 확률에 씁니다. 단계 상승에 드는 동일 장비는 포함하지 않습니다.</p>}
      </section>;
    })}
    <p>추가 골드는 보유 재료를 뺀 금액입니다. 효율 계산은 시세 기준이며, 단가를 비우면 거래소 시세를 씁니다.</p>
    <button type="button" className={f.resetStock} disabled={!hasAny} onClick={clear}>
      <RotateCcw size={14}/>보유량·단가 초기화
    </button>
  </details>;
}

export function Energy({index, settings, update}: Omit<Controls,"market"> & {index:number}) {
  return <label className={f.energy}>현재 장인의 기운
    <input type="number" inputMode="decimal" min={0} max={100} step=".01" value={settings.energy[index] ?? ""}
      placeholder="0" onChange={e=>{
        const energy = {...settings.energy};
        if (!e.target.value) delete energy[index];
        else energy[index] = Math.min(100,Math.max(0,+e.target.value));
        update({...settings,energy});
      }}/>%
  </label>;
}

function sequence(step: Step) {
  return step.runs.map(r=>{
    if (r.start === step.guaranteed) return r.start+"회 장기백";
    return r.start + (r.end!==r.start ? "~"+r.end : "") + "회 " +
      (r.boosted ? step.aid.slice(4)+" "+step.boost+"개씩" : "미사용");
  }).join(" · ");
}

function StepList({result}: {result:RefinementCost}) {
  return <div className={f.sequence}>
    {result.steps.map(step=><div key={step.from}>
      <b>{step.from} → {step.from+1}</b>
      <div>{sequence(step)}<p>기본 {step.chance}% · 사용 {step.chance*2}% · 평균 {units(step.tries)}회</p></div>
      <b>{money(step.gold)}</b>
    </div>)}
  </div>;
}

export function Strategies({row,market,settings,owned,expanded=false}: Omit<Controls,"update"> & {
  row:Pick<Upgrade,"index"|"from"|"to">; owned:boolean; expanded?:boolean;
}) {
  const options = compareStrategies(row,market,owned,settings);
  const [picked,setPicked] = useState<typeof actions[number][0]>();
  const active = picked ?? actions.find(([k])=>options[k]===options.best)![0];
  const result = options[active];
  const aid = result.goods[2].name;
  const diff = options.none.value !== null && options.best.value !== null ? options.none.value-options.best.value : 0;
  const known = options.best.value!==null && options.always.value!==null;
  const first = options.best.steps[0];
  const next = first.guaranteed===1 ? "장기백 확정" : first.runs[0].boosted ? aid+" "+first.boost+"개" : aid+" 미사용";
  const content = <>
    <div className={f.lines}>
      <div><span>투입 방식</span><span>평균 시도</span><span>{aid.slice(4)}</span><span>총비용(평균)</span><span>추가 골드</span></div>
      {actions.map(([key,name])=>{
        const x = options[key];
        return <button key={key} type="button" aria-pressed={key===active} onClick={()=>setPicked(key)}>
          <span>{name}{x===options.best && known && <em>추천</em>}</span>
          <span>{units(x.tries)}회</span><span>{units(x.goods[2].amount)}개</span><span>{money(x.value)}</span><b>{money(x.gold)}</b>
        </button>;
      })}
    </div>
    <p className={f.context}>평균 재련비 {money(result.fees)} · {result.goods.map(g=>
      short(g.name)+" 구매 "+units(g.buy)+"개").join(" · ")}</p>
    {result.steps.length===1 && <p>장기백까지 {result.guaranteed}회 · {money(result.ceiling)}</p>}
    <StepList result={result}/>
    {result.steps.length>1 && <p>단계가 오르면 시도 횟수와 장인의 기운은 초기화됩니다. 다음 단계의 보유량은 앞 단계의 평균 소모량을 뺀 추정치입니다.</p>}
    <p>각 단계에서 성공하면 바로 멈추며, 장기백 시도에는 추가 재료를 넣지 않습니다.</p>
    {!known && <p className={f.warn}>시세가 없는 재료는 단가를 입력해야 투입 효과를 비교할 수 있습니다.</p>}
  </>;
  return <div className={f.compare}>
    <div className={f.verdict}><b>{slots[row.index]} {row.from} → {row.to} · {!known ? "재료 단가 입력 필요" : "첫 시도 "+next}</b>
      {diff>0 && <strong>미사용 대비 총비용 {money(diff)} 절약</strong>}</div>
    {expanded ? content : <details><summary>투입 방식별 평균 비용과 순서<ChevronDown size={16}/></summary>{content}</details>}
  </div>;
}
