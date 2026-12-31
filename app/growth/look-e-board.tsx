import Image from "next/image";
import { Check, ChevronRight, Pencil, Plus, X } from "lucide-react";
import type { Line } from "@/lib/growth/gem-groups";
import { total } from "@/lib/growth/plan";
import { slots, type Kind } from "@/lib/growth/types";
import { AddButton, KindIcon } from "./look-shared";
import { label, num, power } from "./shared";
import { leftSlots, rightSlots, type Board } from "./use-board";
import { type DashboardView, plainKind } from "./use-dashboard";
import { shortGold } from "./words";
import s from "./look-e-board.module.css";

/** What an upgrade costs in gold and what one point of combat power costs with it. Without a price the materials stand there instead. */
function costOf({ row: r, members }: Line) {
  if (r.kind === "slot") return { main: "비법서 + 실링" };
  if (r.kind === "polish") return { main: "장비 " + (r.to - r.from) + "개" + (r.gold === null ? "" : " +\u00a0" + shortGold(r.gold)) };
  if (r.gold === null) return { main: "가격 입력" };
  return { main: shortGold(r.gold * members.length), rate: r.efficiency === null ? "-" : num(r.efficiency) };
}

function Row({ d, line, name, place }: { d: DashboardView; line: Line; name: string; place?: number }) {
  const { row: r, members } = line, n = members.length, picked = d.pickedOf(line).length;
  const excluded = members.every(m => d.excluded.includes(m.id)), cost = costOf(line);
  // The effect of an avatar grade is in its details; the row has room for the grade.
  const stage = (x: number) => r.kind === "avatar" ? d.stageLabel(r, x).replace(/ [\d.]+%$/, "") : d.stageLabel(r, x);
  return <li id={r.id} className={s.row} data-kind={r.kind} data-picked={!!picked} data-many={n > 1 || undefined}
    data-focus={d.focus === r.id} data-excluded={excluded || undefined}>
    <button type="button" className={s.open} onClick={() => d.edit(r)}
      title={label(r) + (r.kind === "polish" ? ", 같은 부위·등급 장비 " + (r.to - r.from) + "개와 " + num(r.gold ?? 0) + " G" : "") + (r.efficiency !== null && cost.rate ? ", 전투력 1점당 " + num(r.efficiency) + " G" : "") + (r.manual ? ", 직접 넣은 가격" : "") + ". 누르면 단계별 비용"}>
      <KindIcon kind={r.kind} size={12} />
      <b>{name}</b>
      <span className={s.stage}>{stage(r.from)}<ChevronRight size={12} aria-hidden="true" />{stage(r.to)}</span>
      <em>+{power(n > 1 ? total(d.p, members).gain : r.gain)}{n > 1 && <small>1개 +{power(r.gain)}</small>}</em>
      <span className={s.cost} data-gold={!!cost.rate}>{r.manual && <Pencil size={11} aria-label="직접 넣은 가격" />}{cost.main}{n > 1 && cost.rate && <small>{shortGold(r.gold!)}</small>}</span>
      {cost.rate && <span className={s.rate} data-top={!!place || undefined}>{!!place && <strong title={"골드 대비 이득 " + place + "위"}>{place}위</strong>}{cost.rate}</span>}
    </button>
    {n === 1 && <button type="button" className={s.add} aria-pressed={!!picked} title={picked ? "계획에서 빼기" : excluded ? "추천에 다시 포함" : "계획에 추가"}
      aria-label={label(r) + (picked ? " 계획에서 빼기" : excluded ? " 추천에 다시 포함" : " 계획에 추가")}
      onClick={() => d.toggle(r)}>{picked ? <Check size={15} /> : <Plus size={15} />}</button>}
  </li>;
}

type Shared = { d: DashboardView; places: Map<string, number> };

function Tile({ d, places, title, sub, grade, icon, empty, lines, name, units = 2, tool }: Shared & {
  title: string; sub?: string; grade?: string; icon?: string; empty?: string; lines: Line[]; name?: (line: Line) => string;
  /** Its share of the height of the column. */
  units?: number; tool?: React.ReactNode;
}) {
  return <section className={s.tile} data-units={units} data-empty={!lines.length || undefined} style={{ "--units": units } as React.CSSProperties}>
    <header>
      {icon && <Image unoptimized src={icon} width={32} height={32} alt="" />}
      <div><h3>{title}</h3>{tool ?? ((sub || grade) && <p>{grade && <span data-grade={grade}>{grade}</span>} {sub}</p>)}</div>
    </header>
    {lines.length ? <ul>{lines.map(l => <Row key={l.row.id} d={d} line={l} place={places.get(l.row.id)} name={name?.(l) ?? plainKind[l.row.kind]} />)}</ul>
      : <p className={s.empty}>{empty}</p>}
  </section>;
}

const finished = "끝까지 올렸어요";

