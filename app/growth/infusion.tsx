import { scoreModel } from "@/lib/growth/projection";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { CircleCheck, CircleHelp, RefreshCw, RotateCcw, WandSparkles } from "lucide-react";
import { accessories, compareInfusion, coresPerTry, effectName, grades, infusionCost, infusionTime, kinds, partOf, phaseStep,
  scrollName, scrolls, type Effect, type OptionRule, type Roll } from "@/lib/growth/infusion";
import { gradedText, optionsOf, valueRule, wantedLines } from "@/lib/growth/options";
import type { InfusionLink } from "@/lib/growth/infusion-link";
import { cores, withSupply, type Refining } from "@/lib/growth/refine";
import type { InfusionMarket } from "@/lib/growth/scroll-market";
import { isRelic, slots, type Profile } from "@/lib/growth/types";
import { conditionalGain, infusionPower } from "@/lib/growth/effect-power";
import { transmute, transmutePhase } from "@/lib/growth/transmute";
import { digits, Modal, ModelLink, num } from "./shared";
import { bare, phaseName } from "./words";
import { ToolTitle } from "./tool-title";
import { TransmuteTab } from "./transmute-tab";
import s from "./planner.module.css";
import f from "./infusion.module.css";

const phases = Array.from({ length: 12 }, (_, i) => i);
const modes = ["위상 + 옵션", "위상만", "옵션만"] as const;
const gold = (value: number | null) => value === null ? "시세 없음" : num(value) + " G";
export const amount = (v: number) => v.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
export const percent = (v: number) => {
  if (v > 0 && v < .000001) return "< 0.0001%";
  if (v > .99995 && v < 1) return "> 99.99%";
  return (100 * v).toLocaleString("ko-KR", { maximumFractionDigits: v < .01 ? 5 : 2 }) + "%";
};
const time = (dt?: string | null) => dt ? new Date(dt).toLocaleTimeString("ko-KR", {
  timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false
}) : "미수신";
const icon = (id: number) => "https://cdn-lostark.game.onstove.com/efui_iconatlas/use/use_15_" + id + ".png";
const none = {kind: -1, grade: 0};
const points = (gain: number) => (gain > 0 ? "+" : "") + amount(gain);
function unitCost(cost:number|null,gain:number|null) {
  return cost!==null && gain!==null && gain>0 ? cost/gain : null;
}

function CompareCost({name,gain,cost}: {name:string;gain:number|null;cost:number|null}) {
  const unit=unitCost(cost,gain);
  return <div><dt>{name}</dt><dd className={gain!==null && gain<0 ? f.warning : ""}>
    {gain!==null && points(gain)+" · "}{gold(cost)}
    {unit!==null && <small className={f.unit}>{num(unit)} G/점</small>}
  </dd></div>;
}

export function NumberField({ label, suffix, value, update, hint, max = 999999999 }: {
  label: string; suffix: string; value: string; update: (v: string) => void; hint?: string; max?: number;
}) {
  return <label>{label}<span className={f.field}>
    <input aria-label={label} inputMode="numeric" placeholder={hint ?? "0"} value={value ? num(+value) : ""}
      onChange={e => {
        const raw = digits(e.target.value);
        update(raw === "" ? "" : String(Math.min(max, Number(raw))));
      }} />
    <span>{suffix}</span>
  </span></label>;
}

function Options({ title, effects, support, set, exact }: {
  title: string; effects: Effect[]; support: boolean; set: (next: Effect[]) => void; exact?: boolean;
}) {
  return <div className={f.lines}>
    {effects.map((effect, i) => {
      function update(part: Partial<Effect>) {
        set(effects.map((line, j) => j === i ? { ...line, ...part } : line));
      }
      return <div key={i}>
        <span>{i + 1}</span>
        <select aria-label={title + " " + (i+1) + "줄 종류"} value={effect.kind}
          onChange={e => update({kind: +e.target.value})}>
          {(!exact || effect.kind < 0) && <option value={-1} disabled={exact}>{exact ? "종류 선택" : "상관없음"}</option>}
          {!exact && <option value={7}>스킬 위력 또는 피해</option>}
          {kinds.map((k, j) => <option key={k} value={j}>{effectName(j, support)}</option>)}
        </select>
        <select aria-label={title + " " + (i+1) + "줄 등급"} disabled={!exact && effect.kind < 0}
          value={!exact && effect.kind < 0 ? -1 : effect.grade} data-grade={effect.kind < 0 ? -1 : effect.grade}
          onChange={e => update({grade: +e.target.value})}>
          {(exact ? effect.grade<0 : effect.kind<0) && <option value={-1} disabled={exact}>{exact?"등급 선택":"무관"}</option>}
          {grades.map((g,j) => <option key={g} value={j}>
            {exact || j === 4 ? g : j === 0 ? "모든 등급" : g + " 이상"}
          </option>).reverse()}
        </select>
      </div>;
    })}
  </div>;
}

