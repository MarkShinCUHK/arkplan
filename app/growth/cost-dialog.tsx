import { useState } from "react";
import {
   Plus, RotateCcw, Sparkles
} from "lucide-react";
import { categories, isProgress, isRelic, type Snapshot } from "@/lib/growth/types";
import { lastPolish, polishAt } from "@/lib/growth/polish-stages";
import { tuningOf } from "@/lib/growth/tune";
import { type Comparison } from "@/lib/growth/cost";
import { gemCost } from "@/lib/growth/gems";
import { inSpan, type Span } from "@/lib/growth/stages";
import { money } from "./refine-controls";
import f from "./refine.module.css";
import { digits, label, Modal, num, power } from "./shared";
import { formatStage } from "./use-dashboard";
import { itemsText } from "./words";
import s from "./planner.module.css";

/** The stages of an upgrade. Pressing one puts it into the plan. */
function Ladder({ data, row, paths, span, limit, apply, title, name }: {
  data: Snapshot; row: Comparison; paths: Comparison[]; span?: Span; limit: number; apply: (r: Comparison) => void;
  title?: string; name?: (r: Comparison) => string;
}) {
  // One stage after another, except avatars: those are bought at the grade wanted.
  const before = (i: number) => row.kind === "avatar" ? undefined : paths[i - 1];
  const items = !!row.items;
  return <div className={s.ladder} data-named={!!name || undefined}>
    <div><b>{title ?? (name ? "바꿀 줄" : "단계")}</b><b>오르는 전투력</b><b>{items ? row.kind === "tune" ? "조율석" : "장비" : row.kind === "phase" ? "평균 비용" : "비용"}</b><b>{items ? "골드" : "누적 비용"}</b><b>담기</b></div>
    {paths.map((path, i) => { const gold = path.gold === null || before(i)?.gold === null || path.gold < (before(i)?.gold ?? 0) ? "-" : num(path.gold - (before(i)?.gold ?? 0));
      return <button key={path.to} className={f.span} aria-label={label(path) + " " + formatStage(data.profile, path, path.to) + "까지 계획에 담기"}
        title={formatStage(data.profile, path, path.to) + "까지 계획에 담기"} aria-pressed={!span && (before(i) || i === 0) ? path.to <= row.to : path.to === row.to} data-span={inSpan(span, path.to) || undefined} onClick={() => apply(path)}>
        <span>{name?.(path) ?? formatStage(data.profile, path, before(i)?.to ?? path.from) + " → " + formatStage(data.profile, path, path.to)}</span>
        <span className={s.gain}>+{power(path.gain - (before(i)?.gain ?? 0))}</span>
        <span>{items ? itemsText({ ...path, items: path.items! - (before(i)?.items ?? 0) }).split(" ")[1] : gold}</span>
        <span className={(path.gold ?? 0) > limit ? s.over : ""}>
          {items ? gold : path.gold === null ? isProgress(path.kind) ? "내실" : "미입력" : num(path.gold)}
        </span>
        <Plus size={16} />
      </button>; })}
  </div>;
}