function Gear({ id, all, ...shared }: Shared & { id: number; all: Line[] }) {
  const g = shared.d.p.gear.find(x => x.id === id);
  if (!g) return null;
  return <Tile {...shared} title={slots[g.id]} grade={g.grade} icon={g.icon}
    sub={g.id <= 5 || g.id === 34 || g.id === 36 ? "+" + g.refine : g.phase ? "위상 " + g.phase : ""}
    lines={all.filter(l => l.row.index === g.id && ["refine", "phase", "polish"].includes(l.row.kind))}
    empty={g.grade === "에스더" ? "에스더 장비는 비교하지 않습니다" : finished} />;
}

function Head({ title }: { title: string }) {
  return <div className={s.head}><h2>{title}</h2><span>오르는 전투력</span><span>드는 골드</span><span>1점당</span></div>;
}

/** Eight pieces of equipment with two lines each. */
const columnUnits = 16;

/** Shares out what the lines leave over, the smallest first, so this column has as many lines as the two of equipment beside it. */
function fillColumn(units: number[]) {
  const out = [...units];
  while (out.length && out.reduce((a, b) => a + b, 0) < columnUnits) out[out.lastIndexOf(Math.min(...out))]++;
  return out;
}

/** Everything the character can raise besides equipment. */
function Others({ all, ...shared }: Shared & { all: Line[] }) {
  const { p, swap, showGrid } = shared.d;
  const of = (kind: Kind) => all.filter(l => l.row.kind === kind);
  const avatars = of("avatar"), gems = of("gem");
  const tiles: { units: number; draw: (units: number) => React.ReactNode }[] = p.engravings.map((e, i) => {
    const lines = all.filter(l => l.row.index === i && (l.row.kind === "slot" || l.row.kind === "book"));
    return { units: lines.length ? 2 : 1, draw: units => <Tile key={e.name} {...shared} units={units} title={e.name} sub={"슬롯 " + e.slot + " · 각인서 " + e.book} lines={lines} empty={finished} /> };
  });
  for (const line of gems) {
    const many = line.members.length > 1;
    tiles.push({ units: many ? 2 : 1, draw: units => <Tile key={line.row.id} {...shared} units={units} title={line.row.from + "레벨 보석"} lines={[line]}
      name={() => many ? line.members.length + "개 모두" : "1개"} tool={many ? <AddButton d={shared.d} line={line} /> : undefined} /> });
  }
  if (!gems.length && p.gems.length) tiles.push({ units: 1, draw: units => <Tile key="gem" {...shared} units={units} title="보석" sub={p.gems.length + "개 장착"} lines={[]} empty={finished} /> });
  if (avatars.length) tiles.push({ units: Math.max(2, avatars.length), draw: units => <Tile key="avatar" {...shared} units={units} title="아바타" sub="힘·민첩·지능" lines={avatars} name={l => l.row.name.replace(/ ?아바타/, "")} /> });
  tiles.push({ units: 1, draw: units => p.grid?.cores.length ? <section key="grid" className={s.tile} data-units={units} style={{ "--units": units } as React.CSSProperties}>
    <header><div><h3>아크 그리드</h3><p>코어 {p.grid.cores.length}개</p></div></header>
    <button type="button" className={s.grid} data-picked={!!swap} onClick={showGrid}>
      <KindIcon kind="core" size={12} /><b>{swap ? swap.name : "젬 배치와 가공 비교"}</b>{swap && <em>+{power(swap.gain)}</em>}<ChevronRight size={15} />
    </button>
  </section> : <Tile key="grid" {...shared} units={units} title="아크 그리드" lines={of("core")} empty="장착한 코어 정보가 없습니다" /> });
  const units = fillColumn(tiles.map(x => x.units));
  return <>{tiles.map((x, i) => x.draw(units[i]))}</>;
}

/** Every upgrade where it sits in the equipment window of the game. */
export function Equipment({ d, board, places }: Shared & { board: Board }) {
  const { mark, sums } = board;
  const all = mark ? board.all.filter(l => l.row.kind === mark) : board.all;
  const gear = (id: number) => <Gear key={id} id={id} d={d} all={all} places={places} />;
  const focus = sums.find(x => x.kind === mark);
  return <>
    {focus && <div className={s.filter}>
      <b>{plainKind[focus.kind]} {focus.count}개</b> 모두 올리면 <em>+{power(focus.gain)}</em>
      <button type="button" onClick={() => board.setMark("")}>전체 보기<X size={14} /></button>
    </div>}
    <div className={s.board} data-filtered={!!mark}>
      <div className={s.column}><Head title="무기 · 방어구" />{leftSlots.map(gear)}</div>
      <div className={s.column}><Head title="장신구 · 보구" />{rightSlots.map(gear)}</div>
      <div className={s.column}><Head title="각인 · 보석 · 기타" /><Others d={d} all={all} places={places} /></div>
    </div>
  </>;
}
