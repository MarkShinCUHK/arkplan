import { useState } from "react";
import { ExternalLink, Flag, Gift, Swords, Target, TrendingUp, Wallet, X } from "lucide-react";
import { difficulties, entries, entrySource, nextGoals, raids, rewardRule, rewards, rewardSources, rewardStep, rewardSteps } from "@/lib/growth/thresholds";
import { digits, Modal, num, power } from "./shared";
import s from "./planner.module.css";

const modes = { budget: "골드 예산", target: "목표 전투력", gain: "상승량" };
type Mode = keyof typeof modes;
export type Goal = { mode: Mode; budget: string; target: string; gain: string };
export const initialGoal: Goal = { mode: "budget", budget: "", target: "", gain: "" };
type Controls = { goal: Goal; change: (next: Goal) => void; disabled?: boolean };

export function belowCurrent(goal: Goal, current?: number) {
  return current !== undefined && goal.mode === "target" && !!goal.target && Number(goal.target) < current;
}

export function GoalModes({ goal, change, disabled }: Controls) {
  return <div className={s.segment + " " + s.goalModes} role="group" aria-label="계산 방식">
    {(Object.keys(modes) as Mode[]).map(mode =>
      <button type="button" key={mode} disabled={disabled} aria-pressed={goal.mode === mode}
        onClick={() => change({ ...goal, mode })}>{modes[mode]}</button>)}
  </div>;
}

function decimal(raw: string) {
  const [whole, fraction] = raw.replace(/[^0-9.]/g, "").split(".");
  if (!whole && fraction === undefined) return "";
  const integer = String(Number(whole.slice(0, 8)));
  return fraction === undefined ? integer : integer + "." + fraction.slice(0, 2);
}

export function GoalAmount({ goal, change, disabled, entry, current }: Controls & { entry?: boolean; current?: number }) {
  const { mode } = goal;
  const gold = mode === "budget";
  const Icon = gold ? Wallet : mode === "target" ? Target : TrendingUp;
  const name = gold ? "예산 골드" : mode === "target" ? "목표 전투력" : "전투력 상승량";
  const value = goal[mode];
  return <label className={entry ? s.entryBudget : s.budget}>
    <Icon size={entry ? 19 : 17} />
    <input id={entry ? "entry-goal-amount" : "plan-goal-amount"} name={entry ? "entryGoal" : "planGoal"}
      aria-label={name} inputMode={gold ? "numeric" : "decimal"} disabled={disabled}
      aria-invalid={belowCurrent(goal, current)} aria-describedby={belowCurrent(goal, current) ? "target-warning" : undefined}
      placeholder={name + (entry ? " (선택)" : " 입력")}
      value={gold && value ? num(Number(value)) : value.replace(/^\d+/, n => num(Number(n)))}
      onChange={e => change({ ...goal, [mode]: gold ? digits(e.target.value) : decimal(e.target.value) })} />
    {value && !disabled && (
      <button type="button" className={s.clearGoal} aria-label={name + " 지우기"} title="지우기"
        onClick={e => { e.preventDefault(); change({ ...goal, [mode]: "" }); }}>
        <X size={14} />
      </button>
    )}
    {gold && <b>G</b>}
  </label>;
}

const common = entries.filter(t => t.cut === 4400 || t.cut === 5700).concat(rewardSteps.filter(t => t.cut === 4750));

