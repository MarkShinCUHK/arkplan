import Image from "next/image";
import { useMemo, useState } from "react";
import { Calculator, X } from "lucide-react";
import { evaluate, type Comparison } from "@/lib/growth/cost";
import { coresPerTry, effectName, gradeRates, grades, jointTries, pressFee, typeRates, type Effect } from "@/lib/growth/infusion";
import { cores } from "@/lib/growth/refine";
import { lastPhase, shortGrade, valued, type Options } from "@/lib/growth/options";
import { infusionStage, infusionTo, type Span } from "@/lib/growth/stages";
import { isRelic, slots } from "@/lib/growth/types";
import { Grade, Modal, num, power } from "./shared";
import { StageForm } from "./stage-form";
import type { DashboardView } from "./use-dashboard";
import { shortGold } from "./words";
import f from "./refine.module.css";
import o from "./options.module.css";

/** The grades of the lines have the colours of the item grades. */
const colours = ["", "고급", "희귀", "영웅", "전설"];
const one = (n: number) => n.toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const Level = ({ grade }: { grade: number }) => <Grade name={colours[grade]}>{shortGrade(grade)}</Grade>;
/** Two digits that matter, so a chance of one in thousands is not 0%. */
const odds = (n: number) => (100 * n).toLocaleString("ko-KR", { maximumSignificantDigits: 2 }) + "%";
/** An official rate as the game states it, such as 10.5%. */
const rate = (n: number) => (100 * n).toLocaleString("ko-KR", { maximumFractionDigits: 1 }) + "%";

const signed = (n: number) => (n < 0 ? "-" : "+") + power(Math.abs(n));
/** Presses on average. A few are told apart by their first decimal. */
const times = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: n < 10 ? 1 : 0 }) + "회";
/** The picture of the core and how many of them, as the game shows it. */
const Cores = ({ name, src, n }: { name: string; src?: string; n: number }) =>
  <span className={o.cores} title={name}>{src ? <Image unoptimized src={src} alt={name} width={20} height={20} /> : name}<i>×</i><b>{num(n)}</b></span>;

/** Pick up to three lines. Remove a selected line explicitly before replacing it. Every chance counts any three lines
 * worth as much together, as no one throws those away. */
function Wanted({ options, worn, support, lines, change }: {
  options: Options; worn: Effect[]; support: boolean; lines: Effect[]; change: (lines: Effect[]) => void;
}) {
  const { worth, now } = options, chanceOf = (all: Effect[]) => odds(options.goalOf(options.rankForComparison(all)).chance);
  const count = (all: Effect[], kind: number, grade: number) => all.filter(x => x.kind === kind && x.grade === grade).length;
  const sum = lines.reduce((n, x) => n + worth[x.kind][x.grade], 0);
  return <section className={o.wanted}>
    <h3>원하는 옵션 {!!lines.length && <small aria-live="polite">선택한 옵션 이상이 나올 확률 <b>{chanceOf(lines)}</b></small>}</h3>
    <div className={o.choice}><div className={o.slots}>{[0, 1, 2].map(i => { const x = lines[i];
      return x ? <button key={i} type="button" aria-label={effectName(x.kind, support) + " " + shortGrade(x.grade) + " 빼기"} onClick={() => change(lines.filter((_, j) => j !== i))}>
        {effectName(x.kind, support)} <Level grade={x.grade} /><X size={14} /></button> : <span key={i}>아무거나</span>; })}</div>
    <table>
      <thead><tr><th>전투력</th>{grades.map((g, i) => <th key={g}><Level grade={i} /><small>{rate(gradeRates[i])}</small></th>)}</tr></thead>
      <tbody>{valued.map(kind => <tr key={kind}>
        <th scope="row">{effectName(kind, support)}<small>{rate(typeRates[kind])}</small></th>
        {worth[kind].map((n, grade) => { const wanted = count(lines, kind, grade), has = count(worn, kind, grade);
          return <td key={grade} data-worn={!!has || undefined}><button type="button" aria-pressed={!!wanted} disabled={lines.length === 3} onClick={() => change([...lines, { kind, grade }])}
            title={lines.length === 3 ? "바꿀 줄을 먼저 빼세요" : undefined}
            aria-label={`${effectName(kind, support)} ${shortGrade(grade)}, 전투력 ${one(n)}${has ? ", 장착 " + has + "줄" : ""}${wanted ? ", 선택 " + wanted + "줄" : ""}`}>
            {one(n)}{wanted > 1 && " ×" + wanted}</button></td>; })}
      </tr>)}</tbody>
    </table></div>
    <p><span>{!worn.length ? "아직 주입하지 않은 장비예요." : <><i className={o.worn} />지금 옵션 합계 <b>{one(now)}</b></>}
      {!!lines.length && <>{worn.length ? " → " : " "}선택한 옵션 합계 <b>{one(sum)}</b> 이상</>}</span><span>%는 한 줄에 나올 확률</span></p>
  </section>;
}

