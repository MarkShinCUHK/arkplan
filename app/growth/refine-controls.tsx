import type { CSSProperties } from "react";
import { CircleAlert, RotateCcw } from "lucide-react";
import { supplyGroups, tuners, typeStock, withSupply, type Supply } from "@/lib/growth/refine";
import type { Market } from "@/lib/growth/types";
import { digits, num } from "./shared";
import type { Draft } from "./use-draft";
import f from "./refine.module.css";
import s from "./planner.module.css";

export const money = (n: number | null) => n !== null && Number.isFinite(n) ? num(n) + " G" : "시세 없음";
const atlas: Partial<Record<Supply, number>> = { "생명의 파괴석": 232, "생명의 수호석": 233, "루멘테르 융화 재료": 163, "위대한 불씨": 78, "위대한 바늘": 79 };
export const supplyIcon = (market: Market, name: Supply) => market.icons?.[name] ??
  "https://cdn-lostark.game.onstove.com/efui_iconatlas/use/use_15_" + atlas[name] + ".png";

export const short = (k: Supply) => k.replace(/생명의 |루멘테르 |위대한 /g,"");
const everything = supplyGroups.map(g => g.name);

/** Beside "가진 재료" until an amount is typed in, 0 included. */
export const StockMissing = () => <span className={f.ask}><CircleAlert size={14} aria-hidden="true" />입력 필요!</span>;

/** Nothing is calculated while amounts are typed, only when this is pressed. */
export function Calculate({ draft: { pending, percent, calculate }, after }: { draft: Draft; after?: () => void }) {
  return <button type="button" className={s.primary + " " + f.calculate} disabled={!pending} aria-busy={percent !== undefined}
    style={{ "--done": (percent ?? 100) / 100 } as CSSProperties} onClick={() => void calculate(after)}>
    <span>{percent === undefined ? "계산하기" : <>계산 중 <b>{percent}%</b></>}</span></button>;
}

/** What the reader has and what it costs, in one group of columns per use. done: after it is calculated. */
export function Inventory({market, draft, done, groups=everything}: { market: Market; draft: Draft; done: () => void; groups?: string[] }) {
  const { now: settings, type: update } = draft, busy = draft.percent !== undefined;
  const shown = supplyGroups.filter(g => groups.includes(g.name));
  const hasAny = shown.some(g => g.items.some(k => settings.stock[k] !== undefined || settings.prices[k]));
  const prices = {...market.prices, ...settings.prices};
  const box = [3*(prices["위대한 불씨"]??0),9*(prices["위대한 바늘"]??0)];
  function clear() {
    const keys = shown.flatMap(g => g.items);
    update(keys.reduce((next,k) => withSupply(withSupply(next,k,"stock",0),k,"prices",0), settings));
  }
  return <form className={f.storage} onSubmit={e => { e.preventDefault(); void draft.calculate(done); }}>
    <div>{shown.map(({name, items}) => {
      const priced = !items.includes(tuners[0]);
      return <section key={name} className={f.inventory} aria-label={name+" 재료"}>
        <div><h3>{name}</h3><span>가진 수량</span><span>{priced ? "개당 G" : ""}</span></div>
        {items.map(k=><div key={k}>
          <span>{short(k)}</span>
          <input inputMode="numeric" readOnly={busy} aria-label={k+" 가진 수량"} placeholder="0"
            value={settings.stock[k] !== undefined ? num(settings.stock[k]!) : ""}
            onChange={e=>update(typeStock(settings,k,digits(e.target.value)))}/>
          {priced ? <input type="number" min="0" max="999999999" step="any" readOnly={busy} aria-label={k+" 개당 골드"}
            placeholder={market.prices[k] ? String(+market.prices[k].toFixed(2)) : "미수신"} value={settings.prices[k] ?? ""}
            onChange={e=>update(withSupply(settings,k,"prices",Number(e.target.value)))}/> : <small>거래 불가</small>}
        </div>)}
        {name === "연마" && <p>고대 연마 메뉴의 효과 변환 확률에 씁니다. 단계 상승에 드는 동일 장비는 포함하지 않습니다.</p>}
      </section>;
    })}
    {groups.includes("재련") && box.every(n=>n>0) && <section className={f.box}>
      <h3>보조 재료 선택 상자</h3>
      <div><span>불씨 3개</span><b>{money(box[0])}</b></div>
      <div><span>바늘 9개</span><b>{money(box[1])}</b></div>
      <p>{box[0]===box[1] ? "둘의 구매가가 같습니다." :
        "둘 다 필요하면 "+(box[0]>box[1]?"불씨":"바늘")+" 쪽이 "+money(Math.abs(box[0]-box[1]))+" 이득입니다."} 귀속이라 팔 수는 없습니다.</p>
    </section>}</div>
    <footer><p>추가 골드는 가진 재료를 뺀 금액입니다. 효율은 시세로 계산하며, 개당 G를 비우면 거래소 시세를 씁니다.</p>
      <div><button type="button" className={f.resetStock} disabled={!hasAny || busy} onClick={clear}><RotateCcw size={14}/>모두 비우기</button>
        <Calculate draft={draft} after={done} /></div></footer>
  </form>;
}

export function Energy({index, draft: {now: settings, type: update, percent}}: {index:number; draft: Draft}) {
  return <label className={f.energy}>현재 장인의 기운
    <input type="number" inputMode="decimal" min={0} max={100} step=".01" readOnly={percent !== undefined} value={settings.energy[index] ?? ""}
      placeholder="0" onChange={e=>{
        const energy = {...settings.energy};
        if (!e.target.value) delete energy[index];
        else energy[index] = Math.min(100,Math.max(0,+e.target.value));
        update({...settings,energy});
      }}/>%
  </label>;
}
