import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, ImageUp, MonitorUp } from "lucide-react";
import { effectName, grades, kinds, type Effect } from "@/lib/growth/infusion";
import type { InfusionReading } from "@/lib/growth/infusion-vision";
import { lastPhase } from "@/lib/growth/options";
import { itemOf, lineWorth, mostRerolls, transmuteAdvice, transmuteTable, usualWorth, type Advice, type Cell, type Outcome } from "@/lib/growth/transmute-advice";
import { slots, type Profile } from "@/lib/growth/types";
import { cellText, lineText, object, odds, orderText, reasonsFor } from "./transmute-words";
import { canShare } from "./use-gem-scan";
import { useInfusionScan } from "./use-infusion-scan";
import s from "./planner.module.css";
import t from "./transmute.module.css";

/** A line that is not chosen yet has the kind and the grade -1. */
const blank: Effect = { kind: -1, grade: -1 };
const blanks = [blank, blank, blank];
const chosen = (lines: Effect[]) => lines.every(x => x.kind >= 0 && x.grade >= 0);
/** Whole percents are enough to decide by, but a small chance is not 0%. */
const percent = (n: number) => (100 * n).toLocaleString("ko-KR", n < .1 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: 0 }) + "%";

type State = {
  slot: number; phase: number; lines: Effect[]; left: number;
  /** Null until it is read or chosen: then the lines of the character count. */
  saved: Effect[] | null; stock: number | null;
  /** The lines on the screen are the saved ones, so there is nothing to decide. */
  kept: boolean;
  /** Read from a picture or the screen, not chosen by hand. */
  read: boolean;
  /** The kind of item read last. */
  part: number | null;
};

/** Takes over what was read, and leaves what could not be read as it was. */
function readInto(now: State, r: InfusionReading, profile?: Profile): State {
  const lines = r.lines.map(line => line ?? blank), known = r.kept && chosen(lines) ? lines : r.saved;
  const phase = r.phase ?? now.phase;
  // Two rings look the same, so a pair is only decided again when there is something to go by.
  const slot = r.part === null || r.part === now.part && !known ? now.slot : itemOf(r.part, profile, r.phase, known);
  return { slot, phase, lines, left: r.left ?? (r.kept ? 0 : now.left || mostRerolls), saved: known ?? (slot === now.slot ? now.saved : null),
    stock: r.stock ?? now.stock, kept: !!r.kept, read: true, part: r.part ?? now.part };
}

function Lines({ title, lines, support, change, children }: {
  title: string; lines: Effect[]; support: boolean; change: (lines: Effect[]) => void;
  /** What stands under the kind or the grade of a line. */
  children?: (cell: Cell) => { best: boolean; text: React.ReactNode } | undefined;
}) {
  return <div className={t.lines} data-plain={!children || undefined} role="group" aria-label={title}>{lines.map((x, line) => {
    const set = (part: Partial<Effect>) => change(lines.map((y, i) => i === line ? { ...y, ...part } : y));
    const box = (field: Cell["field"], select: React.ReactNode) => {
      const note = children?.({ line, field });
      return <div className={t.cell} data-best={note?.best || undefined}>{select}{note && <small>{note.text}</small>}</div>;
    };
    return <div key={line}><b aria-hidden="true">{line + 1}</b>
      {box("kind", <select aria-label={title + " " + lineText(line) + " 종류"} value={x.kind} onChange={e => set({ kind: +e.target.value })}>
        {x.kind < 0 && <option value={-1} disabled>종류 선택</option>}
        {kinds.map((name, kind) => <option key={name} value={kind}>{effectName(kind, support)}</option>)}
      </select>)}
      {box("grade", <select aria-label={title + " " + lineText(line) + " 등급"} value={x.grade} data-grade={x.grade} onChange={e => set({ grade: +e.target.value })}>
        {x.grade < 0 && <option value={-1} disabled>등급 선택</option>}
        {grades.map((name, grade) => <option key={name} value={grade}>{name}</option>).reverse()}
      </select>)}
    </div>; })}</div>;
}

const nextText = (next: Outcome["next"], now: Cell) => next === "save" ? "저장" : next === "drop" ? "다시 주입"
  : next.line === now.line && next.field === now.field ? "한 번 더" : cellText(next);