/** Every phase still ahead, each with the wanted lines on the way. The phase worn is the first: there only the lines are drawn. */
function Phases({ from, to, rows, span, core, charge, pick }: {
  from: number; to: number; rows: { phase: number; tries: number; row?: Comparison }[]; span?: Span;
  core: { name: string; src?: string }; /** Gold of one press. */ charge: number; pick: (phase: number) => void;
}) {
  const within = (phase: number) => !!span && phase > infusionStage(span.from).phase && phase <= infusionStage(span.to).phase;
  return <div className={f.stages + " " + o.phases} style={{ "--rows": rows.length } as React.CSSProperties} role="group" aria-label="위상 고르기">
    <div><span>위상</span><span>평균 주입 횟수</span><span>골드</span><span>마력핵</span><span>전투력</span></div>
    {rows.map(({ phase, tries, row }) => <button key={phase} type="button" disabled={!row} aria-pressed={phase === to} data-span={within(phase) || undefined} onClick={() => pick(phase)}>
      <span>{phase === from ? from + " 그대로" : from + " → " + phase}</span>
      <span>{row ? times(tries) : "-"}</span>
      <span>{row ? shortGold(tries * charge) : "-"}</span>
      <span>{row ? <Cores {...core} n={tries * coresPerTry} /> : "-"}</span>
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
  const [lines, setLines] = useState(() => start.rank ? options.goalOf(start.rank).lines : []);
  const rank = options.rankForComparison(lines), chance = rank ? options.goalOf(rank).chance : undefined;
  const worse = !!rank && !options.rankOf(lines), name = cores[Number(special)], core = { name, src: market.icons?.[name] }, charge = pressFee(special);
  const rows = useMemo(() => Array.from({ length: lastPhase - Math.max(1, gear.phase) + 1 }, (_, i) => {
    const phase = Math.max(1, gear.phase) + i, to = infusionTo(phase, rank);
    return { phase, tries: jointTries(gear.phase, phase, chance),
      row: to === gear.phase ? undefined : evaluate(p, market, { ...row, to }, owned, prices[row.id + ":" + to], settings) };
  }), [p, market, owned, prices, settings, row, gear, rank, chance]);
  // Without a goal for the lines there is nothing to do at the phase worn.
  const at = rows.find(x => x.phase === picked && x.row) ?? rows.find(x => x.row), path = at?.row;
  // Retain the editor state, but unmount its portal while the calculator is open.
  if (paused) return null;
  return <Modal title={slots[id] + " 마력 주입"} size="full" onClose={close}>
    <div className={f.dialog + " " + o.dialog}>
      <Wanted options={options} worn={gear.effects ?? []} support={p.role === "support"} lines={lines} change={setLines} />
      <section className={o.reach}>
        <h3>어느 위상까지 <small>{rank ? "위상과 고른 옵션이 둘 다 될 때까지" : "지금 옵션은 그대로 두고 위상만"}</small></h3>
        <Phases from={gear.phase} to={at?.phase ?? 0} rows={rows} span={span} core={core} charge={charge} pick={setPicked} />
        {path && <dl className={o.press}><div><dt>한 번 누를 때</dt><dd>{num(charge)} G + <Cores {...core} n={coresPerTry} /></dd></div>
          <div><dt>{path.manual ? "직접 넣은 가격" : path.gold === path.value ? "마력핵까지 전부 사면" : "모자란 마력핵을 사면"}</dt>
            <dd data-over={(path.gold ?? 0) > d.limit || undefined}>{path.gold === null ? "시세 없음" : num(path.gold) + " G"}</dd></div></dl>}
      </section>
      {path ? <StageForm d={d} path={path} name={path.to === infusionTo(gear.phase, rank) ? "옵션" : "위상 " + at.phase + (rank ? " + 옵션" : "까지")} blocked={worse ? "지금 옵션이 더 좋아요" : undefined} add={() => { d.applyPath(path); close(); }}>
        <button type="button" onClick={() => d.compare(id, at.phase, lines)}>
          <Calculator size={15} />{special || id === 26 ? "변성까지 계산" : "주문서·변성까지 계산"}</button>
      </StageForm> : <form onSubmit={e => e.preventDefault()}><span>위상은 끝까지 올렸어요. 옵션을 고르면 비용이 나와요.</span></form>}
    </div>
  </Modal>;
}
