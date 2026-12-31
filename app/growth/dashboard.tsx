import Image from "next/image";
import {
   ArrowRight, Check, CirclePlus, Coins, ExternalLink, Swords, TrendingUp
} from "lucide-react";
import { type Snapshot } from "@/lib/growth/types";
import { type Comparison } from "@/lib/growth/cost";
import { label, ModelLink, power } from "./shared";
import { PowerSteps } from "./goal";
import { formatStage, useDashboard, type DashboardProps, type DashboardView } from "./use-dashboard";
import { ScouterResult } from "./look-a";
import { GuideResult } from "./look-b";
import { BoardResult } from "./look-c";
import { FullResult } from "./look-d";
import { StrategyResult } from "./look-e";
import { CostDialog } from "./cost-dialog";
import { Comparisons, GemsView, GridView, PlanPanel } from "./dashboard-parts";
import s from "./planner.module.css";

function updated(date: string | null) {
  if (!date) return "미수신";
  return new Date(date).toLocaleString("ko-KR", {
    month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
    hour12: false, timeZone: "Asia/Seoul"
  });
}

export function Dashboard(props: DashboardProps) {
  const d = useDashboard(props);
  if (props.look === "a") return <ScouterResult d={d} />;
  if (props.look === "b") return <GuideResult d={d} />;
  if (props.look === "c") return <BoardResult d={d} />;
  if (props.look === "d") return <FullResult d={d} />;
  if (props.look === "e") return <StrategyResult d={d} />;
  return <Classic d={d} />;
}

/** The design that is live now. */
function Classic({ d }: { d: DashboardView }) {
  const { p, market, model, goal, setAuto, reuse, gridSeen, setEditing, limit, chosen, selected, plan,
    editingRow, editingPaths, best, top, changeGoal, pin, toggle, applyPath, setPrice, data, settings,
    compare, showPolish, tab, checking } = d;

  return (
    <>
      <section className={s.profile} aria-label="캐릭터 현황">
        <div className={s.identity}>
          {p.portrait && <div className={s.portrait}
            data-portrait={p.job === "도화가" || p.job === "기상술사" || p.job === "환수사" ? "yozz" : p.job === "차원술사" ? "dim" : undefined}>
            <Image unoptimized width={86} height={86} alt="" src={p.portrait} />
          </div>}
          <div>
            <div className={s.server}>{p.server} · {p.job}</div>
            <h1><a target="_blank" rel="noreferrer" href={"https://lostark.game.onstove.com/Profile/Character/" + encodeURIComponent(p.name)}>
              {p.name}<ExternalLink size={14} /></a></h1>
            <div>{p.style} · {p.role === "support" ? "서포터" : "딜러"}</div>
          </div>
        </div>
        <div className={s.metric}><span>아이템 레벨</span><strong>{power(p.level)}</strong>
          {plan.level !== p.level && <small>변경 후 {power(plan.level)}</small>}</div>
        <div className={s.metric}><span><Swords size={14} />현재 전투력</span><strong>{power(p.power)}</strong>
          <small>{p.recorded ? <>지금 장비로 계산 · {p.recorded.changed.join("·")==="재련" ? "재련" : p.recorded.changed.join("·")+" 변경"} 전 공식 기록 {power(p.recorded.power)}{p.recorded.fitted && " (추정)"}</> : "공식 전투정보실"}</small></div>
        <ArrowRight className={s.forward} data-note={p.recorded && ""} size={20} />
        <div className={s.metric}><span><TrendingUp size={15} />변경 후 예상 전투력</span>
          <strong>{power(plan.power)}</strong><small>+{power(plan.gain)} ({plan.percent.toFixed(2)}%)</small></div>
      </section>

      <div className={s.scoreSource} role="status">
        {model ? <>장비 기준 추정 <b>{power(model.before.power)}</b> · lostark-score</> :
          <>기존 추정식 · {p.role==="dealer" ? "장착 비율" : "로아스플릿"}</>}
        {checking && " · 원정대 확인 중"}
      </div>
      <PowerSteps current={p.power} goal={goal} change={next => { changeGoal(next); setAuto(true); }} />
      <div className={s.layout}>
        {gridSeen && <GridView d={d} />}
        {tab === "grid" ? null : tab === "gems" ? <GemsView d={d} /> : <Comparisons d={d} />}

        <aside className={s.side} data-below={tab === "grid"}>
          <PlanPanel d={d} />
          <section className={s.highlights}>
            <h3><TrendingUp size={17} />먼저 볼 항목</h3>
            {best && <Highlight title="가성비 1위" row={best} p={p} click={r => selected.get(r.id) === r.to ? toggle(r) : pin(r)}
              picked={chosen.some(r => r.id === best.id && r.to === best.to)} />}
            {top && <Highlight title="상승량 1위 · 내실" row={top} p={p} click={r => selected.get(r.id) === r.to ? toggle(r) : pin(r)} picked={selected.get(top.id) === top.to} />}
          </section>
          <div className={s.foot}>
            <div><Coins size={14} />시세 갱신 (KST)</div>
            재료 {updated(market.updated)} · 보석 {updated(market.gemsUpdated??null)}<br />유각 {updated(market.booksUpdated)}
          </div>
        </aside>
      </div>
      <footer className={s.foot}>{!model && p.role==="support" && <><ModelLink /> · </>} 캐릭터 및 아이템 이미지 © Smilegate RPG · 시세 LOST ARK Open API</footer>
      {editingRow && <CostDialog row={editingRow} close={() => setEditing("")} limit={limit} compare={compare} showPolish={showPolish}
        data={data} reuse={reuse} deepCraft={settings.deepCraft} paths={editingPaths} apply={r => { applyPath(r); setEditing(""); }}
        change={n => { setPrice(editingRow, n); setEditing(""); }} />}
    </>
  );
}

function Highlight({ title, row, p, click, picked }: {
  title: string; row: Comparison; p: Snapshot["profile"]; click: (row: Comparison) => void; picked: boolean;
}) {
  const suffix = row.kind === "avatar" || row.kind === "core" ? "" : row.kind === "gem" ? "레벨" : "단계";
  return (
    <button className={s.highlight} aria-pressed={picked} onClick={() => click(row)}
      aria-label={title + " " + label(row) + (picked ? " 빼기" : " 담기")}>
      <span><small>{title}</small><b>{label(row)}</b><small>{formatStage(p, row, row.from)} → {formatStage(p, row, row.to)}{suffix}</small></span>
      <strong>+{power(row.gain)}</strong>
      {picked ? <Check size={16} /> : <CirclePlus size={16} />}
    </button>
  );
}
