import { useMemo, useState } from "react";
import { Check, ChevronDown, CircleHelp, ListTodo, LoaderCircle, RotateCcw, Sparkles } from "lucide-react";
import { checklist, companions, type Check as Item } from "@/lib/growth/checklist";
import { projectNaesil } from "@/lib/growth/projection";
import type { Collected, Profile } from "@/lib/growth/types";
import { Grade, power } from "./shared";
import s from "./planner.module.css";

function parseSigned(raw: string, max: number) {
  const cleaned = raw.replace(/[^0-9.\-]/g, "");
  if (!cleaned || cleaned === "-") return 0;
  const val = Number(cleaned);
  return Number.isFinite(val) ? Math.max(-max, Math.min(max, val)) : 0;
}

function Places({ names }: { names: string[] }) {
  if (names.length <= 6) return <small>{names.join(" · ")}</small>;
  return <details><summary>남은 곳 {names.length}군데</summary><small>{names.join(" · ")}</small></details>;
}

function Things({ items }: { items: Item[] }) {
  return <ul>{items.map(i => <li key={i.id}>
    <b>{i.name}</b><span>{i.now}</span>
    <div><strong>{i.left}</strong>{!!i.places?.length && <Places names={i.places} />}</div>
  </li>)}</ul>;
}

/** What the roster has left to do, all at once. Numbers after an upgrade belong to the table below.
 * folded: one line above the table until the reader opens it. */
export function NaesilPanel({ profile, collection, checking, folded }: { profile: Profile; collection?: Collected[]; checking?: boolean; folded?: boolean }) {
  const items = useMemo(() => checklist(profile, collection), [profile, collection]);
  const by = (status: Item["status"]) => items.filter(i => i.status === status);
  const todo = by("todo"), later = by("later"), done = by("done"), unknown = by("unknown");
  const groups = [...new Set(todo.map(i => i.group))];
  const counts = <>
    <span data-status="todo"><ListTodo size={14} />남은 것 <b>{todo.length}</b></span>
    <span data-status="done"><Check size={14} />완료 <b>{done.length}</b></span>
    {!!unknown.length && <span data-status="unknown"><CircleHelp size={14} />확인 불가 <b>{unknown.length}</b></span>}
    {checking && <span role="status"><LoaderCircle size={14} />원정대 확인 중</span>}
  </>;
  const body = <>
      <div className={s.checksTodo}>
        {groups.map(group => <div key={group} className={s.checkGroup}>
          <h4>{group}</h4>
          <Things items={todo.filter(i => i.group === group)} />
        </div>)}
        {!todo.length && <p>지금 바로 할 수 있는 항목은 모두 채웠습니다.</p>}
        {!!later.length && <div className={s.checkGroup} data-later="true">
          <h4>천천히 쌓이는 보상 <span>남은 것에 세지 않아요</span></h4>
          <Things items={later} />
        </div>}
      </div>
      <div className={s.checksRest}>
        {!!done.length && <ul className={s.checkDone} aria-label="완료한 항목">
          {done.map(i => <li key={i.id}><Check size={13} aria-hidden="true" />{i.name}<small>{i.now}</small></li>)}
        </ul>}
        {!!unknown.length && <ul className={s.checkDone} data-status="unknown" aria-label="확인할 수 없는 항목">
          {unknown.map(i => <li key={i.id}><CircleHelp size={13} aria-hidden="true" />{i.name}<small>{i.now} · {i.left}</small></li>)}
        </ul>}
        {!collection && !checking && <p>수집품 정보를 받지 못해 수집 항목은 뺐습니다.</p>}
        <details className={s.checkBasis}>
          <summary>동료 보너스와 읽는 방법</summary>
          <p>물약 · 모험의 서 · 호감도 보상은 게임이 합계를 보여 주지 않습니다. 공격력에서 구한 힘민지에서 원정대 레벨과 수집품 보상을 뺀 나머지이고,
            다 채운 값은 공식 수치가 아니라 조사한 원정대 3,451개의 최대치입니다.</p>
          <p>동료와 펫 도감은 공격력에 합쳐져 나와서, 원정대 캐릭터들의 공격력으로 합계를 거꾸로 계산합니다. 어떤 동료가 빠졌는지는 전투정보실에 없습니다.</p>
          <p>카드 대표 효과는 보유한 카드 중 가장 강한 하나가 원정대 전체에 적용됩니다. 전투정보실에 나오지 않아 공식 전투력에서 거꾸로 읽으며, 단계별 수치는
            <a href="https://cdn-lostark.game.onstove.com/uploadfiles/35c15406db4047128a3b30f1a4d3d107.html" target="_blank" rel="noreferrer">공식 수치표</a>를 따릅니다.</p>
          <table><thead><tr><th>등급</th><th>인원</th><th>1레벨</th><th>50</th><th>100</th><th>150</th></tr></thead>
            <tbody>{companions.map(c => <tr key={c.grade}><td><Grade name={c.grade} /></td><td>{c.count}명</td>
              {c.pct.map((n, i) => <td key={i}>+{n}%</td>)}</tr>)}</tbody></table>
          <p>동료 한 명당 캐릭터 기본 공격력이며 가장 높은 단계 하나만 적용됩니다. 표는 <a href="https://loaup.com/information/companion" target="_blank" rel="noreferrer">로아업 동료 정보</a>,
            수집 보상은 나무위키 표를 참고했고 업데이트로 바뀔 수 있습니다.</p>
        </details>
      </div>
  </>;
  return folded ? <details className={s.checksFold}>
    <summary className={s.checksHead}><h3>내실 점검</h3>{counts}<ChevronDown size={16} aria-hidden="true" /></summary>
    <div className={s.checks}>{body}</div>
  </details> : <section className={s.checks} aria-label="내실 점검"><div className={s.checksHead}>{counts}</div>{body}</section>;
}

