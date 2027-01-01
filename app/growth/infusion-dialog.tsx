import { useMemo, useState } from "react";
import { Calculator, X } from "lucide-react";
import { evaluate, type Comparison } from "@/lib/growth/cost";
import { coresPerTry, effectName, grades, jointTries, optionChance, type Effect } from "@/lib/growth/infusion";
import { lastPhase, linesText, shortGrade, valued, type Options } from "@/lib/growth/options";
import { infusionStage, infusionTo, type Span } from "@/lib/growth/stages";
import { isRelic, slots } from "@/lib/growth/types";
import { Grade, Modal, num, power } from "./shared";
import { StageForm } from "./stage-form";
import type { DashboardView } from "./use-dashboard";
import { shortGold } from "./words";
import f from "./refine.module.css";
import o from "./options.module.css";
import s from "./planner.module.css";

/** The grades of the lines have the colours of the item grades. */
const colours = ["", "고급", "희귀", "영웅", "전설"];
const one = (n: number) => n.toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const Level = ({ grade }: { grade: number }) => <Grade name={colours[grade]}>{shortGrade(grade)}</Grade>;
/** Two digits that matter, so a chance of one in thousands is not 0%. */
const odds = (n: number) => (100 * n).toLocaleString("ko-KR", { maximumSignificantDigits: 2 }) + "%";

const signed = (n: number) => (n < 0 ? "-" : "+") + power(Math.abs(n));
/** Presses on average. A few are told apart by their first decimal. */
const times = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: n < 10 ? 1 : 0 }) + "회";

/** Pick up to three lines. Remove a selected line explicitly before replacing it.
 * exact: only these lines will do. Otherwise any three lines worth as much are saved too. */
function Wanted({ options, worn, support, lines, change, exact, setExact }: {
  options: Options; worn: Effect[]; support: boolean; lines: Effect[]; change: (lines: Effect[]) => void; exact: boolean; setExact: (next: boolean) => void;
}) {
  const { worth, now } = options, goal = lines.length ? options.goalOf(options.rankForComparison(lines, exact)) : undefined;
  const modes = [{ id: true, text: "고른 옵션만", title: "고른 종류가 그 등급 이상으로 나올 때까지" }, { id: false, text: "이만큼 좋으면 저장", title: "세 줄의 전투력 합계가 같거나 높으면 다른 조합도 저장" }];
  const count = (all: Effect[], kind: number, grade: number) => all.filter(x => x.kind === kind && x.grade === grade).length;
  const sum = lines.reduce((n, x) => n + worth[x.kind][x.grade], 0);
  const idle = worn.filter(e => !valued.includes(e.kind));
  return <section className={o.wanted}>
    <div className={o.top}><h3>원하는 옵션 <small aria-live="polite">{lines.length === 3 ? "바꿀 줄을 먼저 빼세요" : lines.length + "/3줄"}</small></h3>
      {!!lines.length && <div className={s.segment} role="group" aria-label="저장하는 기준">{modes.map(({ id, text, title }) =>
        <button key={text} type="button" title={title} aria-pressed={exact === id} onClick={() => setExact(id)}>{text} <b>{odds(options.goalOf(options.rankForComparison(lines, id)).chance)}</b></button>)}</div>}</div>
    <div className={o.choice}><div className={o.slots}>{[0, 1, 2].map(i => { const x = lines[i];
      return x ? <button key={i} type="button" aria-label={effectName(x.kind, support) + " " + shortGrade(x.grade) + " 빼기"} onClick={() => change(lines.filter((_, j) => j !== i))}>
        {effectName(x.kind, support)} <Level grade={x.grade} /><X size={14} /></button> : <span key={i}>아무거나</span>; })}</div>
    <table>
      <thead><tr><th>전투력 <small>나올 확률</small></th>{grades.map((g, i) => <th key={g}><Level grade={i} /></th>)}</tr></thead>
      <tbody>{valued.map(kind => <tr key={kind}>
        <th scope="row">{effectName(kind, support)}</th>
        {worth[kind].map((n, grade) => { const wanted = count(lines, kind, grade), has = count(worn, kind, grade), chance = odds(optionChance([{ kind, grade }]));
          return <td key={grade} data-worn={!!has || undefined}><button type="button" aria-pressed={!!wanted} disabled={lines.length === 3} onClick={() => change([...lines, { kind, grade }])}
            aria-label={`${effectName(kind, support)} ${shortGrade(grade)}, 전투력 ${one(n)}, 한 번에 나올 확률 ${chance}${has ? ", 장착 " + has + "줄" : ""}${wanted ? ", 선택 " + wanted + "줄" : ""}`}>
            <span>{one(n)}{wanted > 1 && " ×" + wanted}</span><small>{chance}</small></button></td>; })}
      </tr>)}</tbody>
    </table></div>
    <div><p>{!worn.length ? "아직 주입하지 않은 장비예요." : <><i className={o.worn} />지금 옵션, 합계 <b>{one(now)}</b>
      {!!idle.length && <> · {[...new Set(idle.map(e => effectName(e.kind, support)))].join("·")}{idle.length > 1 && " " + idle.length + "줄"}은 전투력에 영향이 없어요</>}</>}</p>
    <p aria-live="polite">{!goal ? "확률은 한 번 주입해서 그 등급 이상이 한 줄이라도 나올 확률이에요."
      : <>{exact ? <>{linesText(lines)} 이상이 나오면 성공이에요.</> : <>세 줄 합계가 <b>{one(sum)}</b> 이상이면 어떤 조합이든 성공이에요.</>} 한 번에 <b>{odds(goal.chance)}</b>
        {!options.rankOf(lines) && " · 지금 옵션이 더 좋아서 담을 수는 없어요."}</>}</p></div>
  </section>;
}