export function CostDialog({ row, close, change, paths, partner, span, apply, limit, compare, showPolish, data, reuse, deepCraft }: {
  data: Snapshot; reuse: boolean; deepCraft?: boolean;
  /** The other upgrade of the same item that belongs in this popup. */
  partner: Comparison[];
  row: Comparison; close: () => void; change: (n?: number) => void;
  paths: Comparison[]; span?: Span; apply: (r: Comparison) => void; limit: number;
  compare: (slot: number, phase: number) => void;
  showPolish: (slot: number, line: number) => void;
}) {
  const [price, setPrice] = useState(row.gold?.toString() ?? "");
  const gem = row.kind==="gem" ? gemCost(data.profile,data.market,row,reuse,deepCraft) : null;
  // 연마 and what it brought: the stages first.
  const sets = [paths, partner].filter(x => x.length > (partner.length || row.kind === "tune" ? 0 : 1)).sort((a, b) => Number(a[0].kind === "tune") - Number(b[0].kind === "tune"));
  const many = !!sets.length;
  const gear = data.profile.gear.find(g => g.id === row.index);
  function tuned(r: Comparison) {
    const { line } = tuningOf(data.profile, r.index)[r.to - 1], old = gear?.polished?.[line - 1];
    return line + "번째 줄" + (old ? " · " + old.name.replace("공격력", " 공격력").replace("  ", " ") : "");
  }
  const stageSuffix = row.kind === "avatar" || row.kind === "core" || row.kind === "polish" && row.to > lastPolish || row.kind === "tune" ? "" : row.kind === "gem" ? "레벨" : "단계";
  return (
    <Modal title={label(row)} size={many ? "wide" : undefined} onClose={close}>
      <div className={many ? s.beside : undefined}>
        <div>
          {sets.map(set => <Ladder key={set[0].kind} data={data} row={set === paths ? row : { ...set[0], to: 0 }} paths={set} limit={limit} apply={apply}
            span={set === paths ? span : undefined} title={sets.length > 1 ? categories[set[0].kind].replace("장비 ", "") : undefined} name={set[0].kind === "tune" ? tuned : undefined} />)}
          {gem && <div className={s.gemNotes}>
            <p>{data.profile.gems.find(g=>g.id===row.index)?.source==="character" ?
              "캐릭터 귀속 보석은 합성하지 않습니다. 기존 스킬에 더 높은 원정대 보석으로 교체할 때의 차이입니다." :
              gem.canUse ? reuse ? "원정대 슬롯의 레벨이 오르면 같은 보석을 쓰는 캐릭터에도 적용됩니다." :
              "장착 보석은 유지합니다. 기존 보석을 합성에 쓰려면 보석 필터에서 선택하세요." :
              "빈 슬롯, 합성 범위 밖이거나 거래 가능 여부가 확인되지 않은 보석은 재료에서 제외합니다."}</p>
            <p>{deepCraft ? "1레벨부터" : "목표보다 두 단계 아래부터"} 비교합니다. 모든 수량을 최저가로 구매할 수 있다고 가정합니다.</p>
            <a href="https://lostark.game.onstove.com/GameGuide/Pages/보석" target="_blank" rel="noreferrer">공식 보석 합성 기준</a>
          </div>}
        </div>
        <div className={s.details}>
          <div>{formatStage(data.profile, row, row.from)} → {formatStage(data.profile, row, row.to)}{stageSuffix} · 전투력 +{power(row.gain)} ({row.percent.toFixed(2)}%)</div>
          <p>{row.detail}</p>
          {row.kind === "polish" && gear && paths.at(-1)!.to > lastPolish && <p>{polishAt(gear, lastPolish + 1).grade} 0단계는 {gear.grade} {lastPolish}단계와 능력치가 같고, 갈아낀 뒤 다시 {lastPolish}단계까지 올릴 수 있어요. 재련과 마력 주입은 부위에 남아요.</p>}
          {gem && <div className={f.gemDetail}>
            <div>목표 보석 바로 구매<b>{money(gem.direct)}</b></div>
            {gem.synthesis!==undefined && <div>하위 보석 합성<b>{money(gem.synthesis)}</b></div>}
          </div>}
          {(row.kind === "polish" || row.kind === "tune") &&
            <button className={s.primary} onClick={() => { close(); showPolish(row.index, row.kind === "tune" ? tuningOf(data.profile, row.index)[row.to - 1].line : row.to > lastPolish ? Math.max(1, row.to - lastPolish - 1) : row.to); }}>
              <Sparkles size={16} />고대 연마 옵션 · 변환 비용 보기
            </button>}
          {row.kind === "phase" &&
            <button className={s.primary} onClick={() => { close(); compare(row.index, row.to); }}>
              <Sparkles size={16} />{isRelic(row.index) || row.index === 26
                ? "마력핵 직접 주입 · 변성 비용 보기"
                : "마력핵 직접 주입 vs 주문서 비용 비교"}
            </button>}
          {/* Only what the market has no price for is typed by hand. */}
          {!isProgress(row.kind) && (row.gold === null || row.manual) &&
            <form onSubmit={e => { e.preventDefault(); if (price) change(Number(price)); }}>
              <label>{row.kind === "core" ? "코어를 바꾸는 데 드는 총 골드" : "거래소에 시세가 없어요. " + (row.kind === "gem" ? "1개 가격을" : "드는 총 골드를") + " 넣어 주세요."}
                <input inputMode="numeric" value={price ? num(+price) : ""}
                  placeholder="골드" onChange={e => setPrice(digits(e.target.value))} />
              </label>
              <div className={s.between}>
                {row.manual ? <button type="button" onClick={() => change()}><RotateCcw size={15} />입력 지우기</button> : <span />}
                <button className={s.primary} disabled={!price}>적용</button>
              </div>
            </form>}
        </div>
      </div>
    </Modal>
  );
}