export function ArkGridGemPanel({ profile, defaultOpen = false }: { profile: Profile; defaultOpen?: boolean }) {
  const [gemBoss, setGemBoss] = useState("");
  const [gemAdd, setGemAdd] = useState("");
  const [gemAtk, setGemAtk] = useState("");
  const result = useMemo(() => profile.role==="dealer" ? projectNaesil(profile,{
    arkGridBossPctDelta: parseSigned(gemBoss, 50),
    arkGridAddPctDelta: parseSigned(gemAdd, 50),
    arkGridAtkPctDelta: parseSigned(gemAtk, 50)
  }) : null, [profile, gemBoss, gemAdd, gemAtk]);
  if (!result) return null;
  const hasVal = !!(gemBoss || gemAdd || gemAtk);
  return (
    <details className={s.naesilBox} open={defaultOpen || undefined}>
      <summary className={s.gemSimSummary}>
        <span><Sparkles size={15} />아크 그리드 젬 효과 비교</span>
        <small>{hasVal ? `${result.gain >= 0 ? "+" : ""}${power(result.gain)} (${result.percent.toFixed(2)}%)` : "직접 입력"}</small>
      </summary>
      <div className={s.gemSimBody}>
        <p className={s.naesilNote}>
          코어 포인트는 그대로 두고 젬 효과의 증감만 따로 계산합니다.
        </p>
        <div className={s.gemSimInputs}>
          <input type="number" step="0.1" placeholder="보스 피해 +%" aria-label="아크 그리드 보스 피해 변화"
            value={gemBoss} onChange={e => setGemBoss(e.target.value)} />
          <input type="number" step="0.1" placeholder="추가 피해 +%" aria-label="아크 그리드 추가 피해 변화"
            value={gemAdd} onChange={e => setGemAdd(e.target.value)} />
          <input type="number" step="0.1" placeholder="공격력 +%" aria-label="아크 그리드 공격력 변화"
            value={gemAtk} onChange={e => setGemAtk(e.target.value)} />
        </div>
        <div className={s.naesilResult} data-active={hasVal && Math.abs(result.gain) > 0} aria-live="polite">
          <span>시뮬레이션 결과</span>
          <strong>{power(result.power)}</strong>
          <b className={result.gain >= 0 ? s.gain : s.over}>
            {result.gain >= 0 ? "+" : ""}{power(result.gain)} ({result.percent >= 0 ? "+" : ""}{result.percent.toFixed(2)}%)
          </b>
          {hasVal && (
            <button type="button" className={s.naesilReset} onClick={() => { setGemBoss(""); setGemAdd(""); setGemAtk(""); }}>
              <RotateCcw size={12} />초기화
            </button>
          )}
        </div>
      </div>
    </details>
  );
}