function EffectLabels({ effects, support }: { effects: Effect[]; support: boolean }) {
  return <div className={f.labels}>{effects.map((e,i) =>
    <span key={i}>{effectName(e.kind, support)} <b data-grade={e.grade}>{grades[e.grade]}</b></span>)}</div>;
}

function Transmute({ targets, support, relic, phase, xp, retry, stock, change, rate, setRate, power, rule }: {
  rule?: OptionRule;
  targets: Effect[]; support: boolean; relic: boolean; phase: number; xp: number;
  retry: number | null; stock: string; change: (v:string)=>void; rate: string; setRate: (v:string)=>void;
  power: ReturnType<typeof infusionPower>;
}) {
  const [remaining,setRemaining] = useState(3);
  const [limit,setLimit] = useState(0);
  const [draft,setDraft] = useState<Effect[]>(()=>Array.from({length:3},()=>({kind:-1,grade:-1})));
  const complete = draft.every(e=>e.kind >= 0 && e.grade >= 0);
  const price = Number(rate) || null;
  const shop = price && retry !== null ? limit : 0;
  const decision = complete && targets.length ? transmute(draft,targets,remaining,+stock,shop,price,relic,retry,rule) : null;
  const best = decision && transmute(draft,targets,remaining,+stock,shop,price,relic,null,rule);
  const gain = power && complete ? power({phase:Math.max(1,phase),effects:draft}) : null;
  const move = decision?.move;
  const title = !targets.length ? "목표 옵션을 먼저 선택하세요" :
    retry===0 ? "저장한 옵션으로 이미 충족" : !decision ? "저장 전 세 줄을 입력하세요" :
    move ? (move.line+1) + "줄 " + (move.field === "kind" ? "종류" : "등급") + " 변성" :
    decision.probability === 1 ? "목표 옵션 충족" :
    !remaining ? "남은 변성 없음" : !decision.budget ? "사용할 제어기 없음" :
    best?.probability ? "제어기 구매보다 재주입 유리" : "남은 횟수로 목표 달성 불가";
  return <section aria-label="저장 전 마력 변성" className={f.subtool} id="pending-roll">
    <h2><Image unoptimized src={icon(relic ? 236 : 237)} alt="" width={26} height={26}/>저장 전 마력 변성</h2>
    <p className={f.meta}>새 주입은 세 줄을 전부 다시 뽑습니다. 저장 전에는 한 줄의 종류 또는 등급만 바꿀 수 있고, 저장하면 남은 변성 기회는 사라집니다.</p>
    <div className={f.body + " " + f.space}>
      <div className={f.inputs}>
        <h3>방금 나온 세 줄</h3>
        <Options title="저장 전" exact effects={draft} support={support} set={setDraft}/>
        <div className={f.pair}>
          <NumberField label="보유 제어기" suffix="개" value={stock} update={change}/>
          <label>남은 변성<select value={remaining} onChange={e=>setRemaining(+e.target.value)}>
            {[3,2,1,0].map(n=><option value={n} key={n}>{n}회</option>)}
          </select></label>
        </div>
        <div className={f.pair}>
          <label>이번 주 추가 구매<select value={limit} onChange={e=>setLimit(+e.target.value)}>
            {[0,1,2,3].map(n=><option value={n} key={n}>{n ? "최대 "+n+"개" : "보유분만 사용"}</option>)}
          </select></label>
          <NumberField label="95크리스탈 가격" value={rate} update={setRate} suffix="G" hint="화폐 거래소" />
        </div>
        <p className={f.meta}>{relic ? "보구 100" : "장신구 35"}크리스탈/개 · 원정대당 주 3개 한도
          {price ? " · 약 "+num((relic ? 100 : 35)*price/95)+" G/개" : ""}</p>
        {limit>0 && !shop && <p className={f.warning}>{!price ? "크리스탈 가격" : "마력핵 가격"} 입력 전에는 보유분만 계산합니다.</p>}
      </div>
      <div className={f.results} aria-live="polite">
        <div className={f.verdict}><strong>{title}</strong>
          <span>{rule ? gradedText(wantedLines(targets)) + " 이상" : "옵션 목표 · " + (targets.map(t=>(t.kind===7?"위력 또는 피해":effectName(t.kind,support))+" "+grades[t.grade]+" 이상").join(" / ") || "미선택")}</span>
        </div>
        {gain !== null && <p>지금 세 줄을 저장할 때 예상 전투력 {points(gain)}{gain<0 && " · 현재 저장 효과 유지 권장"}</p>}
        {decision && best && retry!==0 && <>
          <h3>이번 주입에서 달성할 확률</h3>
          <dl>
            <div><dt>성공률 우선</dt><dd>{percent(best.probability)}</dd></div>
            <div><dt>비용 우선</dt><dd>{percent(decision.probability)}</dd></div>
            <div><dt>평균 제어기 소모</dt><dd>{amount(decision.used)}개</dd></div>
            <div><dt>추가 구매 환산액</dt><dd>{gold(decision.cost)}</dd></div>
            {decision.budget>0 && phase>0 && phase<11 && <div>
              <dt>{decision.budget}회 모두 사용 시 위상 상승</dt>
              <dd>{percent(transmutePhase(phase,xp,decision.budget))}</dd>
            </div>}
          </dl>
          {retry!==null && <><h3>목표 옵션까지 남은 기대 비용</h3>
            <dl>
              <div><dt>바로 재주입</dt><dd>{gold(retry)}</dd></div>
              <div><dt>추천 변성 후 실패 시 재주입</dt><dd>{gold(decision.total)}</dd></div>
            </dl></>}
          {move && <p>다른 다섯 칸은 그대로입니다. 변성 결과를 입력하고 남은 횟수와 보유량을 줄이면 다음 선택이 바뀝니다.</p>}
        </>}
        <p>이미 쓴 주입비는 뺍니다. 보유 제어기는 0 G, 구매분은 크리스탈 가격만 골드로 환산합니다. 실패 뒤에는 변성 없이 다시 주입하는 기준이며 위상·주문서는 비용에서 제외합니다.</p>
      </div>
    </div>
    <div className={s.quickFoot}>
      <a href="https://lostark.game.onstove.com/News/Notice/Views/13625" target="_blank" rel="noreferrer">제어기 가격과 주간 제한</a>
      <a href="https://lostark.game.onstove.com/GameGuide/Pages/마력%20주입" target="_blank" rel="noreferrer">마력 변성 가이드</a>
    </div>
  </section>;
}

