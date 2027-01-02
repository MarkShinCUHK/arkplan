import Image from "next/image";
import { Check, ChevronRight, Pencil, Plus, X } from "lucide-react";
import { gemPlan, type Line } from "@/lib/growth/gem-groups";
import { everyStage } from "@/lib/growth/route";
import { total } from "@/lib/growth/plan";
import { gradedText, infusionGoal, shortLines } from "@/lib/growth/options";
import { lastPolish } from "@/lib/growth/polish-stages";
import { atOnce, infusionStage, leadsTo } from "@/lib/growth/stages";
import { isProgress, slots, type Kind } from "@/lib/growth/types";
import { AddButton, KindIcon } from "./result-parts";
import { Graded } from "./graded";
import { Grade, label, num, power } from "./shared";
import { leftSlots, rightSlots, type Board } from "./use-board";
import { type DashboardView, plainKind } from "./use-dashboard";
import { itemsText, phaseName, shortGold } from "./words";
import s from "./board.module.css";
import o from "./planner.module.css";

/** What an upgrade costs in gold and what one point of combat power costs with it. Without a price the materials stand there instead. */
function costOf({ row: r, members }: Line, tight?: boolean) {
  if (r.kind === "slot") return { main: tight ? "비법서" : "비법서 + 실링" };
  if (r.kind === "polish" || r.kind === "tune") return { main: itemsText(r) + (!r.gold ? "" : " +\u00a0" + shortGold(r.gold)) };
  if (r.gold === null) return { main: r.kind === "refine" || r.kind === "phase" ? "시세 없음" : "가격 입력" };
  return { main: shortGold(r.gold * members.length), rate: r.efficiency === null ? "-" : num(r.efficiency) };
}

function Row({ d, line, name, place, tight }: { d: DashboardView; line: Line; name: string; place?: number; tight?: boolean }) {
  const { row: r, members } = line, n = members.length, picked = d.pickedOf(line).length;
  const excluded = members.every(m => d.excluded.includes(m.id)), cost = costOf(line, tight), past = d.plannedPast(line);
  // The effect of an avatar grade is in its details; the row has room for the grade.
  const wide = r.kind === "polish" && r.to > lastPolish;
  // An infusion raises the phase or draws better lines. Only what the reader put together does both at once.
  const infused = r.kind === "phase" ? infusionGoal(d.p, r.index, r.to) : undefined, level = (x: number) => infusionStage(x).phase;
  const raised = infused && infused.phase !== level(r.from), drawn = infused?.goal && shortLines(infused.goal.lines);
  const stage = (x: number) => r.kind === "phase" ? String(level(x)) : r.kind === "avatar" ? d.stageLabel(r, x).replace(/ [\d.]+%$/, "") : d.stageLabel(r, x);
  const staged = (x: number) => r.kind === "avatar" && /^(영웅|전설)$/.test(stage(x)) ? <Grade name={stage(x)} /> : stage(x);
  return <li id={r.id} className={s.row} data-kind={r.kind} data-picked={!!picked} data-many={n > 1 || undefined} data-wide={wide || undefined} data-drawn={!!drawn || undefined}
    data-focus={d.focus === r.id} data-excluded={excluded || undefined}>
    <button type="button" className={s.open} onClick={() => d.edit(r, !!picked, { from: r.from, to: past ?? r.to })}
      title={label(r) + (isProgress(r.kind) || infused?.goal ? ", " + (infused ? gradedText(d.stretch(r)) + ", " : "") + r.detail : "") + (r.efficiency !== null && cost.rate ? ", 전투력 1점당 " + num(r.efficiency) + " G" : "") + (n > 1 ? ", 1개에 +" + power(r.gain) + (r.gold === null ? "" : "와 " + num(r.gold) + " G") : "") + (r.manual ? ", 직접 넣은 가격" : "") + ". 누르면 다음 단계들과 비용"}>
      <KindIcon kind={r.kind} size={12} />
      <b>{name}</b>
      <span className={s.stage} data-both={(raised && !!drawn) || undefined}>{infused ? <>{raised && !drawn && !!level(r.from) && <i data-word>위상</i>}
        {raised && (level(r.from) ? <i>{level(r.from)}<ChevronRight size={12} aria-hidden="true" />{infused.phase}</i> : <i><i data-word>옵션</i>없음<ChevronRight size={12} aria-hidden="true" />{infused.phase}</i>)}{raised && drawn && "\u00a0·\u00a0"}
        {drawn && <span data-long={drawn.word.length > 2 || undefined}>{!raised && <span data-word><small>옵션: </small>{drawn.word} </span>}<span><Graded parts={drawn.grades} /></span></span>}</> : <>{r.from === 0 && r.kind === "tune" || <i>{staged(r.from)}<ChevronRight size={12} aria-hidden="true" /></i>}{staged(r.to)}</>}</span>
      <em>+{power(n > 1 ? total(d.p, members).gain : r.gain)}{n > 1 && <small>1개 +{power(r.gain)}</small>}</em>
      <span className={s.cost} data-gold={!!cost.rate}>{r.manual && <Pencil size={11} aria-label="직접 넣은 가격" />}{cost.main}{n > 1 && cost.rate && <small>{shortGold(r.gold!)}</small>}</span>
      {cost.rate && <span className={s.rate} data-top={!!place || undefined}>{!!place && <strong title={"골드 대비 이득 " + place + "위"}>{place}위</strong>}{cost.rate}</span>}
    </button>
    {n === 1 && <button type="button" className={s.add} aria-pressed={!!picked} title={past ? "계획에는 " + d.stageLabel(r, past) + "까지 있어요. 누르면 빼기" : picked ? "계획에서 빼기" : excluded ? "추천에 다시 포함" : "계획에 추가"}
      aria-label={label(r) + (picked ? " 계획에서 빼기" : excluded ? " 추천에 다시 포함" : " 계획에 추가")}
      onClick={() => d.toggle(r)}>{past && stage(past).length < 3 && stage(past) !== stage(r.to) ? "~" + stage(past) : picked ? <Check size={15} /> : <Plus size={15} />}</button>}
    {n > 1 && !!picked && <span className={s.past} aria-live="polite">계획: {gemPlan(line, d.selected).summary}</span>}
  </li>;
}

