import Image from "next/image";
import { Check } from "lucide-react";
import type { Line } from "@/lib/growth/gem-groups";
import { openRaids } from "@/lib/growth/route";
import { entries, rewardSteps } from "@/lib/growth/thresholds";
import { AddButton, Details, KindIcon, Missed, NameLink, PendingStages, PlanBar, PowerNote, StageModes, Words } from "./look-shared";
import { Comparisons, GemsView, GridView } from "./dashboard-parts";
import { PowerSteps } from "./goal";
import { Ruler } from "./look-a";
import { Gear, leftSlots, OtherTiles, rightSlots, useBoard, ViewSwitch } from "./look-c";
import { num, power } from "./shared";
import { type DashboardView, shortKind } from "./use-dashboard";
import { words } from "./words";
import b from "./look-c.module.css";
import c from "./look-d.module.css";
import t from "./look.module.css";

/** Where the character can go now and what the next stop takes, said in sentences over the ruler. */
function Goal({ d, reach, aim }: { d: DashboardView; reach?: number; aim: (cut: number) => void }) {
  const { p, plan, target, next, unreachable, chosenLines } = d;
  const open = openRaids(p.power), ahead = target !== null && target > p.power;
  const goal = ahead ? { label: [...entries, ...rewardSteps].find(x => x.cut === target)?.label ?? "전투력 " + num(target), cut: target } : next;
  return <div className={c.goal}>
    <div>
      <h2>{goal ? <>{goal.label}까지 <mark>{num(Math.ceil(goal.cut - p.power))}</mark> 남았어요</> : "모든 구간을 넘었어요"}</h2>
      <p>{open.length ? "최소 입장 조건으로는 " + open.map(r => r.name + " " + r.difficulty).join(", ") + "까지 들어갈 수 있어요." : "아직 입장할 수 있는 2부 레이드가 없어요."}
        {reach !== undefined && <> 각인 슬롯과 연마만 모두 끝내면 <b>{power(reach)}</b>이에요.</>}</p>
    </div>
    {goal && <button type="button" className={c.find} aria-pressed={ahead} onClick={() => aim(goal.cut)}>
      {!ahead ? "가장 싼 조합 찾기" : unreachable ? "골드만으로는 " + power(unreachable.maximum) + "까지"
        : !chosenLines.length ? "아직 조합이 없습니다" : <><Check size={17} />{chosenLines.length}가지 · {plan.missing ? "가격 확인 필요" : num(plan.gold) + " G"}</>}
    </button>}
  </div>;
}

/** The ruler of A over the equipment board of C, with the next step in words as in B. */
export function FullResult({ d }: { d: DashboardView }) {
  const { p, plan, tab, target, ranks, chosenLines } = d;
  const board = useBoard(d), { all, reach, sums, mark, setMark, table, dim } = board;
  const aim = (cut: number) => { d.changeGoal({ ...d.goal, mode: "target", target: String(cut) }); d.setAuto(true); };
  const rank = (l: Line) => ranks.get(l.row.id) ?? Infinity;
  const first = [...(chosenLines.length ? chosenLines : all)].sort((x, y) => rank(x) - rank(y))[0];
  const gear = (id: number) => <Gear key={id} id={id} d={d} all={all} dim={dim} />;
  return <div className={b.view + " " + c.view} data-mark={mark || undefined}>
    <section className={t.band + " " + c.hero} data-figure={!!p.portrait} aria-label="캐릭터 전투력">
      {p.portrait && <div className={c.figure}><Image unoptimized src={p.portrait} width={300} height={420} alt="" /></div>}
      <div className={c.who}>
        <h1><NameLink p={p} /></h1>
        <p>{p.server} · {p.job} · {power(p.level)}</p>
        <strong>{power(p.power)}</strong>
        <PowerNote d={d} />
        {plan.gain > 0 && <p className={c.after}>계획대로 하면 <b>{power(plan.power)}</b></p>}
      </div>
      {tab === "main" && <><Goal d={d} reach={reach?.power} aim={aim} /><div className={c.ruler}><Ruler now={p.power} plan={plan.power} target={target} pick={aim} /></div></>}
    </section>

    {d.gridSeen && <GridView d={d} />}
    {tab === "gems" && <GemsView d={d} />}
    {tab === "main" && <>
      <div className={c.second}>
        {first && rank(first) < Infinity && <div className={c.first}>
          <span>먼저 이것부터</span>
          <b>{first.row.name} {d.category(first.row)} {d.stageLabel(first.row, first.row.from)} → {d.stageLabel(first.row, first.row.to)}</b>
          <em>+{power(first.row.gain)}</em><span>{num(first.row.gold!)} G</span>
          <AddButton d={d} line={first} className={c.add} />
        </div>}
        <div className={c.links}>
          <Missed d={d} />
          <PowerSteps current={p.power} goal={d.goal} change={g => { d.changeGoal(g); d.setAuto(true); }} brief />
          <Words />
        </div>
      </div>
      <div className={c.tools}>
        {!table && <StageModes d={d} />}
        {!table && <div className={c.keys} role="group" aria-label="분류마다 모두 올렸을 때">
          {sums.map(x => <button key={x.kind} type="button" aria-pressed={mark === x.kind}
            title={shortKind[x.kind] + " " + x.count + "개를 고른 단계까지 모두 올렸을 때 · " + words[x.kind].what} onClick={() => setMark(mark === x.kind ? "" : x.kind)}>
            <KindIcon kind={x.kind} size={13} />{shortKind[x.kind]}<b>+{num(x.gain)}</b></button>)}
        </div>}
        <ViewSwitch d={d} board={board} />
      </div>
      <PendingStages d={d} />
      {table ? <Comparisons d={d} /> : <div className={c.board}>
        <div>{leftSlots.map(gear)}</div>
        <div>{rightSlots.map(gear)}</div>
        <div className={c.others}><OtherTiles d={d} all={all} dim={dim} />
          <p className={c.hint}>이름을 누르면 단계별 비용이 나옵니다. 1위·2위·3위는 골드 대비 이득이 큰 순서입니다.</p></div>
      </div>}
    </>}
    <PlanBar d={d} always />
    <Details d={d} />
  </div>;
}