function Info({ close }: { close: () => void }) {
  return <Modal title="마력 주입 계산 기준" size="wide" onClose={close}>
    <div className={s.basis}>
      <h3>보유분을 먼저 쓰는 경우</h3>
      <p>한 번에 마력핵 10개와 장신구 1,000 G 또는 보구 3,000 G가 듭니다. 보유분은 구매 비용을 0으로 보고 판매 가치는 제외합니다. 매 시도에 도달할 확률을 반영해 부족한 수량만 시세로 더합니다.</p>
      <p>보유분 소진 후 구매는 보유 마력핵으로 가능한 횟수까지만 주입하고, 목표에 못 미치면 같은 가격에 주문서를 사는 경우입니다. 주문서를 사용하면 저장된 세 줄과 위상이 교체되고 위상 경험치는 초기화됩니다.</p>
      <h3>성공 기준</h3>
      <p>줄마다 종류와 등급, 위상 즉시 상승이 독립이라고 가정합니다. 중복 옵션은 허용하되 한 줄은 한 조건에만 씁니다. 옵션은 순서와 무관하며, 선택한 등급 이상이면 성공입니다.</p>
      <p>목표 옵션이 나오면 저장하고, 이후에는 덮어쓰지 않고 남은 위상만 올립니다. 장비창의 전투력 합계 기준은 종류가 달라도 같은 가치 이상이면 성공입니다. 지정 옵션 기준은 선택한 종류와 최소 등급을 모두 만족해야 합니다. 변성은 아직 저장하지 않은 세 줄에서만 따로 계산합니다.</p>
      <p>장비 정보가 확인되면 딜러와 서포터 모두 같은 위상에서 옵션 교체 전후의 전투력을 비교합니다. 옵션 수치는 공개 장비 데이터와 로아베스팅 1위상 표 기준입니다. 단계당 기초 수치의 15%를 더하고 표시 단위로 버리므로 실제 전투력과 조금 다를 수 있습니다.</p>
      <p>위상 경험치는 직접 입력하지 않으면 0입니다. 옵션이 없는 장비는 첫 주입으로 위상 1이 된다고 가정합니다. 이미 목표인 경우에는 비용이 들지 않습니다.</p>
      <h3>주문서와 시세</h3>
      <p>주문서는 1등급부터 차례로 위상 9 · 8 · 7 · 5 · 3 · 1이고, 목걸이·귀걸이·반지의 효과가 같습니다. 4·6등급은 공개된 주문서 화면으로, 나머지는 전투정보실 캐릭터 19,689명의 장신구에서 같은 조합을 세어 확인했습니다. 효과를 직접 고치면 게임에서 확인한 경우에만 구매를 비교합니다.</p>
      <div className={s.sources}>
        <a href="https://lostark.game.onstove.com/Probability/마력%20주입" target="_blank" rel="noreferrer">공식 확률표</a>
        <a href="https://cdn-lostark.game.onstove.com/uploadfiles/notice/2026/88d90838b6314903858c15acd62b3a98.png" target="_blank" rel="noreferrer">주입 비용</a>
        <a href="https://cdn-lostark.game.onstove.com/uploadfiles/notice/2026/dd596d83d5b3444188ecbda477794d39.png" target="_blank" rel="noreferrer">4등급 주문서</a>
        <a href="https://www.inven.co.kr/webzine/news/?news=324917&site=lostark" target="_blank" rel="noreferrer">6등급 주문서</a>
      </div>
    </div>
  </Modal>;
}

