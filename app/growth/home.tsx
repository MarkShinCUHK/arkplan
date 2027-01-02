import type { ReactNode } from "react";
import { ChevronRight, CircleAlert, Coins, Flag } from "lucide-react";
import { KindIcon, Recent } from "./result-parts";
import { PowerRun } from "./power-run";
import { toolList, type ToolId } from "./tools";
import { entries, raids, difficulties } from "@/lib/growth/thresholds";
import { num } from "./shared";
import { AdHome } from "./ads";
import { unofficial } from "../site";
import c from "./home.module.css";
import t from "./theme.module.css";

/* Plain links: next/link throws on a click in the built site (vinext), though it works on the dev server. */
/* eslint-disable @next/next/no-html-link-for-pages */

type Props = { search: ReactNode; feedback: ReactNode; open: (name: string) => void; tool: (id: ToolId) => void; accuracy: () => void;
  /** Whether the field holds a name, and whom it belongs to as soon as that is known. */
  typed: boolean; found?: { power: number }; checking?: boolean; ads: boolean };

function Tools({ tool }: Pick<Props, "tool">) {
  return <ul className={c.tools}>{toolList.map(x => <li key={x.id}>
    {/* A link, so that it opens in a new tab and a search engine finds the calculator. */}
    <a href={"/?tool=" + x.id} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); tool(x.id); }}><KindIcon kind={x.kind} size={18} />
      <span><b>{x.label}</b><small>{x.desc}</small></span><ChevronRight size={16} /></a>
  </li>)}</ul>;
}

function Foot({ accuracy }: Pick<Props, "accuracy">) {
  return <div className={c.foot}>
    <p>공식 전투정보실 기록을 읽고, 바꾼 뒤의 전투력은 예상치로 따로 보여 줍니다. <button type="button" onClick={accuracy}>얼마나 정확한가요?</button></p>
    <p>{unofficial} <a href="/guide">계산 방법</a> · <a href="/privacy">개인정보 안내</a></p>
  </div>;
}

const promises = [{ Icon: Coins, title: "골드당 많이 오르는 순서" }, { Icon: Flag, title: "지금 갈 수 있는 레이드" }, { Icon: CircleAlert, title: "놓치고 있던 것" }];

function Cuts() {
  return <table className={c.cuts}>
    <thead><tr><th />{difficulties.map(x => <th key={x}>{x}</th>)}</tr></thead>
    <tbody>{raids.map(r => <tr key={r.name}><th>{r.name}</th>{difficulties.map((x, i) =>
      <td key={x} data-top={r.cuts[i] === entries[entries.length - 1].cut}>{r.cuts[i] ? num(r.cuts[i]) : "-"}</td>)}</tr>)}</tbody>
  </table>;
}

/** The run on top, the search under it, and everything else of the page still on the same screen. */
export function Home({ search, feedback, open, tool, accuracy, typed, found, checking, ads }: Props) {
  return <div className={c.home + " " + c.oneScreen}>
    <section className={t.band + " " + c.stage + " " + c.strategy}>
      <PowerRun now={found?.power} typed={typed} checking={checking} />
      <h1>스펙업, <em>효율 좋은 순서</em>대로</h1>
      <div className={c.big}>{search}{feedback}<ul className={c.three}>{promises.map(({ Icon, title }) => <li key={title}><Icon size={16} />{title}</li>)}</ul></div>
    </section>
    <Recent open={open} />
    <div className={c.pair}>
      <section>
        <h2>캐릭터 없이 쓰는 계산기</h2>
        <Tools tool={tool} />
      </section>
      <section><h2>레이드 입장 전투력</h2><Cuts /></section>
    </div>
    <Foot accuracy={accuracy} />
    {ads && <AdHome />}
  </div>;
}