/** brief leaves only the button for the full table, where the cuts themselves are already drawn. A text names the button. */
export function PowerSteps({ goal, change, current, disabled, brief }: Controls & { current?: number; brief?: boolean | string }) {
  const [open, setOpen] = useState(false);
  const active = goal.mode === "target" && !belowCurrent(goal, current) ? Number(goal.target) : 0;
  const locked = (cut: number) => disabled || (current !== undefined && cut < current);
  const step = current === undefined ? 0 : rewardStep(current);
  const quick = current === undefined ? [...common].sort((a,b) => a.cut - b.cut) : nextGoals(current);
  const selected = [...entries, ...rewardSteps].find(t => t.cut === active);
  if (selected && !quick.some(t => t.cut === active)) quick.push(selected);
  const passed = current === undefined ? undefined : entries.filter(t => t.cut <= current).at(-1);
  function pick(cut: number) {
    if (locked(cut)) return;
    change({ ...goal, mode: "target", target: String(cut) });
    setOpen(false);
  }

  return <div className={brief ? s.raidsBrief : s.raids} role="group" aria-label="입장 전투력과 보상 구간">
    {!brief && <span><Flag size={15} />전투력 구간</span>}
    {!brief && current !== undefined && <p className={s.standing}>
      <b>{passed ? passed.label : "입장 컷 미만"}</b> · <b>보상 {step}단계 예상</b>
    </p>}
    {!brief && <div className={s.shortcuts}>
      {quick.map(({kind, label, cut}) =>
        <button key={kind + cut} type="button" data-kind={kind} aria-pressed={active === cut} disabled={locked(cut)} onClick={() => pick(cut)}>
          {kind === "reward" ? <Gift size={13} aria-hidden="true" /> : <Swords size={13} aria-hidden="true" />}
          {label} <b>{num(cut)}</b>
          {current !== undefined && cut > current && <small>{num(Math.ceil(cut - current))} 남음</small>}
        </button>)}
    </div>}
    <button type="button" className={s.allRaids} onClick={() => setOpen(true)}>
      {typeof brief === "string" ? brief : brief ? "레이드·보상 구간 전체" : "전체 구간"}<ExternalLink size={12} className={s.popIcon} aria-hidden="true" />
    </button>
    {open && <Modal title="입장 전투력과 보상 구간" onClose={() => setOpen(false)}>
      <div className={s.raidList}>
        {current !== undefined && <p>현재 전투력 <b>{power(current)}</b> · 보상 {step}단계 예상</p>}
        <section>
          <h3><Gift size={15} />보상이 달라지는 구간</h3>
          <p>보상 단계는 현재 전투력이 아니라 게임의 <b>보상 전투력</b>으로 정해집니다. 각인은 장착하지 않아도 보유한 것으로,
            아크 그리드는 가장 높았던 기록으로 계산하고 나머지는 지금 장착한 상태로 계산합니다. 이 값은 조회되지 않아
            여기서는 현재 전투력으로 예상합니다. 정확한 값은 게임 캐릭터 정보에서 전투력에 마우스를 올리면 나옵니다.</p>
          <div className={s.rewardList}>
            <div><span>단계</span><span>보상 전투력</span><span>모험가 의뢰</span><span>지옥 10단계 금괴</span></div>
            {rewards.map(({cut, gold, bars}, i) => <button key={cut} type="button" disabled={!cut || locked(cut)}
              data-now={step === i + 1} aria-pressed={!!cut && cut === active} onClick={() => pick(cut)}>
              <span>{i + 1}단계{step === i + 1 && <em>예상</em>}</span><b>{num(cut)}</b><span>{num(gold)} G</span><span>{num(bars)} G</span>
            </button>)}
          </div>
          <p>파괴석·수호석·마력핵·젬 수량도 같은 구간에서 함께 늘어납니다. 모험 섬과 동료 원정대 탐사는
            원정대에서 보상 단계가 가장 높은 캐릭터를 따릅니다. 구간별 전투력과 수량은 커뮤니티 집계값(2026-12-30)이라 업데이트로 바뀔 수 있습니다.</p>
          <p><a href={rewardRule} target="_blank" rel="noreferrer">공식 보상 전투력 안내 <ExternalLink size={13} /></a> {rewardSources.map(x => <a key={x.url} href={x.url} target="_blank" rel="noreferrer">{x.name} <ExternalLink size={13} /></a>)}</p>
        </section>
        {raids.map(({name, cuts}) => <section key={name}>
          <h3><Swords size={15} />{name}</h3>
          <div>{cuts.map((cut, i) => <button key={cut} type="button"
            aria-label={name + " " + difficulties[i] + " " + num(cut)}
            disabled={locked(cut)} aria-pressed={cut === active} onClick={() => pick(cut)}>
            {difficulties[i]}<b>{num(cut)}</b>
          </button>)}</div>
        </section>)}
        <p>입장 전투력은 게임에서 정한 최소값입니다. 아이템 레벨 조건은 2026-12-30 업데이트로 없어졌습니다. 파티별 모집 기준은 별도입니다.</p>
        <a href={entrySource} target="_blank" rel="noreferrer">공식 입장 조건표 <ExternalLink size={14} /></a>
      </div>
    </Modal>}
  </div>;
}
