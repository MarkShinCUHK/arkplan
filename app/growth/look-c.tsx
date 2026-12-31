import { useMemo, useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, ChevronRight, Flag, Gift, LayoutGrid, Plus, TableProperties } from "lucide-react";
import { groupGems, type Line } from "@/lib/growth/gem-groups";
import { total } from "@/lib/growth/plan";
import { materialReach } from "@/lib/growth/route";
import { nextGoals } from "@/lib/growth/thresholds";
import { slots, type Equipment, type Kind } from "@/lib/growth/types";
import { AddButton, Details, KindIcon, limitOf, Missed, NameLink, PendingStages, PlanBar, PowerNote, StageModes, Words } from "./look-shared";
import { Comparisons, GemsView, GridView } from "./dashboard-parts";
import { PowerSteps } from "./goal";
import { label, num, power } from "./shared";
import { type DashboardView, shortKind } from "./use-dashboard";
import { kindOrder, shortGold, words } from "./words";
import c from "./look-c.module.css";

/** The same two columns as the equipment window in the game, with the character between them. */
export const leftSlots = [0, 34, 1, 5, 2, 3, 4, 36], rightSlots = [6, 7, 8, 9, 10, 26, 35, 37];

/** One upgrade inside a tile: what it is, how far it goes, what it gives and costs. */
function Step({ d, line, name }: { d: DashboardView; line: Line; name?: string }) {
  const { row: r, members } = line, picked = d.pickedOf(line).length, rank = d.ranks.get(r.id);
  // The effect of an avatar grade is in its details; the tile has room for the grade.
  const stage = (n: number) => r.kind === "avatar" ? d.stageLabel(r, n).replace(/ [\d.]+%$/, "") : d.stageLabel(r, n);
  const strategy = d.look === "e";
  const excluded = strategy && members.every(m => d.excluded.includes(m.id));
  const cost = r.kind === "slot" ? "비법서" : r.gold === null ? "가격 입력" : r.kind === "polish" ? "장비 " + (r.to - r.from) + "개" : shortGold(r.gold);
  return <li id={r.id} className={c.step} data-kind={r.kind} data-picked={!!picked} data-focus={d.focus === r.id}
    data-excluded={excluded || undefined}>
    <button type="button" className={c.open} onClick={() => d.edit(r)} title={label(r) + " · " + r.detail}>
      <KindIcon kind={r.kind} size={13} />
      <b>{name ?? shortKind[r.kind]}{members.length > 1 && <small> {members.length}개</small>}{!strategy && !!rank && rank <= 3 && <strong title={"골드 대비 이득 " + rank + "위"}>{rank}위</strong>}</b>
      <span className={c.stage}>{stage(r.from)}<ChevronRight size={12} aria-hidden="true" />{stage(r.to)}</span>
      <em>+{power(r.gain)}</em>
      <span className={c.cost}>{cost}{strategy && r.gold !== null && r.kind !== "polish" && r.kind !== "slot" && " G"}</span>
      {strategy && r.efficiency !== null && <small className={c.rate}>1점당 {num(r.efficiency)} G</small>}
      {!strategy && <i className={c.meter} aria-hidden="true"><i style={{ width: r.from / r.max * 100 + "%" }} /><i style={{ width: (r.to - r.from) / r.max * 100 + "%" }} /></i>}
    </button>
    {members.length > 1 ? <AddButton d={d} line={line} />
      : <button type="button" className={c.add} aria-pressed={!!picked} aria-label={label(r) + (picked ? " 계획에서 빼기" : excluded ? " 추천에 다시 포함" : " 계획에 추가")}
        onClick={() => d.toggle(r)}>{picked ? <Check size={15} /> : <Plus size={15} />}</button>}
  </li>;
}

function Tile({ title, sub, grade, icon, empty, lines, d, dim, names, wide }: {
  /** Takes the whole row: always, or only on a phone. */
  wide?: true | "phone"; title: string; sub?: string; grade?: string; icon?: string; empty?: string; lines: Line[]; d: DashboardView;
  dim: (k: Kind) => boolean; names?: (line: Line) => string;
}) {
  return <section className={c.tile} data-wide={wide} data-empty={d.look === "e" && !lines.length || undefined} data-dim={!!lines.length && lines.every(l => dim(l.row.kind))}>
    <header>
      {icon && <Image unoptimized src={icon} width={40} height={40} alt="" />}
      <div><h3>{title}</h3>{sub && <p><span data-grade={grade}>{grade}</span> {sub}</p>}</div>
    </header>
    {lines.length ? <ul>{lines.map(l => <Step key={l.row.id} d={d} line={l} name={names?.(l)} />)}</ul> : <p className={c.empty}>{empty}</p>}
  </section>;
}

