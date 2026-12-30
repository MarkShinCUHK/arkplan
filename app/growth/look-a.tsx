import { useMemo, useState, type CSSProperties } from "react";
import { Flag, Gift } from "lucide-react";
import { cutsAround, materialReach, roomFor } from "@/lib/growth/route";
import { isProgress } from "@/lib/growth/types";
import type { Line } from "@/lib/growth/gem-groups";
import { AddButton, Details, FoundPlan, goalOf, GridItem, KindChips, Missed, NameLink, PendingStages, PlanBar, Portrait, PowerNote, StageModes, UpgradeItem, Words } from "./look-shared";
import { GemsView, GridView } from "./dashboard-parts";
import { PowerSteps } from "./goal";
import { num, power } from "./shared";
import type { DashboardView } from "./use-dashboard";
import c from "./look-a.module.css";
import t from "./look.module.css";

const orders = { efficiency: "이득 큰 순", gain: "많이 오르는 순", gold: "골드 적은 순" };
type Order = keyof typeof orders;

/** Where the character stands among the cuts. The filled needle is now, the hollow one is the plan. */
export function Ruler({ now, plan, target, pick }: { now?: number; plan?: number; target?: number | null; pick?: (cut: number) => void }) {
  const cuts = cutsAround(now ?? 4000);
  const low = Math.min(cuts[0].cut, now ?? Infinity), high = Math.max(cuts[cuts.length - 1].cut, plan ?? 0);
  const pad = (high - low) * .13;
  const place = (n: number) => (n - low + pad) / (high - low + pad * 2) * 100;
  const at = (n: number) => ({ "--at": place(n).toFixed(2) + "%" }) as CSSProperties;
  // Names that fit a wide, a middle and a phone-size ruler. A cut without a name keeps its mark and its tooltip.
  const rooms = ([["wide", 10.5], ["middle", 15], ["small", 28]] as const).map(([name, gap]) => ({ name, shown: roomFor(cuts, place, gap, now) }));
  return <div className={c.ruler} role="group" aria-label="입장 전투력과 보상 구간">
    <div className={c.scale} aria-hidden="true">
      {now !== undefined && <i className={c.filled} style={at(now)} />}
    </div>
    {cuts.map(x => {
      const done = now !== undefined && x.cut <= now;
      const inside = <><span>{x.kind === "entry" ? <Flag size={12} /> : <Gift size={12} />}{x.label}</span><b>{num(x.cut)}</b></>;
      const props = { className: c.cut, style: at(x.cut), "data-kind": x.kind, "data-done": done, "data-room": rooms.filter(r => r.shown.has(x)).map(r => r.name).join(" ") };
      return pick && !done ? <button key={x.kind + x.cut} type="button" {...props} aria-pressed={target === x.cut} onClick={() => pick(x.cut)}
        title={x.label + " " + num(x.cut) + "까지 가장 싼 조합 찾기"}>{inside}</button> : <div key={x.kind + x.cut} {...props} title={x.label + " " + num(x.cut)}>{inside}</div>;
    })}
    {now !== undefined && <i className={c.needle} style={at(now)} aria-hidden="true" />}
    {plan !== undefined && plan > (now ?? 0) && <i className={c.needle} data-plan="true" style={at(plan)} aria-hidden="true" />}
  </div>;
}

function Column({ d, title, note, lines, grid, children }: {
  d: DashboardView; title: string; note: string; lines: Line[]; grid?: boolean; children?: React.ReactNode;
}) {
  return <section className={c.column}>
    <div className={c.columnHead}><h2>{title}<span>{lines.length}</span></h2>{children}<p>{note}</p></div>
    <ul>
      {grid && <GridItem d={d} c={c} />}
      {lines.map(line => <UpgradeItem key={line.row.id} d={d} line={line} c={c} rank={d.ranks.get(line.row.id)} />)}
    </ul>
    {!lines.length && !grid && <p className={c.none}>이 분류에는 올릴 항목이 없습니다.</p>}
  </section>;
}

