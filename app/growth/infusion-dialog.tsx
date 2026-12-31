import { useState } from "react";
import { Calculator, Check } from "lucide-react";
import type { Comparison } from "@/lib/growth/cost";
import { effectName, grades, infusionTime, type Effect } from "@/lib/growth/infusion";
import { goalGrades, optionLabel, valued, type OptionGoal, type Options } from "@/lib/growth/options";
import { isRelic, slots } from "@/lib/growth/types";
import { percent } from "./infusion";
import { StageList, stageRows } from "./refine-stage";
import { Grade, Modal, num, power } from "./shared";
import { StageForm } from "./stage-form";
import type { DashboardView } from "./use-dashboard";
import { shortGold } from "./words";
import f from "./refine.module.css";
import o from "./options.module.css";

/** The grades of the lines have the colours of the item grades. */
const colours = ["", "고급", "희귀", "영웅", "전설"];
const short = (grade: number) => grades[grade].replace("급", "");
const one = (n: number) => n.toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const Level = ({ grade }: { grade: number }) => <Grade name={colours[grade]}>{short(grade)}</Grade>;

/** What the item has now, and what a line of each kind and grade is worth on it. */
function Worth({ options: { worth, now, phase }, effects, support }: { options: Options; effects: Effect[]; support: boolean }) {
  const worn = (kind: number, grade: number) => effects.filter(e => e.kind === kind && e.grade === grade).length;
  const idle = effects.filter(e => !valued.includes(e.kind));
  return <section>
    <h3>옵션 한 줄의 전투력 <small>위상 {phase} 기준</small></h3>
    <table className={o.worth}>
      <thead><tr><th />{grades.map((g, i) => <th key={g}><Level grade={i} /></th>)}</tr></thead>
      <tbody>{valued.map(kind => <tr key={kind}>
        <th scope="row">{effectName(kind, support)}</th>
        {worth[kind].map((n, grade) => { const count = worn(kind, grade); return <td key={grade} data-worn={!!count || undefined}>{one(n)}{count > 1 && <small> ×{count}</small>}</td>; })}
      </tr>)}</tbody>
    </table>
    <p>{!effects.length ? "아직 주입하지 않은 장비예요." : <><i className={o.worn} /> 지금 옵션, 합계 <b>{one(now)}</b>
      {!!idle.length && <> · {[...new Set(idle.map(e => effectName(e.kind, support)))].join("·")}{idle.length > 1 && " " + idle.length + "줄"}은 전투력에 영향이 없어요</>}</>}</p>
  </section>;
}

/** Twelve goals: how many lines of 스킬 위력 or 스킬 피해, and how good. */
function Goals({ options, paths, picked, pick }: { options: Options; paths: Comparison[]; picked: number; pick: (stage: number) => void }) {
  const cost = (r: Comparison) => r.gold === null ? "시세 없음" : shortGold(r.gold) + " G";
  const better = options.stages[0]?.lines === 0 ? paths[0] : undefined;
  function cell(goal: OptionGoal) {
    const path = paths.find(r => r.to === goal.stage);
    if (path) return <button type="button" aria-pressed={path.to === picked} onClick={() => pick(path.to)}
      aria-label={optionLabel(goal) + ", 전투력 +" + power(path.gain) + ", 평균 " + cost(path)}><b>+{one(path.gain)}</b><span>{cost(path)}</span></button>;
    return goal.least < options.now + .01 ? <span className={o.passed}><Check size={14} />지금이 더 좋음</span>
      : <span className={o.passed} title="너무 드물어서 계획에는 담지 않아요">평균 {shortGold(1 / goal.chance)}번</span>;
  }
  return <section>
    <h3>옵션 다시 뽑기 <small>오르는 전투력과 평균 비용</small></h3>
    <table className={o.goals}>
      <thead><tr><th>유효 옵션</th>{goalGrades.map(g => <th key={g}><Level grade={g} />{g < 4 && " 이상"}</th>)}</tr></thead>
      <tbody>{[0, 1, 2].map(i => <tr key={i}>
        <th scope="row">{i + 1}줄</th>{options.goals.map(row => <td key={row[i].grade}>{cell(row[i])}</td>)}
      </tr>)}</tbody>
    </table>
    {better && <button type="button" className={o.better} aria-pressed={better.to === picked} onClick={() => pick(better.to)}>
      <span>지금보다 좋으면 바로 멈추기</span><b>+{one(better.gain)}</b><span>{cost(better)}</span></button>}
    <p>유효 옵션은 스킬 위력·스킬 피해예요. 기본 공격력·힘민지가 섞여도 전투력이 그만큼 나오면 성공으로 쳐요.</p>
  </section>;
}

/** Infusion opened: the phases on the left, what the three lines can become on the right. Both use the same 마력핵. */
export function InfusionDialog({ d, row, options, close }: { d: DashboardView; row: Comparison; options: Options; close: () => void }) {
  const { p, editSpan: span } = d, id = row.index, gear = p.gear.find(g => g.id === id)!;
  const [at, setAt] = useState<{ kind: string; to: number }>(row);
  const of = (kind: string) => {
    const group = d.groups.find(g => g[0].kind === kind && g[0].index === id);
    return !group ? [] : kind === row.kind ? d.editingPaths : d.pathsOf(group[0]);
  };
  const phases = of("phase"), draws = of("option");
  const path = (at.kind === "phase" ? phases : draws).find(r => r.to === at.to) ?? row, drawing = path.kind === "option";
  const goal = drawing ? options.stages[path.to - 1] : undefined;
  /** The lines are drawn anew with every infusion, those for the phase too. */
  const along = goal && phases.length ? [phases[0], phases[phases.length - 1]].filter((r, i, all) => all.indexOf(r) === i).map(r => {
    const { tries } = infusionTime(gear.phase, r.to, 0, 1, true);
    return `위상 ${r.to}까지 평균 ${num(tries)}번 주입하는 동안 ${percent(1 - (1 - goal.chance) ** tries)}`;
  }) : [];
  return <Modal title={slots[id] + " 마력 주입"} size={phases.length ? "full" : "wide"} onClose={close}>
    <div className={f.dialog + " " + o.dialog} data-single={!phases.length || undefined}>
      {!!phases.length && <StageList rows={stageRows(phases)} picked={drawing ? 0 : path.to} span={row.kind === "phase" ? span : undefined} limit={d.limit}
        pick={to => setAt({ kind: "phase", to })} />}
      <div className={o.panel}>
        <Goals options={options} paths={draws} picked={drawing ? path.to : 0} pick={to => setAt({ kind: "option", to })} />
        <Worth options={options} effects={gear.effects ?? []} support={p.role === "support"} />
        <p className={o.detail}>{path.detail}{!!along.length && <><br />저절로 나올 확률: {along.join(", ")}</>}
          {d.selected.has((drawing ? "phase-" : "option-") + id) && <><br />위상과 옵션을 함께 담으면 주입 비용을 따로 더해서, 실제보다 넉넉하게 나와요.</>}</p>
      </div>
      <StageForm key={path.id + path.to} d={d} path={path} from={drawing ? "지금" : String(phases[0].from)}
        name={goal ? goal.lines ? optionLabel(goal) : "더 좋은 옵션" : "위상 " + path.to + "까지"} add={() => { d.applyPath(path); close(); }}>
        <button type="button" onClick={() => { close(); d.compare(id, drawing ? gear.phase : path.to); }}>
          <Calculator size={15} />{isRelic(id) || id === 26 ? "변성까지 계산" : "주문서·변성까지 계산"}</button>
      </StageForm>
    </div>
  </Modal>;
}
