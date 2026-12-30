import { useMemo } from "react";
import { ArrowRight, Check, CircleAlert, Coins, Flag, Gift, Hammer } from "lucide-react";
import { climb, materialReach, openRaids } from "@/lib/growth/route";
import { entries, rewardStep, rewardSteps, type Threshold } from "@/lib/growth/thresholds";
import { isProgress } from "@/lib/growth/types";
import type { Line } from "@/lib/growth/gem-groups";
import { Details, GridItem, KindChips, limitOf, Missed, NameLink, PendingStages, PlanBar, Portrait, PowerNote, StageModes, UpgradeItem, Words } from "./look-shared";
import { GemsView, GridView, PlanPanel } from "./dashboard-parts";
import { num, power } from "./shared";
import type { DashboardView } from "./use-dashboard";
import c from "./look-b.module.css";

const stops: Threshold[] = [...entries, ...rewardSteps].sort((a, b) => a.cut - b.cut);

/** Every cut as a line of stops: passed ones filled, the character in between, the goal marked. */
function Route({ d, aim }: { d: DashboardView; aim: (cut: number) => void }) {
  const { p, target } = d;
  const at = stops.filter(x => x.cut <= p.power).length;
  // Stops far behind say nothing new, so only the last two stay.
  const from = Math.max(0, Math.min(at - 2, stops.length - 7));
  return <section className={c.route}>
    <h2>어디까지 갈까요?</h2>
    <ol>
      {from > 0 && <li data-kind="more"><span>앞의 {from}곳은 지났습니다</span></li>}
      {stops.slice(from).map((x, i) => {
        const done = x.cut <= p.power;
        const here = from + i === at - 1 || (at === 0 && i === 0);
        const Icon = x.kind === "entry" ? Flag : Gift;
        return <li key={x.kind + x.cut} data-kind={x.kind} data-done={done} data-goal={target === x.cut}>
          {at === 0 && here && <div className={c.here}>지금 <b>{power(p.power)}</b></div>}
          <button type="button" disabled={done} aria-pressed={target === x.cut} onClick={() => aim(x.cut)}>
            <i aria-hidden="true">{done ? <Check size={12} /> : <Icon size={12} />}</i>
            <span>{x.label}</span><b>{num(x.cut)}</b>
          </button>
          {at > 0 && here && <div className={c.here}>지금 <b>{power(p.power)}</b></div>}
        </li>;
      })}
    </ol>
  </section>;
}