/** tight: a column split in two halves, so its rows have half the width. */
type Shared = { d: DashboardView; places: Map<string, number>; tight?: boolean };

function Tile({ d, places, tight, title, sub, grade, icon, empty, lines, name, units = 2, tool }: Shared & {
  title: string; sub?: string; grade?: string; icon?: string; empty?: string; lines: Line[]; name?: (line: Line) => string;
  /** Its share of the height of the column. */
  units?: number; tool?: React.ReactNode;
}) {
  return <section className={s.tile} data-units={units} data-empty={!lines.length || undefined} style={{ "--units": units } as React.CSSProperties}>
    <header>
      {icon && <Image unoptimized src={icon} width={32} height={32} alt="" className={o.graded} data-grade={grade} />}
      <div><h3>{title}</h3>{tool ?? ((sub || grade) && <p>{grade && <Grade name={grade} />} {sub}</p>)}</div>
    </header>
    {lines.length ? <ul>{lines.map(l => <Row key={l.row.id} d={d} line={l} tight={tight} place={places.get(l.row.id)} name={name?.(l) ?? (tight && l.row.kind === "slot" ? "슬롯" : plainKind[l.row.kind])} />)}</ul>
      : <p className={s.empty}>{empty}</p>}
  </section>;
}

const finished = "끝까지 올렸어요";

function Gear({ id, all, ...shared }: Shared & { id: number; all: Line[] }) {
  const g = shared.d.p.gear.find(x => x.id === id);
  if (!g) return null;
  return <Tile {...shared} title={slots[g.id]} grade={g.grade} icon={g.icon}
    sub={g.id <= 5 || g.id === 34 || g.id === 36 ? "+" + g.refine : g.phase ? phaseName(g.phase) : ""}
    lines={all.filter(l => l.row.index === g.id && ["refine", "phase", "polish", "tune"].includes(l.row.kind))}
    empty={g.grade === "에스더" ? "에스더 장비는 비교하지 않습니다" : finished} />;
}

/** sure: nothing in the column is up to chance, so its costs are no averages. */
function Head({ title, tight, sure }: { title: string; tight?: boolean; sure?: boolean }) {
  return <div className={s.head}><h2>{title}</h2><span>{!tight && "오르는 "}전투력</span><span>{!sure && "평균 "}비용</span>{!tight && <span>1점당</span>}</div>;
}

/** Eight pieces of equipment with two lines each. */
const columnUnits = 16;
const sum = (units: number[]) => units.reduce((a, b) => a + b, 0);

/** Shares out what the lines leave over, the smallest first, so a column has as many lines as the two of equipment beside it. */
function fillColumn(units: number[]) {
  const out = [...units];
  while (out.length && sum(out) < columnUnits) out[out.lastIndexOf(Math.min(...out))]++;
  return out;
}

/** Everything the character can raise besides equipment. When that is more than the equipment beside it,
 * the column splits into two halves: engravings, and the rest. */