/** Every phase still ahead, each with the wanted lines on the way. The phase worn is the first: there only the lines are drawn. */
function Phases({ from, to, rows, span, limit, pick }: {
  from: number; to: number; rows: { phase: number; tries: number; row?: Comparison }[]; span?: Span; limit: number; pick: (phase: number) => void;
}) {
  const within = (phase: number) => !!span && phase > infusionStage(span.from).phase && phase <= infusionStage(span.to).phase;
  return <div className={f.stages + " " + o.phases} style={{ "--rows": rows.length } as React.CSSProperties} role="group" aria-label="위상 고르기">
    <div><span>위상</span><span>평균 주입 횟수</span><span>평균 비용</span><span>전투력</span></div>
    {rows.map(({ phase, tries, row }) => <button key={phase} type="button" disabled={!row} aria-pressed={phase === to} data-span={within(phase) || undefined} onClick={() => pick(phase)}>
      <span>{phase === from ? from + " 그대로" : from + " → " + phase}</span>
      <span>{row ? times(tries) : "-"}</span>
      <span data-over={(row?.gold ?? 0) > limit}>{!row ? "-" : row.gold === null ? "시세 없음" : shortGold(row.gold)}</span>
      <span className={f.up} data-down={(row?.gain ?? 0) < 0 || undefined}>{row ? signed(row.gain) : "-"}</span>
    </button>)}
  </div>;
}

/** Infusion opened: the lines wanted on the left, how far the phase goes on the right. Every infusion works on both,
 * so each phase says what it takes until both are there. */
export function InfusionDialog({ d, row, options, close, paused }: { d: DashboardView; row: Comparison; options: Options; close: () => void; paused?: boolean }) {
  const { p, market, owned, prices, editSpan: span, editSettings: settings } = d, id = row.index, gear = p.gear.find(g => g.id === id)!;
  const start = infusionStage(span?.to ?? row.to), special = isRelic(id);
  const [picked, setPicked] = useState(start.phase);
  const [opened] = useState(() => start.rank ? options.goalOf(start.rank) : undefined);
  const [lines, setLines] = useState(() => opened?.lines ?? []);
  // It opens with the numbers of the pressed row. Lines picked here are what the reader is after.
  const [chosen, setExact] = useState<boolean>(), exact = chosen ?? (lines !== opened?.lines || opened.exact);
  const rank = options.rankForComparison(lines, exact), chance = rank ? options.goalOf(rank).chance : undefined;
  const worse = !!rank && !options.rankOf(lines);
  const rows = useMemo(() => Array.from({ length: lastPhase - Math.max(1, gear.phase) + 1 }, (_, i) => {
    const phase = Math.max(1, gear.phase) + i, to = infusionTo(phase, rank);
    return { phase, tries: jointTries(gear.phase, phase, chance),
      row: to === gear.phase ? undefined : evaluate(p, market, { ...row, to }, owned, prices[row.id + ":" + to], settings) };
  }), [p, market, owned, prices, settings, row, gear, rank, chance]);
  // Without a goal for the lines there is nothing to do at the phase worn.
  const at = rows.find(x => x.phase === picked && x.row) ?? rows.find(x => x.row), path = at?.row;
  const alone = at ? jointTries(gear.phase, at.phase) : 0;
  const unit = at && path && !path.manual && path.value !== null ? path.value / at.tries : undefined;
  // Retain the editor state, but unmount its portal while the calculator is open.
  if (paused) return null;
  return <Modal title={slots[id] + " 마력 주입"} size="full" onClose={close}>
    <div className={f.dialog + " " + o.dialog}>
      <Wanted options={options} worn={gear.effects ?? []} support={p.role === "support"} lines={lines} change={setLines} exact={exact} setExact={setExact} />
      <section className={o.reach}>
        <h3>어느 위상까지 <small>{rank ? "위상과 고른 옵션이 둘 다 될 때까지" : "지금 옵션은 그대로 두고 위상만"}</small></h3>
        <Phases from={gear.phase} to={at?.phase ?? 0} rows={rows} span={span} limit={d.limit} pick={setPicked} />
        {at && path && <p>{unit !== undefined && <>한 번에 {num(unit)} G × </>}평균 <b>{times(at.tries)}</b>, {special ? "보구" : "장신구"} 마력핵 {num(at.tries * coresPerTry)}개를 써요.{unit !== undefined && path.gold !== path.value && " 가진 마력핵은 비용에서 뺐어요."}
          {!!rank && alone >= 1 && ` 위상만 올려도 ${times(alone)}라, 옵션 때문에 더 누르는 건 ${times(at.tries - alone)}예요.`} 변성은 넣지 않았어요.</p>}
      </section>
      {path ? <StageForm d={d} path={path} name={path.to === infusionTo(gear.phase, rank) ? "옵션" : "위상 " + at.phase + (rank ? " + 옵션" : "까지")} blocked={worse} add={() => { d.applyPath(path); close(); }}>
        <button type="button" onClick={() => d.compare(id, at.phase, lines, exact)}>
          <Calculator size={15} />{special || id === 26 ? "변성까지 계산" : "주문서·변성까지 계산"}</button>
      </StageForm> : <form onSubmit={e => e.preventDefault()}><span>위상은 끝까지 올렸어요. 옵션을 고르면 비용이 나와요.</span></form>}
    </div>
  </Modal>;
}