export function ScouterResult({ d }: { d: DashboardView }) {
  const { p, plan, tab, target, groups, lines } = d, goal = goalOf(d);
  const [order, setOrder] = useState<Order>("efficiency");
  const reach = useMemo(() => materialReach(p, groups), [p, groups]);
  const aim = (cut: number) => { d.changeGoal({ ...d.goal, mode: "target", target: String(cut) }); d.setAuto(true); };
  const gold = lines.filter(l => !isProgress(l.row.kind)).sort((a, b) => {
    const x = a.row[order], y = b.row[order];
    if (x === null || y === null) return x === y ? b.row.gain - a.row.gain : x === null ? 1 : -1;
    return order === "gain" ? y - x : x - y;
  });
  const material = lines.filter(l => isProgress(l.row.kind)).sort((a, b) => b.row.gain - a.row.gain);
  const best = gold.find(l => d.ranks.get(l.row.id) === 1);
  return <div className={c.view}>
    <section className={t.band + " " + c.hero} aria-label="캐릭터 전투력">
      <div className={c.who}>
        <Portrait p={p} size={76} />
        <div><h1><NameLink p={p} /></h1><p>{p.server} · {p.job}<span> · </span><br />{p.style} · 아이템 레벨 {power(p.level)}</p></div>
      </div>
      <div className={c.score}>
        <span>전투력</span>
        <strong>{power(p.power)}</strong>
        <PowerNote d={d} />
      </div>
      <div className={c.next}>
        {goal ? <>
          <span>{goal.label}까지</span><strong>{num(Math.ceil(goal.cut - p.power))}</strong>
          <button type="button" className={c.go} aria-pressed={goal.searched} onClick={() => aim(goal.cut)}>
            {goal.searched ? <FoundPlan d={d} /> : "골드로 얼마 드는지"}</button>
        </> : <><span>입장 컷</span><strong>전부 통과</strong></>}
        {plan.gain > 0 && <p>계획대로 하면 <b>{power(plan.power)}</b></p>}
      </div>
      {tab === "main" && <Ruler now={p.power} plan={plan.power} target={target} pick={aim} />}
    </section>

    {d.gridSeen && <GridView d={d} />}
    {tab === "gems" && <GemsView d={d} />}
    {tab === "main" && <>
      <div className={c.second}>
        {best && <div className={c.first}>
          <span>골드 이득 1위</span>
          <b>{best.row.name} {d.category(best.row)} {d.stageLabel(best.row, best.row.from)} → {d.stageLabel(best.row, best.row.to)}</b>
          <em>+{power(best.row.gain)}</em><span>{num(best.row.gold!)} G</span>
          <AddButton d={d} line={best} className={c.add} />
        </div>}
        <div className={c.links}>
          <Missed d={d} />
          <PowerSteps current={p.power} goal={d.goal} change={g => { d.changeGoal(g); d.setAuto(true); }} brief />
          <Words />
        </div>
      </div>
      <div className={c.tools}><StageModes d={d} /><KindChips d={d} kind={d.kind} pick={d.setKind} /></div>
      <PendingStages d={d} />
      <div className={c.columns}>
        <Column d={d} title="골드로 올리기" lines={gold} grid note="숫자는 하나씩만 올렸을 때의 값입니다.">
          <select aria-label="골드 항목 순서" value={order} onChange={e => setOrder(e.target.value as Order)}>
            {(Object.keys(orders) as Order[]).map(k => <option key={k} value={k}>{orders[k]}</option>)}
          </select>
        </Column>
        <Column d={d} title="재료로 올리기" lines={material}
          note={"비법서·실링이나 같은 장비가 있어야 합니다." + (reach ? " 모두 끝까지 올리면 " + power(reach.power) + "." : "")} />
      </div>
    </>}
    <PlanBar d={d} always />
    <Details d={d} />
  </div>;
}
