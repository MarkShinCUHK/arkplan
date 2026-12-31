import type { ReactNode } from "react";
import { ChevronRight, CircleAlert, Coins, Flag } from "lucide-react";
import type { Look } from "./look";
import { KindIcon, Recent, Words } from "./look-shared";
import { PowerRun } from "./power-run";
import { Ruler } from "./ruler";
import { toolList, type ToolId } from "./tools";
import { entries, raids, difficulties } from "@/lib/growth/thresholds";
import { num } from "./shared";
import c from "./look-home.module.css";
import t from "./look.module.css";

type Props = { search: ReactNode; feedback: ReactNode; open: (name: string) => void; tool: (id: ToolId) => void; accuracy: () => void;
  /** Whether the field holds a name, and whom it belongs to as soon as that is known. */
  typed: boolean; found?: { power: number }; checking?: boolean };

function Tools({ tool, plain }: { tool: Props["tool"]; plain?: boolean }) {
  return <ul className={c.tools}>{toolList.map(x => <li key={x.id}>
    <button type="button" onClick={() => tool(x.id)}><KindIcon kind={x.kind} size={18} />
      <span><b>{x.label}</b><small>{plain ? x.plain : x.desc}</small></span><ChevronRight size={16} /></button>
  </li>)}</ul>;
}

function Accuracy({ accuracy }: Pick<Props, "accuracy">) {
  return <p className={c.accuracy}>공식 전투정보실 기록을 읽고, 바꾼 뒤의 전투력은 예상치로 따로 보여 줍니다. <button type="button" onClick={accuracy}>얼마나 정확한가요?</button></p>;
}

function ScouterHome({ search, feedback, open, tool, accuracy }: Props) {
  return <div className={c.scouter}>
    <section className={t.band + " " + c.stage}>
      <h1>내 전투력, 어디까지 갈 수 있을까</h1>
      <div className={c.big}>{search}{feedback}</div>
      <Ruler />
    </section>
    <Recent open={open} />
    <section><h2>캐릭터 없이 쓰는 계산기</h2><Tools tool={tool} /></section>
    <Accuracy accuracy={accuracy} />
  </div>;
}

function GuideHome({ search, feedback, open, tool, accuracy }: Props) {
  return <div className={c.guide}>
    <section className={c.ask}>
      <h1>캐릭터 이름만 알려 주세요</h1>
      <div className={c.big}>{search}{feedback}</div>
      <ul className={c.promise}>
        <li><Flag size={20} /><b>지금 갈 수 있는 레이드</b><span>다음 레이드까지 얼마나 남았는지도 나옵니다</span></li>
        <li><Coins size={20} /><b>가장 싸게 올리는 순서</b><span>무엇을 몇 단계까지, 골드는 얼마인지</span></li>
        <li><CircleAlert size={20} /><b>놓치고 있던 것</b><span>원정대 수집과 성장에서 덜 채운 항목</span></li>
      </ul>
    </section>
    <Recent open={open} />
    <section>
      <div className={c.titleRow}><h2>캐릭터 없이도 계산할 수 있어요</h2><Words /></div>
      <Tools tool={tool} plain />
    </section>
    <Accuracy accuracy={accuracy} />
  </div>;
}

const promises = [
  { Icon: Flag, title: "지금 갈 수 있는 레이드", text: "다음 레이드까지 얼마나 남았는지" },
  { Icon: Coins, title: "가장 싸게 올리는 순서", text: "무엇을 몇 단계까지, 골드는 얼마인지" },
  { Icon: CircleAlert, title: "놓치고 있던 것", text: "원정대에서 아직 덜 채운 항목" }
];

function Cuts() {
  return <table className={c.cuts}>
    <thead><tr><th />{difficulties.map(x => <th key={x}>{x}</th>)}</tr></thead>
    <tbody>{raids.map(r => <tr key={r.name}><th>{r.name}</th>{difficulties.map((x, i) =>
      <td key={x} data-top={r.cuts[i] === entries[entries.length - 1].cut}>{r.cuts[i] ? num(r.cuts[i]) : "-"}</td>)}</tr>)}</tbody>
  </table>;
}

/** The question first, with the run that asks it again and answers once a name is typed, then what else the result will hold. */
function StrategyHome({ search, feedback, open, tool, accuracy, typed, found, checking }: Props) {
  return <div className={c.scouter}>
    <section className={t.band + " " + c.stage + " " + c.strategy}>
      <h1>내 전투력, <em>어디까지</em> 갈 수 있을까</h1>
      <div className={c.big}>{search}{feedback}</div>
      <PowerRun now={found?.power} typed={typed} checking={checking} />
      <ul className={c.three}>{promises.map(({ Icon, title, text }) => <li key={title}><Icon size={19} /><b>{title}</b><span>{text}</span></li>)}</ul>
    </section>
    <Recent open={open} />
    <div className={c.pair}>
      <section>
        <div className={c.titleRow}><h2>캐릭터 없이 쓰는 계산기</h2><Words className={c.word} /></div>
        <Tools tool={tool} plain />
      </section>
      <section><h2>레이드 입장 전투력</h2><Cuts /></section>
    </div>
    <Accuracy accuracy={accuracy} />
  </div>;
}

function BoardHome({ search, feedback, open, tool, accuracy }: Props) {
  return <div className={c.board}>
    <section className={c.field}>
      <div><h1>장비창을 열면<br />올릴 곳이 보입니다</h1><p>부위마다 무엇을 올릴 수 있고, 얼마나 오르고, 얼마가 드는지 한 화면에 펼칩니다.</p></div>
      <div className={c.big}>{search}{feedback}</div>
    </section>
    <Recent open={open} />
    <div className={c.pair}>
      <section><h2>캐릭터 없이 쓰는 계산기</h2><Tools tool={tool} plain /></section>
      <section>
        <h2>레이드 입장 전투력</h2>
        <Cuts />
        <div className={c.wordsRow}><Words /></div>
      </section>
    </div>
    <Accuracy accuracy={accuracy} />
  </div>;
}

export function LookHome({ look, ...props }: Props & { look: Look }) {
  if (look === "e") return <StrategyHome {...props} />;
  if (look === "a" || look === "d") return <ScouterHome {...props} />;
  return look === "b" ? <GuideHome {...props} /> : <BoardHome {...props} />;
}