function Others({ all, ...rest }: Shared & { all: Line[] }) {
  const { p, swap, showGrid } = rest.d;
  const of = (kind: Kind) => all.filter(l => l.row.kind === kind);
  const avatars = of("avatar"), gems = of("gem");
  const engravings = p.engravings.map((e, i) => ({ e, lines: all.filter(l => l.row.index === i && (l.row.kind === "slot" || l.row.kind === "book")) }));
  // In a half the name stands above its lines and takes one of its own.
  type Item = { units: number; half: number; draw: (units: number, shared: Shared) => React.ReactNode };
  const first: Item[] = engravings.map(({ e, lines }) => ({ units: lines.length ? 2 : 1, half: lines.length + 1,
    draw: (units, shared) => <Tile key={e.name} {...shared} units={units} title={e.name} sub={"슬롯 " + e.slot + " · 각인서 " + e.book} lines={lines} empty={finished} /> }));
  const second: Item[] = gems.map(line => {
    const many = line.members.length > 1;
    return { units: many ? 2 : 1, half: 2, draw: (units, shared) => <Tile key={line.row.id} {...shared} units={units} title={line.row.from + "레벨 보석"} lines={[line]}
      name={() => line.members.length + "개" + (many && !shared.tight ? " 모두" : "")} tool={many ? <AddButton d={shared.d} line={line} /> : undefined} /> };
  });
  if (!gems.length && p.gems.length) second.push({ units: 1, half: 1, draw: (units, shared) => <Tile key="gem" {...shared} units={units} title="보석" sub={p.gems.length + "개 장착"} lines={[]} empty={finished} /> });
  if (avatars.length) second.push({ units: Math.max(2, avatars.length), half: avatars.length + 1, draw: (units, shared) => <Tile key="avatar" {...shared} units={units} title="아바타" sub="힘·민첩·지능" lines={avatars} name={l => l.row.name.replace(/ ?아바타/, "")} /> });
  second.push({ units: 1, half: 2, draw: (units, shared) => p.grid?.cores.length ? <section key="grid" className={s.tile} data-units={units} style={{ "--units": units } as React.CSSProperties}>
    <header><div><h3>아크 그리드</h3><p>코어 {p.grid.cores.length}개</p></div></header>
    <button type="button" className={s.grid} data-picked={!!swap} onClick={showGrid}>
      <KindIcon kind="core" size={12} /><b>{swap ? swap.name : "젬 배치와 가공 비교"}</b>{swap && <em>+{power(swap.gain)}</em>}<ChevronRight size={15} />
    </button>
  </section> : <Tile key="grid" {...shared} units={units} title="아크 그리드" lines={of("core")} empty="장착한 코어 정보가 없습니다" /> });
  const tiles = [...first, ...second];
  if (sum(tiles.map(x => x.units)) > columnUnits) return <div className={s.halves}>
    {([["각인", first], ["보석 · 기타", second]] as const).map(([title, items]) => {
      const units = fillColumn(items.map(x => x.half));
      return <div key={title} className={s.half}><Head title={title} tight />{items.map((x, i) => x.draw(units[i], { ...rest, tight: true }))}</div>;
    })}
  </div>;
  const units = fillColumn(tiles.map(x => x.units));
  return <>{tiles.map((x, i) => x.draw(units[i], rest))}</>;
}

const ofGear: Kind[] = ["refine", "phase", "polish", "tune"], slotOrder = [...leftSlots, ...rightSlots];