export function GuideResult({ d }: { d: DashboardView }) {
  const { p, plan, tab, target, groups, lines, chosenLines, unreachable, ranks, invalid } = d;
  const reach = useMemo(() => materialReach(p, groups), [p, groups]);
  const open = openRaids(p.power);
  const aim = (cut: number) => { d.changeGoal({ ...d.goal, mode: "target", target: String(cut) }); d.setAuto(true); };
  const stop = stops.find(x => x.cut === target);
  const goalName = stop?.label ?? (target ? "전투력 " + num(target) : "");
  const rank = (l: Line) => ranks.get(l.row.id) ?? (isProgress(l.row.kind) ? 1e4 - l.row.gain : 9e3);
  const picked = lines.filter(l => d.pickedOf(l).length).sort((a, b) => rank(a) - rank(b));
  const rest = lines.filter(l => !d.pickedOf(l).length).sort((a, b) => rank(a) - rank(b));
  const chosen = d.preview, whole = !d.kind;
  const steps = useMemo(() => {
    const rows = picked.map(l => l.members.filter(m => chosen.some(r => r.id === m.id)));
    const all = climb(p, rows.flat());
    return rows.map((_, i) => all[rows.slice(0, i + 1).flat().length - 1]);
    // The order only changes with the plan and the filter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, chosen, whole]);
  // The bar under the route speaks for the rows above it, which show the stages picked but not applied yet.
  const shown = d.changeCount ? d.previewTotal : plan;
  const first = [...chosenLines].sort((a, b) => rank(a) - rank(b))[0], done = target !== null && shown.power >= target;
  const short = target === null ? 0 : target - p.power;
  return <div className={c.view}>
    <section className={c.hero} aria-label="캐릭터 전투력">
      <Portrait p={p} size={64} />
      <div>
        <h1>{target !== null && short > 0 ? <>{goalName}까지 <mark>{num(Math.ceil(short))}</mark> 남았어요</>
          : target !== null ? "이미 목표보다 높아요" : d.budget ? "예산 안에서 가장 많이 올리는 순서예요"
          : d.next ? "어디까지 올릴지 골라 보세요" : "모든 레이드에 들어갈 수 있어요"}</h1>
        <p><NameLink p={p} /> · {p.job} · 아이템 레벨 {power(p.level)}</p>
      </div>
      <div className={c.now}><span>지금 전투력</span><strong>{power(p.power)}</strong><PowerNote d={d} /></div>
    </section>

    {d.gridSeen && <GridView d={d} />}
    {tab === "gems" && <GemsView d={d} />}
    {tab === "main" && <div className={c.layout}>
      <aside className={c.rail}>
        <Route d={d} aim={aim} />
        <div className={c.planBox}><PlanPanel d={d} /></div>
      </aside>
      <div className={c.main}>
        {first && <div className={c.sign}>
          <span>먼저 이것부터</span>
          <b>{first.row.name} {d.category(first.row)} <i>{d.stageLabel(first.row, first.row.from)} <ArrowRight size={18} /> {d.stageLabel(first.row, first.row.to)}</i></b>
          <p>전투력 +{power(first.row.gain)}{first.row.gold !== null && " · " + num(first.row.gold) + " 골드"}</p>
        </div>}

        <dl className={c.answers}>
          <div><dt><Flag size={18} />지금 갈 수 있는 곳</dt>
            <dd>{open.length ? open.map(r => r.name + " " + r.difficulty).join(", ") : "아직 입장할 수 있는 2부 레이드가 없습니다"}
              <small>게임이 정한 최소 입장 조건입니다. 파티 모집 기준은 더 높을 수 있습니다. 보상은 {rewardStep(p.power)}단계로 예상합니다.</small></dd></div>
          {target !== null && short > 0 && <div><dt><Coins size={18} />골드로 가면</dt>
            <dd>{unreachable ? <>{limitOf(d)} <b>{power(unreachable.maximum)}</b>까지입니다. {power(unreachable.short)}이 모자랍니다.</>
              : invalid || !chosenLines.length ? "아직 계획이 없습니다." : <><b>{num(plan.gold)} 골드</b>로 {chosenLines.length}가지를 올리면 됩니다.</>}
              <small>{plan.missing ? "가격이 없는 항목이 있어 실제로는 더 듭니다." : "재련과 마력 주입은 평균 비용입니다."}</small></dd></div>}
          {reach && <div><dt><Hammer size={18} />재료로 가면</dt>
            <dd>각인 슬롯과 연마를 모두 끝내면 <b>{power(reach.power)}</b>입니다.
              {target !== null && short > 0 && (reach.power >= target ? " 골드 강화 없이도 닿습니다." : " 이것만으로는 닿지 않습니다.")}
              <small>비법서·실링·같은 장비가 필요하고, 연마는 누를 때 골드가 조금 듭니다.</small></dd></div>}
          <div><dt><CircleAlert size={18} />놓친 것</dt>
            <dd><Missed d={d} className={c.link}>{(n, names) => n ? <>{names.slice(0, 3).join(", ")}{n > 3 && " 외 " + (n - 3) + "가지"} 보기</> : "모두 채웠습니다"}</Missed>
              <small>원정대 수집과 성장에서 아직 덜 채운 것입니다.</small></dd></div>
        </dl>

        <div className={c.listHead}>
          <h2>{target !== null && short > 0 ? goalName + "까지 올리는 순서" : "올리는 순서"}</h2>
          <Words />
        </div>
        <div className={c.tools}><StageModes d={d} /><KindChips d={d} kind={d.kind} pick={d.setKind} /></div>
        <PendingStages d={d} />
        {!!picked.length && <ol className={c.list}>
          {picked.map((line, i) => <UpgradeItem key={line.row.id} d={d} line={line} c={c} rank={ranks.get(line.row.id)} after={whole ? steps[i] : undefined} />)}
        </ol>}
        <div className={c.finish} data-done={done}>
          <Flag size={18} />
          {d.changeCount ? <b>고른 단계대로 하면 {power(d.previewTotal.power)}, 아직 계획에 반영하지 않았어요</b>
            : !chosenLines.length ? <b>아래에서 +를 누르면 계획에 들어갑니다</b>
            : unreachable ? <b>여기까지 {power(plan.power)}, {goalName}에는 못 미칩니다</b>
            : <b>여기까지 하면 {power(plan.power)}{done && ", " + goalName + "에 닿아요"}</b>}
          {!!chosenLines.length && <span>{shown.missing ? "가격 확인 필요" : num(shown.gold) + " 골드"}</span>}
        </div>
        <h2 className={c.restTitle}>그 밖에 올릴 수 있는 것 <span>{rest.length + (p.grid?.cores.length ? 1 : 0)}</span></h2>
        <ul className={c.list} data-rest="true">
          <GridItem d={d} c={c} />
          {rest.map(line => <UpgradeItem key={line.row.id} d={d} line={line} c={c} rank={ranks.get(line.row.id)} />)}
        </ul>
      </div>
    </div>}
    <PlanBar d={d} always={tab !== "main"} />
    <Details d={d} />
  </div>;
}