export function Gear({ id, d, all, dim }: { id: number; d: DashboardView; all: Line[]; dim: (k: Kind) => boolean }) {
  const g: Equipment | undefined = d.p.gear.find(x => x.id === id);
  if (!g) return null;
  const lines = all.filter(l => l.row.index === g.id && ["refine", "phase", "polish"].includes(l.row.kind));
  return <Tile d={d} dim={dim} lines={lines} title={slots[g.id]} grade={g.grade} icon={g.icon}
    sub={g.id <= 5 || g.id === 34 || g.id === 36 ? "+" + g.refine : g.phase ? (d.look === "e" ? "위상" : "위상 ") + g.phase : ""}
    empty={g.grade === "에스더" ? "에스더 장비는 비교하지 않습니다" : "더 올릴 단계가 없습니다"} />;
}

/** Everything the character can raise besides equipment. */
export function OtherTiles({ d, all, dim }: { d: DashboardView; all: Line[]; dim: (k: Kind) => boolean }) {
  const { p, swap } = d;
  const of = (kind: Kind) => all.filter(l => l.row.kind === kind);
  const avatars = of("avatar");
  return <>
    {p.engravings.map((e, i) => <Tile key={e.name} d={d} dim={dim} title={e.name} sub={(d.look === "e" ? "슬롯 " : "각인 · 슬롯 ") + e.slot + " · 유각 " + e.book}
      lines={all.filter(l => l.row.index === i && (l.row.kind === "slot" || l.row.kind === "book"))} empty="더 올릴 단계가 없습니다" />)}
    <Tile d={d} dim={dim} wide title="보석" sub={p.gems.length + "개 장착"} lines={of("gem")} names={l => l.row.from + "레벨"} empty="더 올릴 보석이 없습니다" />
    {!!avatars.length && <Tile d={d} dim={dim} wide="phone" title="아바타" sub="힘·민첩·지능" lines={avatars} names={l => l.row.name.replace(/ ?아바타/, "")} />}
    {p.grid?.cores.length ? <section className={c.tile} data-dim={dim("core")}>
      <header><div><h3>아크 그리드</h3><p>코어 {p.grid.cores.length}개</p></div></header>
      <button type="button" className={c.gridLink} data-picked={!!swap} onClick={d.showGrid}>
        <KindIcon kind="core" size={13} /><b>{swap ? swap.name : "젬 배치와 가공 비교"}</b>{swap && <em>+{power(swap.gain)}</em>}<ChevronRight size={15} />
      </button>
    </section> : <Tile d={d} dim={dim} title="아크 그리드" lines={of("core")} empty="장착한 코어 정보가 없습니다" />}
  </>;
}

/** Every upgrade by where it sits on the character, with what each category adds up to. */
export function useBoard(d: DashboardView) {
  const { p, groups, rows, preview } = d;
  const [mark, setMark] = useState<Kind | "">("");
  const [table, setTable] = useState(false);
  const all = useMemo(() => groupGems(p, rows.map(r => preview.find(x => x.id === r.id) ?? r)), [p, rows, preview]);
  const reach = useMemo(() => materialReach(p, groups), [p, groups]);
  const sums = useMemo(() => kindOrder.flatMap(kind => {
    const items = all.filter(l => l.row.kind === kind && !(kind === "core" && p.grid?.cores.length)).flatMap(l => l.members);
    return items.length ? [{ kind, count: items.length, gain: total(p, items).gain }] : [];
  }), [p, all]);
  return { all, reach, sums, mark, setMark, table, setTable, dim: (k: Kind) => !!mark && mark !== k };
}
export type Board = ReturnType<typeof useBoard>;

export function ViewSwitch({ d, board }: { d: DashboardView; board: Board }) {
  return <div className={c.switch} role="group" aria-label="보는 방식">
    <button type="button" aria-pressed={!board.table} onClick={() => { board.setTable(false); d.setFilter("all"); d.setKind(""); }}><LayoutGrid size={15} />장비창</button>
    <button type="button" aria-pressed={board.table} onClick={() => board.setTable(true)}><TableProperties size={15} />표</button>
  </div>;
}