/** One item and every stage it has left, one below the other. Adding a stage adds the ones before it. */
function Ladder({ d, line, place }: { d: DashboardView; line: Line; place?: number }) {
  const { row: first, members } = line, { p, selected } = d, { kind, index } = first, n = members.length;
  const stages = everyStage(d.groups.find(g => g[0].id === first.id)!);
  const gear = ofGear.includes(kind) ? p.gear.find(g => g.id === index) : undefined, e = kind === "slot" || kind === "book" ? p.engravings[index] : undefined;
  const title = gear ? slots[gear.id] : e ? e.name : kind === "gem" ? first.from + "레벨 보석" : first.name;
  const reaches = (to: number, id: string) => { const at = selected.get(id); return at === to || at !== undefined && !atOnce(kind) && leadsTo(kind, to, at); };
  function press(i: number) {
    const { to } = stages[i], before = atOnce(kind) ? undefined : stages[i - 1]?.to, open = members.filter(m => !reaches(to, m.id));
    // Of equal gems the one the plan has already brought to the stage before goes on.
    if (open.length) return d.pin({ ...(open.find(m => selected.get(m.id) === before) ?? open[0]), to });
    const last = members[n - 1];
    if (before === undefined) d.toggle(last); else d.pin({ ...last, to: before });
  }
  return <section className={s.ladder} id={first.id}>
    <header>
      {gear?.icon && <Image unoptimized src={gear.icon} width={28} height={28} alt="" className={o.graded} data-grade={gear.grade} />}
      <div><h3>{title}</h3>{n > 1 ? <AddButton d={d} line={line} /> : <p>{gear ? <><Grade name={gear.grade} /> {kind === "phase" ? phaseName(gear.phase) : kind === "refine" ? "+" + gear.refine : gear.phase ? "" : "+" + gear.refine}</>
        : e ? kind === "slot" ? "슬롯 " + e.slot : "각인서 " + e.book : ""}</p>}</div>
    </header>
    <ul>
      <li aria-hidden="true"><span>단계</span><span>전투력</span><span>비용</span>{!isProgress(kind) && <span>1점당</span>}</li>
      {stages.map((r, i) => {
        const held = members.filter(m => reaches(r.to, m.id)).length, cost = costOf({ row: r, members: [r] }, true), to = d.stageLabel(r, r.to);
        return <li key={r.to} data-picked={!!held || undefined}>
          <button type="button" onClick={() => d.edit(first, selected.has(first.id), { from: r.from, to: r.to })}
            title={label(first) + " " + gradedText(d.stretch(r)) + ", +" + power(r.gain) + (r.gold === null ? "" : ", " + num(r.gold) + " G") + ". 누르면 자세히"}>
            <b>{kind === "phase" ? <Graded parts={d.stretch(r)} /> : <>{kind !== "tune" && <i>{d.stageLabel(r, r.from)}<ChevronRight size={11} aria-hidden="true" /></i>}{to.replace(/ [\d.]+%$/, "")}</>}</b>
            <em>+{power(r.gain)}</em>
            <span data-gold={!!cost.rate}>{cost.main.replace(/^장비 /, "")}</span>
            {cost.rate && <span data-top={!!place && !i || undefined}>{!!place && !i && <strong title={"골드 대비 이득 " + place + "위"}>{place}위</strong>}{cost.rate}</span>}
          </button>
          <button type="button" aria-pressed={!!held} title={held === n ? "여기부터 빼기" : to + "까지 담기"} aria-label={label(first) + " " + to + (held === n ? "부터 계획에서 빼기" : "까지 담기")} onClick={() => press(i)}>
            {held === n ? <Check size={14} /> : held || <Plus size={14} />}</button>
        </li>;
      })}
    </ul>
  </section>;
}

/** What a category has nothing left to raise of, so that a missing name explains itself. */
function finishedOf(d: DashboardView, kind: Kind, lines: Line[]) {
  const left = (index: number) => lines.some(l => l.row.index === index), { engravings, gear } = d.p;
  if (kind === "slot" || kind === "book") return engravings.filter((_, i) => !left(i)).map(e => e.name);
  if (kind !== "refine" && kind !== "phase") return [];
  return (kind === "refine" ? leftSlots : rightSlots).filter(id => !left(id) && gear.some(g => g.id === id && g.grade !== "에스더")).map(id => slots[id]);
}

/** Every upgrade where it sits in the equipment window of the game. A category shows all the stages of its items instead. */
export function Equipment({ d, board, places }: Shared & { board: Board }) {
  const { mark, sums } = board;
  const all = board.shown;
  const gear = (id: number) => <Gear key={id} id={id} d={d} all={all} places={places} />;
  const focus = sums.find(x => x.kind === mark);
  if (focus) {
    const { kind } = focus, lines = board.all.filter(l => l.row.kind === kind), done = finishedOf(d, kind, lines);
    if (ofGear.includes(kind)) lines.sort((a, b) => slotOrder.indexOf(a.row.index) - slotOrder.indexOf(b.row.index));
    return <>
      <div className={s.filter}>
        <b>{plainKind[kind]} {focus.count}개</b> 모두 한 단계씩 올리면 <em>+{power(focus.gain)}</em>
        {!!done.length && <span>다 올린 것: {done.join(", ")}</span>}
        <button type="button" onClick={() => board.setMark("")}>전체 보기<X size={14} /></button>
      </div>
      <div className={s.ladders} data-kind={kind}>{lines.map(l => <Ladder key={l.row.id} d={d} line={l} place={places.get(l.row.id)} />)}</div>
    </>;
  }
  return <>
    <div className={s.board} data-filtered="false">
      <div className={s.column}><Head title="무기 · 방어구" />{leftSlots.map(gear)}</div>
      <div className={s.column}><Head title="장신구 · 보구" />{rightSlots.map(gear)}</div>
      <div className={s.column}><Head title="각인 · 보석 · 기타" sure /><Others d={d} all={all} places={places} /></div>
    </div>
  </>;
}