export function Infusion({ alone, profile, initial, settings, update, active, rolling, setRolling }: {
  alone: boolean; profile?: Profile; initial?: InfusionLink; active: boolean;
  /** Shows which cell to transmute instead of what infusions cost. */
  rolling: boolean; setRolling: (next: boolean) => void;
  settings: Refining; update: (next: Refining) => void;
}) {
  const initialSlot = initial?.slot, initialPhase = initial?.phase, lines = initial?.lines;
  const hasLines = !!lines?.length;
  const [market, setMarket] = useState<InfusionMarket>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState(false);
  const [slot, setSlot] = useState(() => initialSlot ?? profile?.gear.filter(g => g.id >= 6 && g.id <= 10)
    .sort((a,b) => a.phase - b.phase)[0]?.id ?? 6);
  const [tier, setTier] = useState(() => !initialPhase ? 4 :
    Math.max(1, scrolls.filter(s => s.phase >= initialPhase).length));
  const [xp, setXp] = useState("");
  const [from, setFrom] = useState<number>();
  const [scrollOverride, setScrollOverride] = useState("");
  const [mode, setMode] = useState(() => !initialPhase ? 0 : !hasLines ? 1 :
    profile?.gear.find(g => g.id === initialSlot)?.phase === initialPhase ? 2 : 0);
  const [byValue, setByValue] = useState(hasLines);
  const [custom, setCustom] = useState<Roll | undefined>(() =>
    initialPhase ? { phase: initialPhase, effects: hasLines ? [...lines, none, none].slice(0, 3) : scrolls[tier - 1].effects } : undefined);
  const [edited, setEdited] = useState<Roll>();
  const [checked, setChecked] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [controllers, setControllers] = useState(["",""]);
  const [crystals, setCrystals] = useState("");
  const [pending, setPending] = useState(false);
  const relic = isRelic(slot);
  const canBuy = slot >= 6 && slot <= 10;
  const charge = relic ? 3000 : 1000;
  const material = cores[Number(relic)];
  const owned = settings.stock[material] ?? 0;
  const support = profile?.role === "support";
  const gear = profile?.gear.find(g => g.id === slot);
  const phase = from ?? gear?.phase ?? 1;
  const maxXp = phase === 11 ? 0 : phaseStep(phase).needed;
  const part = partOf(slot);
  const scroll = edited ?? scrolls[tier - 1];
  const known = !edited;
  const target = useMemo(()=>custom ?? (canBuy ? scroll : {
    phase: Math.min(11,phase+1), effects: [{kind:0,grade:4},none,none]
  }),[canBuy,custom,scroll,phase]);
  const quote = relic ? market?.relicCore : market?.core;
  const core = settings.prices[material] ?? quote ?? null;
  const price = !canBuy ? null : scrollOverride ? Number(scrollOverride) || null : market?.prices[scrollName(part, tier)] ?? null;
  const currentEffects = from === undefined ? gear?.effects : undefined;
  const goal = useMemo(()=>target.effects.filter(e=>e.kind >= 0),[target]);
  const canCompare = mode !== 1 && goal.length > 0;
  const options = hasLines && slot === initialSlot && profile ? optionsOf(profile, slot) : null;
  const rule = useMemo(() => byValue && canCompare && options ? valueRule(options, goal) : undefined,
    [byValue, canCompare, options, goal]);
  const comparison = useMemo(() => {
    const effects = mode === 1 ? [] : target.effects.filter(e => e.kind >= 0);
    return compareInfusion({phase, effects: currentEffects ?? []},
      {phase: mode === 2 ? 0 : target.phase, effects}, scroll, checked || known, owned,
      core, price, Number(xp), charge, rule);
  }, [phase, currentEffects, mode, target, scroll, checked, known, owned, core, price, xp, charge, rule]);
  const c = comparison;
  const achieved = c.tries === 0;
  const noGoal = mode === 2 && target.effects.every(e => e.kind < 0);
  const power = useMemo(()=>profile && phase === gear?.phase ? infusionPower(profile, slot) : null,
    [profile,slot,phase,gear?.phase]);
  const nextLevel = Math.min(11, phase + 1);
  const simple = infusionTime(phase, nextLevel, Number(xp), 1, true);
  const nextCost = infusionCost(simple, owned, core, null, charge).direct;
  const optionCost = infusionCost(infusionTime(phase,phase,0,c.chance,c.saved), owned, core, null, charge).direct;
  const outcome = useMemo(()=>power && canCompare && !c.saved ? conditionalGain(power,phase,goal,rule) : null,
    [power,canCompare,c.saved,phase,goal,rule]);
  const optionGain = outcome?.gain ?? null;
  const phaseGain = power && currentEffects && phase < 11 ? power({phase:nextLevel,effects:currentEffects}) : null;
  const scrollGain = power && canBuy && (checked || known) ? power(scroll) : null;
  const controllerIndex = Number(relic);
  const negativeScroll = scrollGain !== null && scrollGain < 0;
  const unitPhase = unitCost(nextCost,phaseGain);
  const unitOption = unitCost(optionCost,optionGain);
  const unitScroll = c.block ? null : unitCost(price,scrollGain);
  const directBest = Math.min(unitPhase ?? Infinity, unitOption ?? Infinity);
  const priority = noGoal ? "목표 옵션 선택 필요" : c.saved && canCompare ? "저장한 옵션 유지" :
    phase === 11 && !canCompare ? "최대 위상 달성" :
    unitPhase !== null && unitOption !== null ?
      (unitPhase <= unitOption ? "직접 주입 · 위상 우선" : "직접 주입 · 옵션 우선") :
      optionGain !== null && optionGain <= 0 ? "현재 옵션 유지 권장" :
      !canCompare ? "위상 성장 우선" : phase===11 ? "위상 완료 · 옵션만 비교" : "주입 중 목표 옵션 확인";
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/growth/infusion", { signal: controller.signal, cache: refresh ? "reload" : "default" })
      .then(async res => {
        if (!res.ok) throw new Error();
        const json = await res.json() as InfusionMarket;
        if (!controller.signal.aborted) setMarket(json);
      })
      .catch(() => { if (!controller.signal.aborted) setMarket(undefined); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);

  function switchScroll(next: number) {
    setTier(next); setScrollOverride(""); setEdited(undefined); setChecked(false); setEditOpen(false);
  }
  function switchSlot(next: number) {
    if (next === slot) return;
    setSlot(next); setFrom(undefined); setXp(""); setByValue(false);
    if (partOf(next) !== part || (next <= 10) !== canBuy) switchScroll(tier);
  }
  const headline = noGoal ? "목표 옵션을 골라 주세요" : achieved ? "이미 목표 달성" :
    !canBuy ? "직접 주입 비용" : c.block ? c.block : loading ? "시세 조회 중" : !c.winner ? "가격 입력 필요" :
    c.difference === 0 ? "비용 같음" : c.winner.name + " 유리";

  const tabs = <div className={s.segment + " " + f.tabs} role="group" aria-label="마력 주입 메뉴">
    <button aria-pressed={!rolling} onClick={() => setRolling(false)}>주입 비용</button>
    <button aria-pressed={rolling} onClick={() => setRolling(true)}>변성 추천</button>
  </div>;
  if (rolling) return <section className={f.root + " " + f.rolling} aria-label="마력 변성 추천">
    <div className={f.top}><ToolTitle topic="infuse" alone={alone}><WandSparkles size={21} />마력 주입 · 변성</ToolTitle>{tabs}</div>
    <TransmuteTab profile={profile} active={active} />
  </section>;
  return <section className={s.quick + " " + f.root} aria-label="장신구 마력 주입 비교">
    <div className={s.between}>
      <div className={f.top}><ToolTitle topic="infuse" alone={alone}><WandSparkles size={21} />마력 주입 · 변성</ToolTitle>{tabs}</div>
      <div className={f.actions}>
        <button className={s.icon} title="시세 새로고침" aria-label="시세 새로고침" disabled={loading}
          onClick={() => { setLoading(true); setRefresh(n => n+1); }}><RefreshCw size={17} /></button>
        <button className={s.icon} title="마력 주입 계산 기준" aria-label="마력 주입 계산 기준"
          onClick={() => setInfo(true)}><CircleHelp size={19} /></button>
      </div>
    </div>
    <div className={f.slots}>
      {(profile ? [6,7,8,9,10,26,35,37] : [6,7,9,26,35,37]).map(id => {
        const item = profile?.gear.find(g => g.id === id);
        return <button key={id} aria-pressed={id === slot} onClick={() => switchSlot(id)}>
          {item?.icon && <Image unoptimized alt="" src={item.icon} width={30} height={30} className={s.graded} data-grade={item.grade} />}
          <span>{profile || id>10 ? slots[id] : partOf(id)}{item && <small>{phaseName(item.phase)}</small>}</span>
        </button>;
      })}
    </div>
    {gear && from === undefined && <div className={f.equipped}>
      <b>{profile?.name} · {slots[slot]}</b>
      {currentEffects ? <EffectLabels effects={currentEffects} support={support} /> :
        <span>{phase ? "옵션 판독 불가 · 기존 효과 제외" : bare}</span>}
    </div>}
    <div className={f.body}>
      <div className={f.inputs}>
        <div className={f.pair}>
          <label>현재 위상
            <select value={phase} onChange={e => {
              setFrom(+e.target.value === gear?.phase ? undefined : +e.target.value);
              setXp("");
            }}>{phases.map(n => <option value={n} key={n}>{n ? n + "단계" : bare}{gear?.phase === n && " (장착)"}</option>)}</select>
          </label>
          {maxXp > 0 ? <NumberField label="현재 위상 경험치" suffix={"/ " + num(maxXp)} value={xp} max={maxXp - 1} update={setXp} /> :
            <label>현재 위상 경험치<input disabled value={phase ? "최대 위상" : bare} /></label>}
        </div>
        <div className={f.pair}>
          <NumberField label={"보유 " + material} suffix="개" value={owned ? String(owned) : ""}
            update={v => update(withSupply(settings,material,"stock",Number(v)))} />
          <NumberField label="마력핵 개당 가격" suffix="G" value={settings.prices[material]?.toString() ?? ""}
            update={v => update(withSupply(settings,material,"prices",Number(v)))}
            hint={quote ? num(quote) : loading ? "조회 중" : "가격 입력"} />
        </div>
        {canBuy && <><div className={f.pair}>
          <label>{part} 주문서
            <select value={tier} onChange={e => switchScroll(+e.target.value)}>
              {scrolls.map((_,i) => {
                const v = market?.prices[scrollName(part, i+1)];
                return <option key={i} value={i+1}>{i+1}등급{v ? " · " + num(v) + " G" : ""}</option>;
              })}
            </select>
          </label>
          <NumberField label="주문서 구매가" suffix="G" value={scrollOverride} update={setScrollOverride}
            hint={market?.prices[scrollName(part, tier)] ? num(market.prices[scrollName(part, tier)]) : loading ? "조회 중" : "가격 입력"} />
        </div>
        <div className={f.scroll}>
          <div className={s.between}>
            <span><Image unoptimized alt="" src={icon(164 + accessories.indexOf(part) * 6 + tier - 1)} width={26} height={26} />
              위상 {scroll.phase}단계{edited && " · 직접 설정"}</span>
            <button aria-expanded={editOpen} onClick={() => setEditOpen(!editOpen)}>{editOpen ? "접기" : "효과 수정"}</button>
          </div>
          {editOpen ? <>
            <label>주문서 위상<select value={scroll.phase} onChange={e => {
              setEdited({...scroll, phase: +e.target.value}); setChecked(false);
            }}>{phases.slice(1).map(n => <option key={n} value={n}>{n}단계</option>)}</select></label>
            <Options title="주문서" exact effects={scroll.effects} support={support}
              set={effects => { setEdited({...scroll, effects}); setChecked(false); }} />
          </> : <EffectLabels effects={scroll.effects} support={support} />}
          {!known && <label className={s.owned}>
            <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
            게임에서 주문서 위상과 옵션을 확인했어요
          </label>}
        </div></>}
        <div className={s.between}>
          <h3>비교 목표</h3>
          {canBuy && <button className={f.restore} onClick={() => { setCustom(undefined); setMode(0); setByValue(false); }}>
            <RotateCcw size={14} />주문서와 동일하게
          </button>}
        </div>
        <div className={s.segment + " " + f.modes}>
          {modes.map((text,i) => <button key={text} aria-pressed={mode === i} onClick={() => setMode(i)}>{text}</button>)}
        </div>
        {mode !== 2 && <label className={f.goalPhase}>목표 위상
          <select value={target.phase} onChange={e => setCustom({...target, phase: +e.target.value})}>
            {phases.slice(1).map(n => <option key={n} value={n}>{n}단계 이상</option>)}
          </select>
        </label>}
        {mode !== 1 && options && <div className={s.segment + " " + f.modes} role="group" aria-label="옵션 성공 기준">
          <button aria-pressed={byValue} onClick={() => { setByValue(true); setCustom({...target, effects: [...lines!, none, none].slice(0, 3)}); }}>장비창 기준</button>
          <button aria-pressed={!byValue} onClick={() => setByValue(false)}>지정 옵션만</button>
        </div>}
        {rule ? <p className={f.meta}>{gradedText(wantedLines(goal))} · 위상 {options!.phase}에서 세 줄의 전투력 합계가 같거나 높으면 성공</p>
          : mode !== 1 && <Options title="목표" support={support} effects={target.effects}
            set={effects => { setByValue(false); setCustom({...target, effects}); }} />}
        {byValue && canCompare && !rule && <p className={f.warning}>장비 정보를 확인할 수 없어 지정한 종류와 등급만 비교합니다.</p>}
        <div className={f.presets}>
          <button onClick={() => { setByValue(false); setMode(2); setCustom({...target, effects: [{kind:0,grade:4},none,none]}); }}>위력 최상급 1줄</button>
          <button onClick={() => { setByValue(false); setMode(2); setCustom({...target, effects: [{kind:7,grade:3},{kind:7,grade:3},none]}); }}>위력 또는 피해 상급 이상 2줄</button>
        </div>
        <button className={s.primary} aria-expanded={pending} onClick={()=>{
          setPending(!pending);
          if (!pending) requestAnimationFrame(()=>document.getElementById("pending-roll")?.scrollIntoView({block:"start"}));
        }}>
          <WandSparkles size={17}/>{pending ? "변성 비용 접기" : "저장 전 변성 비용 비교"}
        </button>
      </div>

      <div className={f.results} aria-live="polite">
        <div className={f.verdict}>
          <strong>{negativeScroll && !achieved && c.winner?.name.includes("구매") ? "구매 시 전투력 하락 주의" : headline}</strong>
          {!noGoal && <span>{modes[mode]} · {mode === 1 ? "옵션 무관" : rule ? "장비창 전투력 합계 이상" : "종류 일치, 선택 등급 이상"} · 변성 제외</span>}
          {!negativeScroll && !noGoal && !achieved && c.winner && !!c.difference && !loading &&
            <span>다음으로 저렴한 방법보다 평균 {num(c.difference)} G 절약</span>}
          {achieved && !noGoal && <span>추가 비용 0 G</span>}
        </div>
        {!noGoal && !achieved && <>
          <div className={f.comparison}>
            <div data-win={c.winner?.name === "직접 주입"}>
              <span>직접 주입 기댓값</span><b>{gold(c.direct)}</b>
            </div>
            {canBuy && <div data-win={!negativeScroll && c.winner?.name === "주문서 구매"}>
              <span>{tier}등급 주문서</span><b>{price ? gold(price) : "가격 입력"}</b>
            </div>}
            {c.hybrid !== null && <div data-win={!negativeScroll && c.winner?.name === "보유분 소진 후 구매"}>
              <span>보유분 쓴 뒤 구매</span><b>{gold(c.hybrid)}</b>
            </div>}
          </div>
          {canBuy && c.block && <p className={f.warning}>{!checked && !known ? "확인 전에는 구매 추천을 보류합니다." :
            "현재 위상을 유지하면서 목표를 충족하는 주문서만 비교합니다."}</p>}
          {canBuy && !c.block && !c.winner && !loading && <p className={f.warning}>누락된 시세에 양수 가격을 입력해 주세요.</p>}
          {c.hybrid !== null && <p>최대 {num(c.full)}회 주입 후 실패하면 주문서를 구매합니다.
            {!c.saved && phase + c.full > scroll.phase && " 구매 시 그동안 오른 위상이 낮아질 수 있습니다."}</p>}
          <h3>직접 주입 평균 소모</h3>
          <dl>
            {mode !== 1 && <div><dt>1회 옵션 성공률</dt><dd>{c.saved ? "이미 충족" : percent(c.chance)}</dd></div>}
            <div><dt>평균 주입 횟수</dt><dd>{amount(c.tries)}회</dd></div>
            <div><dt>주입 수수료</dt><dd>{gold(c.fees)}</dd></div>
            <div><dt>필요 마력핵</dt><dd>{amount(c.tries * coresPerTry)}개</dd></div>
            <div><dt>추가 구매량</dt><dd>{amount(c.missing)}개</dd></div>
            <div><dt>추가 구매비</dt><dd>{gold(c.purchase)}</dd></div>
            <div><dt>보유분으로 뜰 확률</dt><dd>{percent(c.success)}</dd></div>
          </dl>
          {canBuy && !c.block && (c.direct !== null || c.breakEven !== null) && <><h3>주입 vs 주문서 손익분기점</h3>
            <dl>
              {c.direct !== null && <div><dt>주문서 가격</dt><dd>{gold(c.direct)}</dd></div>}
              {c.breakEven !== null && <div><dt>마력핵 1개</dt><dd>{amount(c.breakEven)} G</dd></div>}
              {c.requiredStock !== null && <div><dt>직접 주입이 더 싼 보유량</dt><dd>{num(c.requiredStock)}개 이상</dd></div>}
            </dl>
            {price && price > 0 && price < c.fees ? <p>마력핵을 전부 보유해도 평균 주입 수수료가 주문서보다 비쌉니다.</p>
              : c.breakEven !== null ? <p>보유량이 같다면 마력핵 단가가 손익분기점보다 낮을 때 직접 주입이 더 쌉니다.</p> : null}
          </>}
        </>}
        {achieved && !noGoal && <p><CircleCheck size={16} /> 현재 설정으로 추가 주입이나 주문서 구매가 필요 없습니다.</p>}
        <p>주입 1회당 {relic ? "보구" : "장신구"} 마력핵 10개 + {num(charge)} G · 변성 별도</p>
        <p>보유 마력핵은 0 G로 계산합니다. {canBuy ? "주문서를 쓰면 기존 옵션과 위상이 바뀌고 경험치가 초기화됩니다." : "이 부위는 주문서 비교 대상이 아닙니다."}</p>
      </div>
    </div>
    {pending && <Transmute key={slot} targets={canCompare ? goal : []} rule={rule} support={support} relic={relic}
      phase={phase} xp={+xp} retry={optionCost} stock={controllers[controllerIndex]}
      change={v=>setControllers(controllers.map((n,i)=>i===controllerIndex?v:n))}
      rate={crystals} setRate={setCrystals} power={power} />}
    <section className={f.subtool} aria-label="마력 성장 우선순위">
      <h2>위상 vs 옵션, 뭐부터 올릴까?</h2>
      <div className={f.body + " " + f.space}>
        <div className={f.verdict}>
          <strong>{priority}</strong>
          {!achieved && !noGoal && unitScroll!==null && Number.isFinite(directBest) && unitScroll < directBest &&
            <p><b>{tier}등급 주문서가 1점당 {num(directBest-unitScroll)} G 더 저렴합니다.</b></p>}
          <p>위상 11까지는 주입할 때 세 줄을 새로 뽑으면서 위상 경험치도 얻습니다. 원하는 세 줄은 저장한 뒤, 다음 주입 결과를 저장하지 않으면 기존 옵션을 유지하며 위상을 올릴 수 있습니다.</p>
          {canCompare && !c.saved && mode===0 && target.phase > phase &&
            <p>변성 없이 위상 {target.phase}에 도달할 때까지 목표 옵션이 한 번이라도 나올 확률은 <b>{percent(c.byPhase)}</b>입니다.</p>}
        </div>
        <div className={f.results}>
          <dl>
            {phase<11 && <CompareCost name={phaseName(phase)+" → "+(phase ? nextLevel+" · 기존 옵션 유지" : phaseName(nextLevel))} gain={phaseGain} cost={nextCost}/>}
            {canCompare && !c.saved && <CompareCost name="옵션 목표 · 재주입" gain={optionGain} cost={optionCost}/>}
            {outcome && <div><dt>목표 달성 후에도 하락할 확률</dt><dd className={outcome.loss > .5 ? f.warning : ""}>{percent(outcome.loss)}</dd></div>}
            {scrollGain!==null && <CompareCost name={tier+"등급 주문서"+(c.block?" · 목표 제외":" 적용")} gain={scrollGain} cost={price}/>}
          </dl>
          <p>{power ? "전투력 추정치 · 비용은 각 목표에 따로 도달할 때의 기댓값입니다. 합산하지 않습니다." :
            "캐릭터의 실제 위상과 저장 옵션이 확인되면 전투력 변화를 함께 표시합니다."}</p>
          {outcome && <p>옵션은 같은 위상에서 조건을 충족한 세 줄 전체의 확률 가중 평균입니다. 옵션이 없으면 위상 1로 봅니다. 부가적인 위상 상승은 옵션 점수에서 제외합니다.</p>}
        </div>
      </div>
    </section>
    <div className={s.quickFoot}>
      <a href="https://lostark.game.onstove.com/Probability/마력%20주입" target="_blank" rel="noreferrer">공식 확률표</a>
      {support && profile && !scoreModel(profile) && <ModelLink/>}
      <a href="https://www.loavesting.com/calculator/t4" target="_blank" rel="noreferrer">위상별 옵션 참고</a>
      <span>공식 거래소(KST) · 마력핵 {time(market?.coreAt)} · 주문서 {time(market?.updated)}</span>
    </div>
    {info && <Info close={() => setInfo(false)} />}
  </section>;
}