export function BoardResult({ d }: { d: DashboardView }) {
  const { p, plan, tab, next, target } = d;
  const board = useBoard(d), { all, reach, sums, mark, setMark, table, dim } = board;
  const gear = (id: number) => <Gear key={id} id={id} d={d} all={all} dim={dim} />;
  const aim = (cut: number) => { d.changeGoal({ ...d.goal, mode: "target", target: String(cut) }); d.setAuto(true); };
  return <div className={c.view} data-mark={mark || undefined}>
    {tab === "main" && <section className={c.band} aria-label="분류별로 오르는 전투력">
      <div className={c.bandHead}>
        <h2>어디를 올리면 많이 오르나</h2>
        <p>분류마다 고른 단계까지 모두 올렸을 때입니다. 누르면 그 분류만 밝게 보입니다.</p>
        <div className={c.bandLinks}><Missed d={d} /><Words /></div>
      </div>
      <div className={c.keys}>
        {sums.map(x => <button key={x.kind} type="button" data-kind={x.kind} aria-pressed={mark === x.kind} title={words[x.kind].what}
          onClick={() => setMark(mark === x.kind ? "" : x.kind)}>
          <KindIcon kind={x.kind} size={17} /><span>{shortKind[x.kind]}<small>{x.count}</small></span><b>+{num(x.gain)}</b>
        </button>)}
      </div>
    </section>}

    {d.gridSeen && <GridView d={d} />}
    {tab === "gems" && <GemsView d={d} />}
    {tab === "main" && <>
      <div className={c.tools}>
        {!table && <StageModes d={d} />}
        <span className={c.hint}>{table ? "예전 목록 그대로 정렬하고 거를 수 있습니다." : "이름을 누르면 단계별 비용이 나옵니다. 1위·2위·3위는 골드 대비 이득이 큰 순서입니다."}</span>
        <ViewSwitch d={d} board={board} />
      </div>
      <PendingStages d={d} />
      <div className={c.board}>
        <div className={c.center}>
          <div className={c.figure}>{p.portrait && <Image unoptimized src={p.portrait} width={300} height={420} alt="" />}</div>
          <div className={c.card}>
            <h1><NameLink p={p} /></h1>
            <p>{p.server} · {p.job} · {power(p.level)}</p>
            <span>지금 전투력</span>
            <strong>{power(p.power)}</strong>
            <PowerNote d={d} />
            {plan.gain > 0 && <div className={c.after}><ArrowRight size={16} />계획대로 하면 <b>{power(plan.power)}</b></div>}
            {next && <button type="button" className={c.aim} aria-pressed={target === next.cut} onClick={() => aim(next.cut)}>
              <span>{next.label} <b>{num(next.cut)}</b><em>{num(Math.ceil(next.cut - p.power))} 남음</em></span>
              <small>{target === next.cut ? d.unreachable ? limitOf(d) + " 닿지 않습니다" : "가장 싼 조합을 표시했습니다" : "눌러서 가장 싼 조합 찾기"}</small>
            </button>}
            <ul className={c.cuts}>{nextGoals(p.power).filter(g => g.cut !== next?.cut).map(g => <li key={g.kind + g.cut}>
              <button type="button" aria-pressed={target === g.cut} title={g.label + "까지 가장 싼 조합 찾기"} onClick={() => aim(g.cut)}>
                {g.kind === "entry" ? <Flag size={13} /> : <Gift size={13} />}<span>{g.label} <b>{num(g.cut)}</b></span><small>{target === g.cut && d.unreachable ? limitOf(d) + " 부족" : num(Math.ceil(g.cut - p.power)) + " 남음"}</small>
              </button></li>)}</ul>
            <PowerSteps current={p.power} goal={d.goal} change={g => { d.changeGoal(g); d.setAuto(true); }} brief />
            {reach && <p className={c.reach}>각인 슬롯과 연마만 모두 끝내면 {power(reach.power)}</p>}
          </div>
        </div>
        {table ? <div className={c.table}><Comparisons d={d} /></div> : <>
          <div className={c.column} data-side="left">{leftSlots.map(gear)}</div>
          <div className={c.column} data-side="right">{rightSlots.map(gear)}</div>
          <div className={c.more}><OtherTiles d={d} all={all} dim={dim} /></div>
        </>}
      </div>
    </>}
    <PlanBar d={d} always />
    <Details d={d} />
  </div>;
}
