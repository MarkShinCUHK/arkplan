import type { CSSProperties } from "react";
import { flagTiers, linePlace } from "@/lib/growth/power-line";
import { allCuts, entries, raids, rewardSteps, type Threshold } from "@/lib/growth/thresholds";
import { Count, passes, sweep } from "./gauge";
import { num } from "./shared";
import c from "./power-line.module.css";

/** Widths the steps are worked out for: a phone, and a tablet held upright. */
const phone = 290, tablet = 560;
const low = { entry: flagTiers(entries, phone), reward: flagTiers(rewardSteps, phone) };
const mid = { entry: flagTiers(entries, tablet), reward: flagTiers(rewardSteps, tablet) };
const steps = (tiers: number[]) => Math.max(...tiers) + 1;

/** One line from zero, true to scale, with raids above and rewards below. It fills up to the character that was typed. */
export function PowerLine({ name, now, checking }: { name?: string; now?: number; checking?: boolean }) {
  const at = now === undefined ? 0 : linePlace(now), next = now === undefined ? undefined : allCuts.find(t => t.cut > now);

  function marks(list: Threshold[], kind: Threshold["kind"]) {
    const all = list.map((t, i) => {
      const space = t.label.lastIndexOf(" "), done = now !== undefined && t.cut <= now;
      return { t, done, word: t.label.slice(space + 1), props: {
        "data-done": done || undefined, "data-next": t === next || undefined,
        style: {
          left: linePlace(t.cut) * 100 + "%", "--wait": done ? passes(linePlace(t.cut) / at) + "ms" : undefined,
          "--row": kind === "entry" ? raids.length - 1 - raids.findIndex(r => t.label.startsWith(r.name)) : 0,
          "--mid": mid[kind][i], "--low": low[kind][i]
        } as CSSProperties
      } };
    });
    return <div className={c.marks} data-kind={kind}>
      {all.map(({ t, props }) => <i key={t.cut} {...props} />)}
      {all.map(({ t, word, props }) => <span key={t.cut} {...props} data-last={t === allCuts[allCuts.length - 1] || undefined} title={t.label + " " + num(t.cut)}>
        <b>{num(t.cut)}</b> <small>{word}</small></span>)}
    </div>;
  }

  return <div className={c.line} data-on={now !== undefined || undefined} data-checking={checking || undefined} role="group" aria-label="레이드 입장 전투력과 보상 구간"
    style={{ "--sweep": sweep + "ms", "--rows": raids.length, "--mid-up": steps(mid.entry), "--low-up": steps(low.entry),
      "--mid-down": steps(mid.reward), "--low-down": steps(low.reward) } as CSSProperties}>
    <div className={c.heads} aria-hidden="true">{raids.map(r => <span key={r.name}>{r.name}</span>)}<span>보상 구간</span></div>
    <div className={c.scale}>
      {marks(entries, "entry")}
      <div className={c.track}><div><i style={{ transform: `scaleX(${at})` }} /></div><b style={{ transform: `translateX(${at * 100}%)` }} /></div>
      {marks(rewardSteps, "reward")}
      <div className={c.read} aria-hidden="true">{now !== undefined
        ? <div key={name}><span>{name}</span><strong><Count value={now} run /></strong>
          <span>{next ? <>{next.label}까지 <b>{num(Math.ceil(next.cut - now))}</b></> : "모든 구간을 넘었어요"}</span></div>
        : <p>{checking ? "전투력을 확인하고 있어요" : <><span>캐릭터명을 입력하면 내 전투력까지 채워져요</span><span>위는 레이드 입장,<br />아래는 보상 구간</span></>}</p>}</div>
    </div>
  </div>;
}
