import { useEffect, useMemo, useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { dealer, PART2_ORBS, PET_TIERS, type NaesilDelta } from "@/lib/growth/dealer";
import type { Profile } from "@/lib/growth/types";
import { digits, num, power } from "./shared";
import s from "./planner.module.css";

const STORAGE_KEY = "arkplan-naesil-roster-v1";

type RosterInput = {
  legComp: number;
  epicComp: number;
  extraCompPct: string;
  petAtkIdx: number;
  petGenePct: string;
};

const emptyRoster: RosterInput = {
  legComp: 0,
  epicComp: 0,
  extraCompPct: "",
  petAtkIdx: 0,
  petGenePct: "0"
};

function parseSigned(raw: string, max: number) {
  const cleaned = raw.replace(/[^0-9.\-]/g, "");
  if (!cleaned || cleaned === "-") return 0;
  const val = Number(cleaned);
  return Number.isFinite(val) ? Math.max(-max, Math.min(max, val)) : 0;
}

function clampCount(raw: string) {
  const n = Number(digits(raw));
  return Number.isFinite(n) ? Math.max(0, Math.min(40, n)) : 0;
}

export function NaesilPanel({ profile }: { profile: Profile }) {
  const [cur, setCur] = useState<RosterInput>(emptyRoster);
  const [targetPetAtk, setTargetPetAtk] = useState<number | null>(null);
  const [targetPetGene, setTargetPetGene] = useState<string | null>(null);
  const [addLegComp, setAddLegComp] = useState("0");
  const [addEpicComp, setAddEpicComp] = useState("0");
  const [addExtraCompPct, setAddExtraCompPct] = useState("");
  const [orbMode, setOrbMode] = useState("keep");
  const [orbVal, setOrbVal] = useState("");
  const [mainFlat, setMainFlat] = useState("");
  const [statFlat, setStatFlat] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as Partial<RosterInput>;
      setCur({
        legComp: typeof parsed.legComp === "number" ? parsed.legComp : 0,
        epicComp: typeof parsed.epicComp === "number" ? parsed.epicComp : 0,
        extraCompPct: typeof parsed.extraCompPct === "string" ? parsed.extraCompPct : "",
        petAtkIdx: typeof parsed.petAtkIdx === "number" ? Math.min(3, Math.max(0, parsed.petAtkIdx)) : 0,
        petGenePct: typeof parsed.petGenePct === "string" ? parsed.petGenePct : "0"
      });
    } catch { /* ignore storage errors */ }
  }, []);

  function updateCur(patch: Partial<RosterInput>) {
    setCur(prev => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* session only */ }
      return next;
    });
  }

  const engine = useMemo(() => profile.role === "dealer" ? dealer(profile) : null, [profile]);
  const orb = profile.combat?.orbSpec;
  const avatarPct = profile.combat?.avatarMainStatPct ?? 0;

  const curCompPct = +(cur.legComp * 0.1 + cur.epicComp * 0.08 + parseSigned(cur.extraCompPct, 20)).toFixed(2);
  const curPetAtkPct = PET_TIERS[cur.petAtkIdx]?.pct ?? 0;
  const curPetGenePct = parseSigned(cur.petGenePct, 10);
  const curTotalBasePct = +(curCompPct + curPetAtkPct).toFixed(2);

  const tgtPetAtkIdx = targetPetAtk ?? cur.petAtkIdx;
  const tgtPetGenePct = targetPetGene !== null ? parseSigned(targetPetGene, 10) : curPetGenePct;
  const addCompPct = +(clampCount(addLegComp) * 0.1 + clampCount(addEpicComp) * 0.08 + parseSigned(addExtraCompPct, 20)).toFixed(2);

  const delta: NaesilDelta = useMemo(() => {
    const petAtkDiff = (PET_TIERS[tgtPetAtkIdx]?.pct ?? 0) - curPetAtkPct;
    const petGeneDiff = tgtPetGenePct - curPetGenePct;
    const chosenOrb = orbMode === "keep" ? undefined
      : orbMode === "none" ? null
      : orbMode === "뇌운의 보주"
        ? { name: "뇌운의 보주", paradisePower: Number(digits(orbVal)) || (orb?.name?.includes("뇌운") ? orb.paradisePower ?? 0 : 0) }
        : { name: orbMode, fixedDamage: Number(digits(orbVal)) || (orb?.name === orbMode ? orb.fixedDamage ?? 0 : 0) };
    return {
      baseAtkPctDelta: petAtkDiff + addCompPct,
      mainStatPctDelta: petGeneDiff,
      orb: chosenOrb,
      mainFlatDelta: parseSigned(mainFlat, 1_000_000),
      combatStatDelta: parseSigned(statFlat, 5_000)
    };
  }, [tgtPetAtkIdx, curPetAtkPct, tgtPetGenePct, curPetGenePct, addCompPct, orbMode, orbVal, orb, mainFlat, statFlat]);

  const result = useMemo(() => engine ? engine.simulateNaesil(delta) : null, [engine, delta]);
  const changed = result !== null && Math.abs(result.gain) > 0;

  function reset() {
    setCur(emptyRoster);
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    setTargetPetAtk(null); setTargetPetGene(null);
    setAddLegComp("0"); setAddEpicComp("0"); setAddExtraCompPct("");
    setOrbMode("keep"); setOrbVal(""); setMainFlat(""); setStatFlat("");
  }

  if (profile.role !== "dealer" || !engine || !result) {
    return (
      <section className={s.naesilBox} aria-label="내실 진단">
        <p className={s.naesilNote}>
          서포터는 2부 공식 역산 전이라 아래 연마·각인 슬롯만 지원합니다. 펫·동료·보주 시뮬레이션은 딜러 캐릭터에서 볼 수 있습니다.
        </p>
      </section>
    );
  }

  const orbSummary = !orb ? "미장착"
    : orb.name?.includes("뇌운") ? `${orb.name} (낙원력 ${num(orb.paradisePower ?? 0)})`
    : orb.fixedDamage ? `${orb.name} (고정 피해 ${num(orb.fixedDamage)})`
    : orb.name || "장착 중";

  return (
    <section className={s.naesilBox} aria-label="내실 직접 입력 및 비교">
      <div className={s.naesilHead}>
        <h3><Sparkles size={16} />펫 · 동료 · 보주 직접 입력</h3>
        <button type="button" className={s.naesilReset} onClick={reset}>
          <RotateCcw size={13} />초기화
        </button>
      </div>

      <div className={s.naesilStats}>
        <div>
          <span>현재 보주 (자동 인식)</span>
          <strong>{orbSummary}</strong>
        </div>
        <div>
          <span>아바타 주스탯 (자동 인식)</span>
          <strong>+{avatarPct}%</strong>
          <small>{avatarPct < 8 ? "골드 탭에서 부위별 구매 비교" : "4부위 전설 완료 (8%)"}</small>
        </div>
        <div>
          <span>입력한 펫·동료 합산</span>
          <strong>기본 공 +{curTotalBasePct.toFixed(2)}%</strong>
          <small>동료 +{curCompPct.toFixed(2)}% · 끓어오르는 힘 +{curPetAtkPct}% · 우월한 유전자 +{curPetGenePct}%</small>
        </div>
      </div>

      <p className={s.naesilNote}>
        펫·동료는 Open API에 나오지 않습니다. 아래 현재 보유 수치는 브라우저에 저장되며 원정대 다른 캐릭터 조회 시에도 유지됩니다.
      </p>

      <div className={s.naesilSection}>
        <strong className={s.naesilSub}>1. 내 현재 펫 · 동료</strong>
        <div className={s.naesilGrid}>
          <label>
            <span>동료 보유 (전설 +0.10% · 영웅 +0.08%)</span>
            <div className={s.naesilTriple}>
              <input type="number" min="0" max="40" aria-label="전설 동료 수" placeholder="전설 명"
                value={cur.legComp || ""} onChange={e => updateCur({ legComp: clampCount(e.target.value) })} />
              <input type="number" min="0" max="40" aria-label="영웅 동료 수" placeholder="영웅 명"
                value={cur.epicComp || ""} onChange={e => updateCur({ epicComp: clampCount(e.target.value) })} />
              <input type="number" step="0.01" min="0" max="20" aria-label="추가 동료 기본공 %"
                placeholder="Lv50+ 등 %" value={cur.extraCompPct} onChange={e => updateCur({ extraCompPct: e.target.value })} />
            </div>
          </label>
          <label>
            <span>펫 특기 도감 (전투력 반영 2종만)</span>
            <div className={s.naesilPair}>
              <select aria-label="현재 끓어오르는 힘" value={cur.petAtkIdx}
                onChange={e => updateCur({ petAtkIdx: +e.target.value })}>
                {PET_TIERS.map((t, i) => <option key={t.id} value={i}>끓어오르는 힘 · {t.label} ({t.pct}%)</option>)}
              </select>
              <select aria-label="현재 우월한 유전자" value={cur.petGenePct === "1" ? "1" : cur.petGenePct === "0" || !cur.petGenePct ? "0" : "custom"}
                onChange={e => { if (e.target.value !== "custom") updateCur({ petGenePct: e.target.value }); }}>
                <option value="0">우월한 유전자 · 미보유 (0%)</option>
                <option value="1">우월한 유전자 · 전설 (1.0%)</option>
              </select>
            </div>
          </label>
        </div>
      </div>

      <div className={s.naesilSection}>
        <strong className={s.naesilSub}>2. 올렸을 때 전투력 비교</strong>
        <div className={s.naesilGrid}>
          <label>
            <span>동료 추가 획득 (+명 / +%)</span>
            <div className={s.naesilTriple}>
              <input type="number" min="0" max="40" aria-label="추가 전설 동료" placeholder="전설 +명"
                value={addLegComp === "0" ? "" : addLegComp} onChange={e => setAddLegComp(e.target.value || "0")} />
              <input type="number" min="0" max="40" aria-label="추가 영웅 동료" placeholder="영웅 +명"
                value={addEpicComp === "0" ? "" : addEpicComp} onChange={e => setAddEpicComp(e.target.value || "0")} />
              <input type="number" step="0.01" min="-10" max="20" aria-label="추가 기본공 %" placeholder="직접 +%"
                value={addExtraCompPct} onChange={e => setAddExtraCompPct(e.target.value)} />
            </div>
          </label>
          <label>
            <span>펫 특기 도감 목표</span>
            <div className={s.naesilPair}>
              <select aria-label="목표 끓어오르는 힘" value={tgtPetAtkIdx}
                onChange={e => setTargetPetAtk(+e.target.value)}>
                {PET_TIERS.map((t, i) => <option key={t.id} value={i}>끓어오르는 힘 · {t.label} ({t.pct}%)</option>)}
              </select>
              <select aria-label="목표 우월한 유전자" value={tgtPetGenePct === 1 ? "1" : "0"}
                onChange={e => setTargetPetGene(e.target.value)}>
                <option value="0">우월한 유전자 · 미보유 (0%)</option>
                <option value="1">우월한 유전자 · 전설 (1.0%)</option>
              </select>
            </div>
          </label>
          <label>
            <span>보주 교체 · 낙원력</span>
            <div className={s.naesilPair}>
              <select aria-label="비교할 보주" value={orbMode} onChange={e => { setOrbMode(e.target.value); setOrbVal(""); }}>
                <option value="keep">현재 보주 유지</option>
                <option value="none">미장착</option>
                {PART2_ORBS.map(o => <option key={o.name} value={o.name}>{o.name}</option>)}
              </select>
              {orbMode !== "keep" && orbMode !== "none" && (
                <input inputMode="numeric" aria-label={orbMode.includes("뇌운") ? "낙원력" : "고정 피해"}
                  placeholder={orbMode.includes("뇌운") ? "낙원력 입력" : "고정 피해 입력"}
                  value={orbVal ? num(Number(orbVal)) : ""}
                  onChange={e => setOrbVal(digits(e.target.value))} />
              )}
            </div>
          </label>
          <label>
            <span>카드·내실 스탯 변화</span>
            <div className={s.naesilPair}>
              <input type="number" step="10" placeholder="힘/민/지 +" aria-label="주스탯 증가"
                value={mainFlat} onChange={e => setMainFlat(e.target.value)} />
              <input type="number" step="1" placeholder="치/특/신/기량 +" aria-label="전투 특성 증가"
                value={statFlat} onChange={e => setStatFlat(e.target.value)} />
            </div>
          </label>
        </div>
      </div>

      <div className={s.naesilResult} data-active={changed} aria-live="polite">
        <span>시뮬레이션 결과</span>
        <strong>{power(result.power)}</strong>
        <b className={result.gain >= 0 ? s.gain : s.over}>
          {result.gain >= 0 ? "+" : ""}{power(result.gain)} ({result.percent >= 0 ? "+" : ""}{result.percent.toFixed(2)}%)
        </b>
      </div>
    </section>
  );
}

