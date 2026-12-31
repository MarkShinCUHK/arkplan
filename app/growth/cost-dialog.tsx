import { useState } from "react";
import {
   Plus, RotateCcw, Sparkles
} from "lucide-react";
import { isProgress, isRelic, type Snapshot } from "@/lib/growth/types";
import { type Comparison } from "@/lib/growth/cost";
import { gemCost } from "@/lib/growth/gems";
import { inSpan, type Span } from "@/lib/growth/stages";
import { money } from "./refine-controls";
import f from "./refine.module.css";
import { digits, label, Modal, num, power } from "./shared";
import { formatStage } from "./use-dashboard";
import s from "./planner.module.css";

export function CostDialog({ row, close, change, paths, span, apply, limit, compare, showPolish, data, reuse, deepCraft }: {
  data: Snapshot; reuse: boolean; deepCraft?: boolean;
  row: Comparison; close: () => void; change: (n?: number) => void;
  paths: Comparison[]; span?: Span; apply: (r: Comparison) => void; limit: number;
  compare: (slot: number, phase: number) => void;
  showPolish: (slot: number, line: number) => void;
}) {
  const [price, setPrice] = useState(row.gold?.toString() ?? "");
  const gem = row.kind==="gem" ? gemCost(data.profile,data.market,row,reuse,deepCraft) : null;
  const many = paths.length > 1;
  // One stage after another, except avatars: those are bought at the grade wanted.
  const before = (i: number) => row.kind === "avatar" ? undefined : paths[i - 1];
  const stageSuffix = row.kind === "avatar" || row.kind === "core" ? "" : row.kind === "gem" ? "레벨" : "단계";
  return (
    <Modal title={label(row)} size={many ? "wide" : undefined} onClose={close}>
      <div className={many ? s.beside : undefined}>
        <div>
          {many && <div className={s.ladder}>
            <div><b>단계</b><b>오르는 전투력</b><b>{row.kind === "phase" ? "평균 비용" : "비용"}</b><b>누적 비용</b><b>담기</b></div>
            {paths.map((path, i) => <button key={path.to} className={f.span} aria-label={label(path) + " " + formatStage(data.profile, path, path.to) + "까지 계획에 담기"}
              title={formatStage(data.profile, path, path.to) + "까지 계획에 담기"} aria-pressed={!span && (before(i) || i === 0) ? path.to <= row.to : path.to === row.to} data-span={inSpan(span, path.to) || undefined} onClick={() => apply(path)}>
              <span>{formatStage(data.profile, path, before(i)?.to ?? path.from)} → {formatStage(data.profile, path, path.to)}</span>
              <span className={s.gain}>+{power(path.gain - (before(i)?.gain ?? 0))}</span>
              <span>{path.gold === null || before(i)?.gold === null || path.gold < (before(i)?.gold ?? 0) ? "-" : num(path.gold - (before(i)?.gold ?? 0))}</span>
              <span className={(path.gold ?? 0) > limit ? s.over : ""}>
                {path.gold === null ? isProgress(path.kind) ? "내실" : "미입력" : num(path.gold)}
              </span>
              <Plus size={16} />
            </button>)}
          </div>}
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
          {gem && <div className={f.gemDetail}>
            <div>목표 보석 바로 구매<b>{money(gem.direct)}</b></div>
            {gem.synthesis!==undefined && <div>하위 보석 합성<b>{money(gem.synthesis)}</b></div>}
          </div>}
          {row.kind === "polish" &&
            <button className={s.primary} onClick={() => { close(); showPolish(row.index, row.to); }}>
              <Sparkles size={16} />고대 연마 옵션 · 변환 비용 보기
            </button>}
          {row.kind === "phase" &&
            <button className={s.primary} onClick={() => { close(); compare(row.index, row.to); }}>
              <Sparkles size={16} />{isRelic(row.index) || row.index === 26
                ? "마력핵 직접 주입 · 변성 비용 보기"
                : "마력핵 직접 주입 vs 주문서 비용 비교"}
            </button>}
          {!isProgress(row.kind) &&
            <form onSubmit={e => { e.preventDefault(); if (price) change(Number(price)); }}>
              <label>{row.kind === "gem" ? "직접 입력할 1개당 골드" : "직접 입력할 총 골드"}
                <input inputMode="numeric" value={price ? num(+price) : ""}
                  placeholder="골드 직접 입력" onChange={e => setPrice(digits(e.target.value))} />
              </label>
              <div className={s.between}>
                <button type="button" onClick={() => change()}><RotateCcw size={15} />시세로 복원</button>
                <button className={s.primary} disabled={!price}>적용</button>
              </div>
            </form>}
        </div>
      </div>
    </Modal>
  );
}
