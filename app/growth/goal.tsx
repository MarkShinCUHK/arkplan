import { useState } from "react";
import { ChevronRight, ExternalLink, Flag, Target, TrendingUp, Wallet, X } from "lucide-react";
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

export const raidSource = "https://cdn-lostark.game.onstove.com/uploadfiles/97f8fbe1de1f40a4ad8fd25d347c96f4.html";
const difficulties = ["노말", "하드", "마스터", "나이트메어"];
const raids = [
  { name: "지평의 성당", cuts: [1000, 2350, 3900] },
  { name: "세르카", cuts: [1250, 2650, 4400, 6900] },
  { name: "벨가르딘", cuts: [2000, 3400, 5700, 8800] }
];
const thresholds = raids.flatMap(({name, cuts}) => cuts.map((cut, i) =>
  ({ label: name + " " + difficulties[i], cut }))).sort((a,b) => a.cut - b.cut);

export function RaidPresets({ goal, change, current, disabled }: Controls & { current?: number }) {
  const [open, setOpen] = useState(false);
  const active = goal.mode === "target" && !belowCurrent(goal, current) ? Number(goal.target) : 0;
  const locked = (cut: number) => disabled || (current !== undefined && cut < current);
  const selected = thresholds.find(t => t.cut === active);
  const quick = current === undefined
    ? thresholds.filter(t => t.cut === 4400 || t.cut === 5700)
    : thresholds.filter(t => t.cut > current).slice(0, 2);
  if (current !== undefined) {
    const previous = thresholds.filter(t => t.cut <= current).at(-1);
    if (previous) quick.unshift(previous);
  }
  if (selected && !quick.includes(selected)) quick.splice(quick.length - 1, 1, selected);
  function pick(cut: number) {
    if (locked(cut)) return;
    change({ ...goal, mode: "target", target: String(cut) });
    setOpen(false);
  }

  return <div className={s.raids} role="group" aria-label="레이드 입장 전투력">
    <span><Flag size={15} />레이드 컷</span>
    <div className={s.shortcuts}>
      {quick.map(({label, cut}) =>
        <button key={cut} type="button" aria-pressed={active === cut} disabled={locked(cut)} onClick={() => pick(cut)}>
          {label} <b>{num(cut)}</b>
        </button>)}
    </div>
    <button type="button" className={s.allRaids} onClick={() => setOpen(true)}>
      전체 컷<ExternalLink size={12} className={s.popIcon} aria-hidden="true" />
    </button>
    {open && <Modal title="난이도별 입장 전투력" onClose={() => setOpen(false)}>
      <div className={s.raidList}>
        {current !== undefined && <p>현재 전투력 <b>{power(current)}</b></p>}
        {raids.map(({name, cuts}) => <section key={name}>
          <h3>{name}</h3>
          <div>{cuts.map((cut, i) => <button key={cut} type="button"
            aria-label={name + " " + difficulties[i] + " " + num(cut)}
            disabled={locked(cut)} aria-pressed={cut === active} onClick={() => pick(cut)}>
            {difficulties[i]}<b>{num(cut)}</b>
          </button>)}</div>
        </section>)}
        <p>게임에서 정한 최소 전투력입니다. 아이템 레벨 등 다른 입장 조건과 파티별 모집 기준은 별도입니다.</p>
        <a href={raidSource} target="_blank" rel="noreferrer">공식 입장 조건표 <ExternalLink size={14} /></a>
      </div>
    </Modal>}
  </div>;
}
