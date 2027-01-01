import { Check, ChevronRight, ExternalLink, Minus, Plus } from "lucide-react";
import { gemPlan, type Line } from "@/lib/growth/gem-groups";
import { Mark, num, power } from "./shared";
import s from "./planner.module.css";

/** One table row for all gems of a level that take the same step. */
export function GemLine({ line, picked, gain, source, selected, pending, focused, edit, aim, add, remove }: {
  line: Line; picked: number; gain: number; source: string; selected: ReadonlyMap<string, number>; pending: boolean; focused: boolean;
  edit: () => void; aim: (to: number) => void; add: () => void; remove: () => void;
}) {
  const { row: r, members } = line;
  const n = members.length, title = r.from + "레벨 보석 " + r.to + "레벨로";
  return <tr id={r.id} data-picked={picked > 0} data-focus={focused}>
    <td><button className={s.item} onClick={edit} title={r.detail}>
      <Mark row={r} /><span>
        <b className={s.popTitle}>{r.name}<ExternalLink size={11} className={s.popIcon} aria-hidden="true" /></b>
        <small data-kind="gem">{source} {n}개</small>
      </span>
    </button></td>
    <td><div className={s.target} data-pending={pending}>
      <span>{r.from}<ChevronRight size={13} /></span>
      <select aria-label={r.name + " 목표"} value={r.to} onChange={e => aim(Number(e.target.value))}>
        {Array.from({ length: r.max - r.min + 1 }, (_, i) => <option key={i} value={i + r.min}>{i + r.min}</option>)}
      </select>
    </div>
      {r.max > r.min && <button className={s.expand} aria-label={r.name + " 단계 비교"} onClick={edit}>
        단계 비교<ExternalLink size={11} className={s.popIcon} aria-hidden="true" />
      </button>}
      {picked > 0 && <small className={s.oldTarget}>계획: {gemPlan(line, selected).summary}</small>}
    </td>
    <td><b className={s.gain}>+{power(r.gain)}</b><small>{n > 1 ? n + "개 +" + power(gain) : power(r.power)}</small></td>
    <td><button className={s.price} onClick={edit} title={r.detail}>
      {r.gold !== null ? num(r.gold) : "가격 입력"}
      <small>{r.gold === null ? "시세 확인 필요" : n > 1 ? n + "개 " + num(r.gold * n) : r.manual ? "직접 입력" : r.source ?? "최저가"}</small>
    </button></td>
    <td>{r.efficiency !== null ? num(r.efficiency) : "-"}</td>
    <td>{n === 1 ? <button className={s.pick} aria-pressed={!!picked} aria-label={title + (picked ? " 빼기" : " 담기")}
      title={picked ? "계획에서 빼기" : "계획에 담기"} onClick={picked ? remove : add}>
      {picked ? <Check size={16} /> : <Plus size={16} />}
    </button> : <div className={s.counter} role="group" aria-label={title + " 담은 개수"}>
      <button aria-label="1개 빼기" disabled={!picked} onClick={remove}><Minus size={14} /></button>
      <b aria-live="polite">{picked}<small>/{n}</small></b>
      <button aria-label={r.to + "레벨 1개 담기"} title={r.to + "레벨 1개 담기"} disabled={picked === n} onClick={add}><Plus size={14} /></button>
    </div>}</td>
  </tr>;
}