export function ArkGridGemPanel({ profile, defaultOpen = false }: { profile: Profile; defaultOpen?: boolean }) {
  const [gemBoss, setGemBoss] = useState("");
  const [gemAdd, setGemAdd] = useState("");
  const [gemAtk, setGemAtk] = useState("");
  const engine = useMemo(() => profile.role === "dealer" ? dealer(profile) : null, [profile]);
  const result = useMemo(() => engine ? engine.simulateNaesil({
    arkGridBossPctDelta: parseSigned(gemBoss, 50),
    arkGridAddPctDelta: parseSigned(gemAdd, 50),
    arkGridAtkPctDelta: parseSigned(gemAtk, 50)
  }) : null, [engine, gemBoss, gemAdd, gemAtk]);
  if (!engine || !result) return null;
  const hasVal = !!(gemBoss || gemAdd || gemAtk);
  return (
    <details className={s.naesilBox} open={defaultOpen || undefined}>
      <summary className={s.gemSimSummary}>
        <span><Sparkles size={15} />아크 그리드 젬 효과 비교</span>
        <small>{hasVal ? `${result.gain >= 0 ? "+" : ""}${power(result.gain)} (${result.percent.toFixed(2)}%)` : "직접 입력"}</small>
      </summary>
      <div className={s.gemSimBody}>
        <p className={s.naesilNote}>
          젬 가공(깎기) 평균 골드 데이터는 아직 준비 중이라, 코어 행에서 가공비를 직접 입력하거나 아래에서 젬 수치 변화만 바로 비교할 수 있습니다.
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
