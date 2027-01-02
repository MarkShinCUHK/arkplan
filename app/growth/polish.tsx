import { useState } from "react";
import { Sparkles } from "lucide-react";
import { firstPolish, polishFactor, polishGroup, polishOdds, polishPool } from "@/lib/growth/polish";
import { candidates } from "@/lib/growth/power";
import { evaluate } from "@/lib/growth/cost";
import { tuners, withSupply, type Refining } from "@/lib/growth/refine";
import { categories, slots, type Market, type Profile } from "@/lib/growth/types";
import { amount, NumberField, percent } from "./infusion";
import { Grade, num } from "./shared";
import { ToolTitle } from "./tool-title";
import s from "./planner.module.css";
import f from "./infusion.module.css";

const slotIds = [0,34,1,2,3,4,5,36,35,37,6,7,8,9,10,26];
const signed = (n: number | null) => n === null ? "미산정" : (n > 0 ? "+" : "") + amount(n);
type Props = { alone: boolean; profile?: Profile; market?: Market; initialSlot?: number; initialLine?: number;
  settings: Refining; update: (next: Refining) => void };

export function Polish({alone, profile, market, initialSlot, initialLine, settings, update}: Props) {
  const [id,setId] = useState(initialSlot ?? profile?.gear.find(g=>g.grade === "고대")?.id ?? 0);
  const [line,setLine] = useState(initialLine ?? 1);
  const [role,setRole] = useState(profile?.role ?? "dealer");
  const [price,setPrice] = useState("");
  const item = profile?.gear.find(g=>g.id===id);
  const group = polishGroup(id);
  const tuner = tuners.find(k=>k.startsWith(group))!;
  const stock = settings.stock[tuner] ?? 0;
  const support = role === "support";
  const pool = polishPool(id,line,support);
  const [idx,select] = useState(0);
  const [cut,setCut] = useState(5);
  const [existing,setExisting] = useState<string>();
  const [oldIndex,setOldIndex] = useState<number>();
  const [oldValue,setOldValue] = useState<number>();
  const [lock,setLock] = useState(true);
  const actual = item?.grade === "고대" || item?.grade === "에스더";
  const have = actual && item.polish >= line;
  const stored = have ? item.polished?.[line-1] : undefined;
  const lookup = pool.findIndex(o=>o.name.replace(/\s/g,"") === stored?.name);
  const found = pool[lookup];
  const rank = found && stored ? [...found.values,found.flash].indexOf(stored.value) : -1;
  const state = existing ?? (rank === 6 ? "flash" : have ? "normal" : "new");
  const opening = state === "new";
  const flashing = state === "flash";
  const oldId = oldIndex ?? lookup;
  const previous = pool[oldId];
  const oldStep = flashing ? 6 : oldValue ?? (rank >= 0 && rank < 6 ? rank : 0);
  const before = opening || !previous ? undefined :
    {name: previous.name, value: oldStep === 6 ? previous.flash : previous.values[oldStep]};
  const target = pool[idx];
  const minStep = flashing ? 6 : cut;
  const done = !opening && oldId === idx && oldStep >= minStep;
  const locked = !done && flashing && oldId === 0 && lock;
  const odds = polishOdds(target.chance, (6-minStep)/6, idx===0 || !lock, flashing, opening, stock);
  const fee = Number(price) || (group === "무기" ? 1000 : 300);
  const startFee = opening ? group === "무기" ? 15000 : 4500 : 0;
  const gold = startFee + odds.stones * fee;
  const delta = profile && (opening || before) ? polishFactor(profile,before) : () => null;
  const known = delta({name:target.name,value:target.flash});
  const gains = target.values.slice(minStep).map(value=>delta({name:target.name,value}) ?? 0);
  const mean = gains.reduce((a,b)=>a+b,0) / (gains.length || 1);
  const ceiling = delta({name:pool[0].name,value:pool[0].flash});
  const expected = known === null || (odds.success < 1 && ceiling === null) ? null :
    odds.ordinaryFinish * mean + (odds.success - odds.ordinaryFinish) * known + (1 - odds.success) * (ceiling ?? 0);
  const rows = profile && market ? candidates(profile).map(r=>evaluate(profile,market,r,false)) : [];
  const first = profile && opening ? firstPolish(profile,pool) : null;
  const base = rows.find(r=>r.kind==="polish" && r.index===id && r.to===line && actual);
  const best = rows.filter(r=>r.efficiency !== null).sort((a,b)=>a.efficiency! - b.efficiency!)[0];
  const unit = expected && expected > 0 ? gold / expected : null;
  const ready = actual && (opening ? item.polish + 1 === line : have);
  const active = !locked && !done;
  const special = line === 3 || line === 5;
  function reset() {
    select(0); setExisting(undefined); setOldIndex(undefined); setOldValue(undefined);
  }
  const values = (o: typeof target) => [...o.values,o.flash].map((x,i)=>
    <option key={i} value={i}>{i===6 ? "번뜩임 " : ""}+{x}{o.suffix}</option>);
  return <section className={s.quick + " " + f.root} aria-label="고대 연마">
    <div className={s.between}>
      <ToolTitle topic="polish" alone={alone}><Sparkles size={20}/>고대 연마</ToolTitle>
      {profile ? <b className={f.meta}>{profile.name} · {support ? "서포터" : "딜러"}</b> :
        <div className={s.segment}>
          <button aria-pressed={!support} onClick={()=>setRole("dealer")}>딜러</button>
          <button aria-pressed={support} onClick={()=>setRole("support")}>서포터</button>
        </div>}
    </div>
    <div className={f.body + " " + f.space}>
      <div className={f.inputs}>
        <div className={f.pair}>
          <label>부위<select aria-label="연마 부위" value={id} onChange={e=>{
            const next = +e.target.value;
            if (polishGroup(next) !== group) setPrice("");
            setId(next);reset();
          }}>{slotIds.map(k=><option key={k} value={k}>{slots[k]}</option>)}</select></label>
          <label>효과 위치<select aria-label="효과 위치" value={line} onChange={e=>{setLine(+e.target.value);reset();}}>
            {[1,2,3,4,5].map(n=><option key={n} value={n}>{n}번째 줄 · {n===3||n===5?"특수":"일반"}</option>)}
          </select></label>
        </div>
        <p className={f.meta}>{item && <>장착: <Grade name={item.grade} /> {item.polish}단계 · </>}
          {ready ? "현재 부위 기준" : "고대 장비 가정"}{special && " · " + pool[0].name + " 등장 가능"}</p>
        <div className={f.modes + " " + s.segment}>
          {["new","normal","flash"].map((v,i)=><button key={v} aria-pressed={state===v}
            onClick={()=>setExisting(v)}>{["첫 개방","효과 변환","번뜩임 유지"][i]}</button>)}
        </div>
        {!opening && <div className={f.pair}>
          <label>현재 효과<select value={oldId} onChange={e=>{setOldIndex(+e.target.value);setOldValue(0);}}>
            <option value={-1}>선택 안 함</option>
            {pool.map((o,i)=><option key={o.name} value={i}>{o.name}</option>)}
          </select></label>
          <label>현재 수치<select disabled={!previous || flashing} value={oldStep} onChange={e=>setOldValue(+e.target.value)}>
            {previous ? values(previous).slice(flashing ? 6 : 0, flashing ? 7 : 6) : <option>미입력</option>}
          </select></label>
        </div>}
        <div className={f.pair}>
          <label>목표 효과<select value={idx} onChange={e=>select(+e.target.value)}>
            {pool.map((o,i)=><option key={o.name} value={i}>{o.name} ({percent(o.chance)})</option>)}
          </select></label>
          <label>목표 최소 수치<select value={minStep} disabled={flashing} onChange={e=>setCut(+e.target.value)}>
            {values(target)}
          </select></label>
        </div>
        <div className={f.pair}>
          <NumberField label={"보유 " + tuner} value={stock ? String(stock) : ""} suffix="개"
            update={v=>update(withSupply(settings,tuner,"stock",Number(v)))} />
          <NumberField label="변환 1회 수수료" value={price} update={setPrice} suffix="G"
            hint={num(group === "무기" ? 1000 : 300)} />
        </div>
        <label className={s.owned}><input type="checkbox" checked={lock} onChange={e=>setLock(e.target.checked)}/>
          번뜩임 + {pool[0].name}에서 잠금 가정</label>
        <p className={f.meta}>최고 성능의 번뜩임은 다시 바꿀 수 없습니다. 잠금 대상은 등장률 5%인 효과로 가정합니다.</p>
      </div>
      <div className={f.results} aria-live="polite">
        <div className={f.verdict}>
          <strong>{done ? "이미 목표 달성" : locked ? "변환 불가 (잠금)" : num(gold)+" G 예상"}</strong>
          <span>{target.name} +{minStep===6 ? target.flash : target.values[minStep]}{target.suffix} 이상
            {active && (odds.success < 1 ? " · 목표 또는 잠금까지" : " · 목표 달성까지")}</span>
        </div>
        {active && <>
          <h3>성공 확률</h3>
          <dl>
            <div><dt>첫 시도</dt><dd>{percent(odds.first)}</dd></div>
            <div><dt>보유 조율석 내 달성</dt><dd>{percent(odds.within)}</dd></div>
            <div><dt>계속 시도 시 달성</dt><dd>{percent(odds.success)}</dd></div>
            {odds.success < 1 && <div><dt>다른 옵션으로 잠김</dt><dd>{percent(1-odds.success)}</dd></div>}
            <div><dt>평균 변환 횟수</dt><dd>{amount(odds.stones)}회</dd></div>
            {opening && <div><dt>해당 줄 개방 1회</dt><dd>{num(startFee)} G</dd></div>}
            <div><dt>변환 수수료 합계</dt><dd>{num(odds.stones * fee)} G</dd></div>
          </dl>
          <h3>옵션만 바꿨을 때 전투력 변화</h3>
          {first && first.coverage>0 && <dl>
            <div><dt>첫 개방 평균 상승 (계산 가능분)</dt><dd>{signed(first.knownGain)}</dd></div>
            <div><dt>계산 제외 효과 확률</dt><dd>{percent(1-first.coverage)}</dd></div>
          </dl>}
          {expected !== null ? <>
            <dl><div><dt>종료 시 평균 변화</dt><dd>{signed(expected)}</dd></div>
              {unit && <div><dt>1당 수수료</dt><dd>{num(unit)} G</dd></div>}</dl>
            {expected <= 0 ? <p className={f.warning}>현재 효과 유지가 유리합니다.</p> :
              best && unit && <p>{ready ? "" : "고대 가정 시 "}{best.name} {categories[best.kind]} 다음 단계({num(best.efficiency!)} G/점)보다
                {" "}{unit < best.efficiency! ? "수수료 기준 효율이 높습니다." : "수수료 기준 효율이 낮습니다."}</p>}
          </> : <p>{!profile ? "캐릭터 조회 후 전투력 추정 가능" : !opening && !before ?
            "현재 효과와 수치를 선택하세요." : "환산 근거가 부족해 평균 전투력을 표시하지 않습니다."}</p>}
          {base && opening && <p>장비 기본 능력치 상승은 별도로 {signed(base.gain)} 예상됩니다.</p>}
          <p>변환마다 조율석 1개가 듭니다. {opening && "해당 줄 개방에는 동일 장비 1개가 필요합니다. "}재료 가치와 이전 단계 비용, 아이템 레벨 상승은 제외합니다.</p>
        </>}
      </div>
    </div>
    <h3>{line}번째 줄 등장 효과</h3>
    <div className={f.distribution}>
      <table><thead><tr><th>종류</th><th>확률</th><th>일반 수치</th><th>번뜩임</th><th>전투력 변화<br/>평균 / 번뜩임</th></tr></thead>
        <tbody>{pool.map((o,i)=>{
          const avg = o.values.reduce((n,v)=>n+(delta({name:o.name,value:v}) ?? 0),0)/6;
          const peak = delta({name:o.name,value:o.flash});
          return <tr key={o.name} data-active={idx===i}>
            <td><button onClick={()=>select(i)}>{o.name}</button></td><td>{percent(o.chance)}</td>
            <td>{o.values[0]}~{o.values[5]}{o.suffix}</td><td>+{o.flash}{o.suffix}</td>
            <td>{peak===null ? "미산정" : signed(avg) + " / " + signed(peak)}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <p className={f.meta}>일반 수치는 5등분한 경계값 6개가 같은 확률로 나옵니다. 번뜩임은 5%로 뜨며 이후 유지됩니다.
      딜러는 극대화·숙련도, 서포터는 가호·성흔을 각각 합산합니다. 장비 정보가 부족하면 일부 효과는 미산정으로 표시합니다.</p>
    <div className={s.quickFoot + " " + f.space}>
      <a href="https://lostark.game.onstove.com/Probability/장비,%20장신구%20연마" target="_blank" rel="noreferrer">공식 연마 확률</a>
      <a href="https://lostark.game.onstove.com/GameGuide/Pages/연마" target="_blank" rel="noreferrer">연마 가이드</a>
      <a href="https://www.loavesting.com/calculator/t4" target="_blank" rel="noreferrer">변환 수수료 참고</a>
    </div>
  </section>;
}