/** What the recommended cell can turn into, and what to do after each. */
function Outcomes({ advice, lines, support, amount }: { advice: Advice; lines: Effect[]; support: boolean; amount: (n: number) => string }) {
  const { best, outcomes } = advice;
  if (typeof best === "string") return null;
  const now = lines[best.line], kind = best.field === "kind";
  // The best result first, as a player hopes for it.
  const rows = kind ? outcomes : [...outcomes].reverse();
  return <table className={t.outcomes}>
    <caption>{object(cellText(best))} 바꾸면</caption>
    <thead><tr><th>나오는 {kind ? "종류" : "등급"}</th><th>확률</th><th>저장하면</th><th>그다음</th></tr></thead>
    <tbody>{rows.map(o => <tr key={o.value} data-same={(kind ? o.value === now.kind : o.value === now.grade) || undefined}>
      <th scope="row">{kind ? o.value < 0 ? "마나·방어력" : effectName(o.value, support) : <span data-grade={o.value}>{grades[o.value]}</span>}</th>
      <td>{odds(o.chance)}</td><td data-down={o.total < advice.save - 1e-6 || undefined}>{amount(o.total)}</td><td>{nextText(o.next, best)}</td>
    </tr>)}</tbody>
  </table>;
}

/** Tells which cell of the infusion on the screen to transmute, and why. */
export function TransmuteTab({ profile, active }: { profile?: Profile; active: boolean }) {
  const [state, setState] = useState<State>(() => ({ slot: 26, phase: 0, lines: blanks, left: mostRerolls, saved: null, stock: null, kept: false, read: false, part: null }));
  const { scan, share, stop, picture } = useInfusionScan(reading => setState(now => readInto(now, reading, profile)));
  const input = useRef<HTMLInputElement>(null);
  // The server draws this page too and cannot know. Only phones lack it.
  const shares = useSyncExternalStore(() => () => {}, canShare, () => true);
  const change = (part: Partial<State>) => setState(now => ({ ...now, ...part }));
  const { slot, lines, left, stock, kept } = state, support = profile?.role === "support", role = profile?.role ?? "dealer";
  const gear = profile?.gear.find(g => g.id === slot), phase = state.phase || Math.max(1, gear?.phase ?? 1);
  const own = gear?.effects?.length === 3 ? gear.effects : null, saved = state.saved ?? own ?? blanks;
  const exact = useMemo(() => profile ? lineWorth(profile, slot, phase) : null, [profile, slot, phase]);
  const worth = useMemo(() => exact ?? usualWorth(slot, phase, role), [exact, slot, phase, role]);
  const table = useMemo(() => transmuteTable(worth, saved), [worth, saved]);
  const turns = Math.min(left, stock ?? left), ready = chosen(lines);
  const advice = useMemo(() => ready ? transmuteAdvice(table, lines, turns) : null, [table, lines, turns, ready]);
  const amount = (n: number) => (n > 0 ? "+" : "") + n.toLocaleString("ko-KR", exact ? { minimumFractionDigits: 1, maximumFractionDigits: 1 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (exact ? "점" : "%");
  const best = advice && !kept && !advice.spare && typeof advice.best !== "string" ? advice.best : null;
  const live = scan.mode === "live", idle = scan.mode === "idle";

  useEffect(() => {
    if (!active || live) return;
    function paste(event: ClipboardEvent) {
      const file = [...(event.clipboardData?.files ?? [])].find(f => f.type.startsWith("image/"));
      if (file) { event.preventDefault(); void picture(file); }
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [active, live, picture]);

  const status = scan.mode === "opening" ? "공유할 게임 화면을 골라 주세요." : scan.mode === "picture" ? "사진을 읽고 있어요."
    : live ? !scan.found ? "마력 주입 화면을 찾고 있어요. 게임에서 마력 주입을 열어 주세요."
      : scan.hidden?.length ? scan.hidden.map(lineText).join(", ") + "이 가려져 있어요. 마우스나 안내창을 치워 주세요." : "화면을 읽고 있어요. 변성할 때마다 바로 바뀌어요." : scan.message ?? (state.read ? "화면에서 읽었어요. 잘못 읽은 칸이 있으면 눌러서 고치세요." : undefined);

  return <div className={t.tab}>
    <section className={t.panel} aria-label="지금 나온 옵션">
      <div className={t.head}>
        <label>부위<select value={slot} onChange={e => change({ slot: +e.target.value, phase: 0, saved: null, part: null })}>
          {[6, 7, 8, 9, 10, 26, 35, 37].map(id => <option key={id} value={id}>{slots[id]}</option>)}</select></label>
        <label>위상<select value={phase} onChange={e => change({ phase: +e.target.value })}>
          {Array.from({ length: lastPhase }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
        <div className={t.actions}>
          {live ? <button className={s.primary} onClick={() => stop()}><Check size={16} />읽기 종료</button>
            : <>{shares && <button className={s.primary} disabled={!idle} onClick={() => void share()}><MonitorUp size={16} />화면 공유로 읽기</button>}
              <button className={t.outline} disabled={!idle} onClick={() => input.current?.click()}><ImageUp size={16} />스크린샷</button></>}
          <input ref={input} type="file" accept="image/*" hidden aria-label="마력 주입 스크린샷" onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void picture(file);
          }} />
        </div>
      </div>
      <p className={t.status} role="status" data-wait={live && !scan.found || undefined}>{status || "게임 화면을 공유하거나, 스크린샷을 찍고 여기에 붙여넣기(Ctrl+V) 하세요. 직접 골라도 돼요."}</p>
      <Lines title="새 옵션" lines={lines} support={support} change={next => change({ lines: next, kept: false })}>{({ line, field }) => {
        const cell = advice && !kept ? advice.cells.find(c => c.line === line && c.field === field) : undefined;
        if (!cell) return;
        const here = best?.line === line && best.field === field;
        return { best: here, text: <>{here && "여기 변성 · "}평균 {amount(cell.mean)}</> };
      }}</Lines>
      <div className={t.turns}>
        <span>남은 변성</span><div className={s.segment} role="group" aria-label="남은 변성">{[3, 2, 1, 0].map(n =>
          <button key={n} aria-pressed={left === n} onClick={() => change({ left: n, kept: false })}>{n}회</button>)}</div>
        <label>가진 제어기<input inputMode="numeric" aria-label="가진 제어기" placeholder="충분" value={stock ?? ""} onChange={e => {
          const raw = e.target.value.replace(/\D/g, "").slice(0, 4);
          change({ stock: raw ? +raw : null });
        }} /></label>
      </div>
      <h3>저장된 옵션 <small>{state.saved ? "새 옵션을 저장하면 사라져요" : own ? profile!.name + " 장비에서 불러왔어요" : "골라 두면 저장할지도 알려 드려요"}</small></h3>
      <Lines title="저장된 옵션" lines={saved} support={support} change={next => change({ saved: next })} />
    </section>

    <section className={t.verdict} aria-live="polite" aria-label="추천">
      {!advice ? <><h2>어느 칸을 변성할지 바로 알려 드려요</h2>
        <ol><li>게임에서 마력 주입을 하고, 저장하기 전에 멈추세요.</li>
          <li>화면 공유를 누르고 로스트아크 창을 고르세요. 전체 화면이면 테두리 없는 창 모드로 바꿔 주세요.</li>
          <li>나온 세 줄과 남은 횟수를 읽어서 가장 좋은 칸을 보여 줘요. 변성할 때마다 다시 계산해요.</li></ol></>
        : kept ? <><h2>저장된 옵션이에요</h2><p>새로 주입하면 어느 칸을 변성할지 바로 보여 드려요.</p></>
        : <><h2>{orderText(advice)}</h2>
          <dl>
            <div><dt>지금 저장하면</dt><dd data-down={advice.save < 0 || undefined}>{amount(advice.save)}</dd></div>
            {typeof advice.best !== "string" && <><div><dt>변성하면 평균</dt><dd data-up>{amount(advice.best.mean)}</dd></div>
              <div><dt>지금보다 좋아질 확률</dt><dd>{percent(advice.better)}</dd></div>
              <div><dt>지금보다 나빠질 확률</dt><dd>{percent(advice.worse)}</dd></div></>}
            {typeof advice.best === "string" && <div><dt>새로 한 번 주입해서 이보다 좋을 확률</dt><dd>{percent(advice.beaten)}</dd></div>}
          </dl></>}
    </section>

    {advice && !kept && <section className={t.why} aria-label="추천한 이유">
      <h3>왜 이걸 추천하나요?</h3>
      <ul>{reasonsFor(advice, lines, worth, turns, { amount, support }).map(text => <li key={text}>{text}</li>)}</ul>
      <Outcomes advice={advice} lines={lines} support={support} amount={amount} />
      <p>{exact ? "저장된 옵션과 비교한 전투력이에요." : profile ? "장비 옵션을 확인할 수 없어 평균 캐릭터 기준 %예요." : "지금은 평균 딜러 기준 %예요. 닉네임을 조회하면 내 점수로 나와요."} 공식 확률표로 남은 변성의 모든 경우를 계산했어요.</p>
    </section>}
  </div>;
}
