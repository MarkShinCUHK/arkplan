"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ChevronRight, CircleCheck, CircleQuestionMark, ExternalLink, Factory, Gem, Hammer, Layers3, LoaderCircle, Megaphone, Moon, Search, Sparkles, Sun, TrendingUp, WandSparkles } from "lucide-react";
import { Modal, ModelLink, power } from "./shared";
import { belowCurrent, type Goal, GoalAmount, GoalModes, initialGoal, PowerSteps } from "./goal";
import { entrySource } from "@/lib/growth/thresholds";
import { usePetCheck } from "./pet-check";
import { useCharacterCheck } from "./use-character-check";
import { Refinement } from "./refinement";
import { Craft } from "./craft";
import { StandaloneGems } from "./gems-tab";
import { initialRefining } from "@/lib/growth/refine";
import { Infusion } from "./infusion";
import { Polish } from "./polish";
import type { Snapshot } from "@/lib/growth/types";
import { Dashboard } from "./dashboard";
import { Opening } from "./opening";
import { LookHome } from "./look-home";
import { LookBar, readLook, type Look } from "./look";
import { LookFont, StrategyOpening } from "./look-e";
import { toolList, type ToolId } from "./tools";
import { remember } from "./recent";
import s from "./planner.module.css";
import themes from "./look.module.css";

// A cookie, so the server can draw the first screen in the right theme.
function saveTheme(dark: boolean) {
  document.cookie = `arkplan-theme=${dark ? "dark" : "light"}; path=/; max-age=31536000; samesite=lax`;
}

const noticeKey = "arkplan-notice-dealer-score-v1";

type ViewId = "home" | "main" | "gems" | "grid" | "infuse" | "polish" | "craft";

function syncUrlWith(next: ViewId, charName?: string, replace = false) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (charName) url.searchParams.set("name", charName);
  else url.searchParams.delete("name");
  const param = charName
    ? (next === "main" || next === "home" ? null : next)
    : (next === "main" ? "refine" : next === "home" ? null : next);
  if (param) url.searchParams.set("tool", param);
  else url.searchParams.delete("tool");
  const target = url.pathname + url.search + url.hash;
  if (replace) window.history.replaceState(null, "", target);
  else window.history.pushState(null, "", target);
}

function viewFrom(key: string | null, hasName: boolean): ViewId {
  if (key === "gems" || key === "grid" || key === "infuse" || key === "polish" || key === "craft") return key;
  if (key === "refine") return "main";
  return hasName ? "main" : "home";
}

function Notice({ hidden, dismiss }: { hidden: boolean; dismiss: (hide: boolean) => void }) {
  const [hide, setHide] = useState(hidden);
  const close = () => dismiss(hide);
  return <Modal title="전투력 계산 정확도 안내" onClose={close}>
    <div className={s.notice}>
      <p><b>딜러와 서포터 모두 장비 변경 전후의 전투력을 다시 계산합니다.</b></p>
      <div className={s.noticeData}>
        <h3>현재 전투력 검증</h3>
        <p>같은 서버 원정대에서 아이템 레벨이 높은 캐릭터를 3명까지 함께 읽고, 공식 수치와 맞지 않으면 2명을 더 읽어 계산합니다. 계산식을 확정한 뒤 처음 조회한 1700 이상 캐릭터 1,971명 중 1,917명(97.3%)이 공식 수치와 0.01점 이내로 맞았습니다. 41명(2.1%)은 보석·펫·동료 등을 바꾸기 전 기록으로 설명되며, 그중 6명은 추정입니다. 1% 이상 어긋나거나 계산하지 못한 캐릭터는 10명(0.5%)입니다.</p>
        <p>그 뒤 힘·민첩·지능 합계의 소수점을 버리는 규칙을 찾아 넣었습니다. 이미 모은 캐릭터가 성장해 새로 남긴 기록 314개로 다시 확인하니 301개(95.9%)가 마지막 자리까지 같았습니다. 2개는 바꾸기 전 기록으로 설명되고, 6개는 1% 미만, 5개는 1% 이상 어긋나거나 계산하지 못했습니다.</p>
        <p>공식 전투력은 마지막으로 기록된 때의 값이라 지금 장비와 다를 수 있습니다. 모아 둔 22,632명 중 처음에 1% 이상 어긋났거나 계산하지 못한 55명을 다시 확인하니, 공식 기록이 갱신된 51명은 모두 마지막 자리까지 같았습니다. 나머지 4명은 아직 갱신되지 않았습니다. 형제 캐릭터 두 명 이상이 정확히 맞고 지금 장비의 계산값이 공식보다 4% 넘게 높으면, 성장하기 전 기록으로 보고 계산값을 추정으로 표시합니다.</p>
        <p>장비 교체 후 상승량까지 같은 비율로 맞는다는 뜻은 아닙니다. 특히 서포터 한 부위 교체 기록은 아직 적습니다.</p>
        <h3>펫 소환 여부</h3>
        <p>펫 특성이 보이지 않으면 펫이 있을 때와 없을 때를 모두 계산해 공식 전투력과 맞는 쪽을 씁니다. 어느 쪽도 맞지 않으면 조회 당시 펫 상태를 선택할 수 있습니다.</p>
        <h3>기존 추정식</h3>
        <p>장비 정보가 부족하거나 지원하지 않는 효과가 있으면 딜러는 기존 장착 비율식, 서포터는 로아스플릿 추정식을 씁니다.</p>
        <ModelLink />
      </div>
      <div className={s.between}>
        <label><input id="notice-hide" name="noticeHide" type="checkbox" checked={hide} onChange={e => setHide(e.target.checked)} />다시 보지 않기</label>
        <button className={s.primary} onClick={close}>확인</button>
      </div>
    </div>
  </Modal>;
}

function Basis({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="전투력과 비용 계산 기준" onClose={onClose}>
      <div className={s.basis}>
        <h3>현재 전투력과 변경 후 전투력</h3>
        <p>현재 전투력은 공식 전투정보실 수치입니다. 보상 전투력이나 LOPEC 점수가 아닙니다. 공식 기록이 보석·각인·아바타·보주를 바꾸기 전 값으로 확인되면 지금 장비로 계산한 값을 보여 주고 공식 기록을 함께 적습니다. 이전 보주는 화면에 남지 않아 추정으로 표시합니다.</p>
        <p><b>변경 후 예상 전투력 = 공식 전투력 + 장비 변경 전후의 계산값 차이</b></p>
        <p>현재 장비와 기본·최종 공격력, 생명력, 전투 특성으로 원정대 보너스를 추정합니다. 변경 전후에 같은 보너스를 적용하고 소수 둘째 자리까지 남긴 두 값의 차이를 구합니다.</p>
        <p>정보가 불완전하거나 계산한 현재값이 공식 수치와 4% 넘게 다르면 기존 추정식으로 표시합니다. 펫 상태 확인 중에도 기존 추정치를 보여 줍니다.</p>
        <p>표의 각 행은 단독 변경 기준입니다. 여러 항목을 담으면 같은 종류 능력치와 각인 효과를 합친 뒤 다시 계산합니다.</p>
        <h3>내실 (연마 · 각인 슬롯 · 보주 · 펫 · 동료)</h3>
        <p>연마는 동일 티어·등급·부위 장비를 쓰며 단계당 아이템 레벨 +5, 장비 수치표를 우선 씁니다. 표에 없으면 25레벨당 기본 능력치 약 15% 상승으로 계산합니다. 고대 연마 탭에서 특수 효과와 변환 비용을 따로 볼 수 있습니다.</p>
        <p>각인 슬롯은 비법서와 실링으로 올리며, 유물 각인서 5권 읽기 단계와 별개입니다. 계수가 확인되지 않은 각인은 추천에서 뺍니다.</p>
        <p>내실 탭에서는 현재 보유 중인 동료(전설 +0.10% · 영웅 +0.08%)와 펫 특기 도감(끓어오르는 힘 · 우월한 유전자)을 직접 입력해 브라우저에 저장한 뒤 보주·낙원력·카드 스탯 변화와 함께 비교할 수 있습니다.</p>
        <h3>골드 강화</h3>
        <p>아바타는 착용 중인 무기·머리·상의·하의 부위 중 주스탯 2% 미만인 부위만 골라 직업별 공식 거래소 최저가(영웅 1% · 전설 2%)를 불러와 비교합니다. 상하의 일체형 세트는 상의·하의로 절반씩 나눠 계산합니다.</p>
        <p>보유 젬 재배치는 장착 젬과 등록한 젬·코어로 만들 수 있는 배치 가운데 2부 전투력이 가장 높은 것을 찾습니다. 젬 목록은 화면 공유나 스크린샷에서 브라우저가 직접 읽으며 서버로 보내지 않습니다.</p>
        <p>아크 그리드 젬은 장착 젬 하나를 바꾸는 경우의 평균 가공비와 거래소 구매가를 비교합니다. 코어 등급 자체를 바꾸는 비용은 별도입니다.</p>
        <p>재련은 미사용, 매번 사용, 시도별 선택의 평균 비용을 비교합니다. 성공률은 단계마다 고정하며 선택 재료를 넣으면 성공률과 장인의 기운 증가량이 두 배가 됩니다. 기본 증가량은 성공률 ÷ 2.15 소수 둘째 자리 버림입니다.</p>
        <p>추가 골드는 보유 재료를 뺀 금액입니다. 효율(1당 골드)은 시세로 계산하며, 장인의 기운은 0%부터 시작합니다. 위 항목부터 보유 재료를 빼므로 실제 비용과 다를 수 있습니다.</p>
        <p>마력 주입은 경험치 0부터 계산합니다. 확인된 저장 옵션도 위상에 맞춰 올립니다. 서포터의 기존 추정식은 위상 기본 효과만 반영합니다.</p>
        <p>보석은 스킬에 실제 적용된 것만 비교합니다. 귀속 보석은 기본적으로 유지하고 합성 재료로 쓰지 않습니다. 원정대가 함께 쓰는 보석과 유물 각인서의 합산 효율은 보석 탭에서 따로 볼 수 있습니다.</p>
        <p>직접 담은 항목은 고정합니다. 나머지는 가격이 있는 골드 강화만 추천하며, 후보가 많으면 주요 항목만 추려 계산해 최저가와 다소 다를 수 있습니다.</p>
        <p>전투력 구간은 2부 최소 입장 전투력과, 모험가 의뢰·지옥 보상이 달라지는 보상 전투력입니다. 보상 단계는 현재 전투력으로 예상한 것이고, 파티 모집 조건은 다를 수 있습니다.</p>
        <h3>자료 출처 · 2026.12.23 패치 기준</h3>
        <div className={s.sources}>
          <a href="https://lostark.game.onstove.com/News/Notice/Views/13623" target="_blank" rel="noreferrer">공식 패치 노트</a>
          <a href="https://lostark.game.onstove.com/GameGuide/Pages/각인" target="_blank" rel="noreferrer">각인 가이드</a>
          <ModelLink />
          <a href={entrySource} target="_blank" rel="noreferrer">공식 입장 조건표</a>
          <a href="https://developer-lostark.game.onstove.com/getting-started#API-MARKETS" target="_blank" rel="noreferrer">공식 거래소 API</a>
          <a href="https://lostark.game.onstove.com/GameGuide/Pages/보석" target="_blank" rel="noreferrer">보석 합성</a>
          <a href="https://www.loavesting.com/calculator/t4" target="_blank" rel="noreferrer">재련 추가 재료</a>
          <a href="https://loalogol.kr/refining" target="_blank" rel="noreferrer">로아로골 성장 비용</a>
          <a href="https://loasplit.co.kr/refining" target="_blank" rel="noreferrer">재련 확률</a>
        </div>
      </div>
    </Modal>
  );
}

type Loaded = { data: Snapshot; goal: Goal; version: number };

/** `link` is what the address names, so the server already draws that screen instead of the home screen. */
export default function GrowthPlanner({ link, night, preview }: {
  link: { name: string; tool: string }; night?: boolean; preview?: Look;
}) {
  const linked = viewFrom(link.tool, !!link.name);
  const [look, setLook] = useState(preview);
  const fresh = !!look && look !== "now";
  // The scouter version is drawn for a dark screen, until the player picks a theme.
  const [theme, setDark] = useState(night);
  const dark = theme ?? look === "a";
  const [info, setInfo] = useState(false);
  const [notice, setNotice] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [name, setName] = useState(link.name);
  const [loaded, setLoaded] = useState<Loaded>();
  const [goal, setGoal] = useState(initialGoal);
  const [busy, setBusy] = useState(!!link.name);
  // The character the address names, until it has loaded.
  const [opening, setOpening] = useState(link.name);
  const [view, setView] = useState<ViewId>(linked);
  const [polish, setPolish] = useState<{ slot?: number; line?: number } | undefined>(linked === "polish" ? {} : undefined);
  const [refining, setRefining] = useState(initialRefining);
  const [tool, setTool] = useState<{ slot?: number; phase?: number; version: number } | undefined>(linked === "infuse" ? { version: 1 } : undefined);
  const { check, verify } = useCharacterCheck(name.trim());
  const profile = check?.status === "ready" ? check.data.profile : undefined;
  const invalid = !loaded && belowCurrent(goal, profile?.power);
  const named = loaded?.data.profile.name ?? (opening || undefined);

  function syncUrl(next: ViewId, replace = false) {
    syncUrlWith(next, named, replace);
  }

  function changeLook(next: Look) {
    setLook(next);
    const url = new URL(window.location.href);
    url.searchParams.set("look", next);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }

  function openStandaloneTool(id: ToolId) {
    if (id === "refine") setView("main");
    else if (id === "gems" || id === "grid") setView(id);
    else if (id === "infuse") compare();
    else if (id === "polish") showPolish();
    else setView("craft");
    syncUrlWith(id === "refine" ? "main" : id, named);
  }

  function stopOpening() {
    if (!opening) return;
    setOpening("");
    setBusy(false);
  }

  function goHome() {
    stopOpening();
    setLoaded(undefined);
    setView("home");
    syncUrlWith("home", undefined);
  }

  function openCharacter(target: string) {
    setLoaded(undefined);
    setRefining(initialRefining);
    setName(target);
    setOpening(target);
    setBusy(true);
    setView("main");
    syncUrlWith("main", target);
  }

  // Shares its request with the name check, so an address reads the character once.
  const openNamed = useEffectEvent(async (signal: AbortSignal) => {
    const result = await verify(true);
    if (signal.aborted) return;
    setBusy(false);
    setOpening("");
    if (result?.status !== "ready") {
      setView("home");
      syncUrlWith("home", undefined, true);
      return;
    }
    setLoaded({ data: result.data, goal: initialGoal, version: 1 });
    setView(prev => prev === "home" ? "main" : prev);
  });

  useEffect(() => {
    if (!opening) return;
    const controller = new AbortController();
    const timer = setTimeout(() => void openNamed(controller.signal));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [opening]);

  // Back and forward: the address decides which character and which menu are shown.
  const followAddress = useEffectEvent(() => {
    const params = new URLSearchParams(window.location.search);
    const target = params.get("name")?.trim() ?? "";
    const next = viewFrom(params.get("tool"), !!target);
    setLook(readLook(params.get("look")));
    if (next === "infuse") setTool(prev => prev ?? { version: 1 });
    if (next === "polish") setPolish(prev => prev ?? {});
    if (!target) {
      stopOpening();
      setLoaded(undefined);
    } else if (target !== named) {
      setLoaded(undefined);
      setRefining(initialRefining);
      setName(target);
      setOpening(target);
      setBusy(true);
    }
    setView(next);
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        // The theme used to be kept in this browser only.
        const kept = localStorage.getItem("arkplan-theme");
        if (kept) {
          setDark(kept === "dark");
          saveTheme(kept === "dark");
          localStorage.removeItem("arkplan-theme");
        }
        setHidden(localStorage.getItem(noticeKey) === "hide");
      } catch {
        setHidden(false);
      }
    });
    const onPop = () => followAddress();
    window.addEventListener("popstate", onPop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  // On a narrow screen the chosen menu can lie outside the strip.
  const menu = useRef<HTMLDivElement>(null);
  const menuShown = !!loaded || view !== "home";
  useEffect(() => {
    const strip = menu.current, chosen = strip?.querySelector("[aria-pressed=true]");
    if (!strip || !chosen) return;
    const a = strip.getBoundingClientRect(), b = chosen.getBoundingClientRect();
    if (b.left < a.left || b.right > a.right) strip.scrollLeft += b.left + b.width / 2 - a.left - a.width / 2;
  }, [view, menuShown, named]);

  function dismiss(hide: boolean) {
    setNotice(false);
    setHidden(hide);
    try {
      if (hide) localStorage.setItem(noticeKey, "hide");
      else localStorage.removeItem(noticeKey);
    } catch { /* In restricted browsers the choice lasts for this page only. */ }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || busy || invalid) return;
    setBusy(true);
    const result = await verify(true);
    setBusy(false);
    if (result?.status !== "ready" || (!loaded && belowCurrent(goal, result.data.profile.power))) return;
    if (loaded && loaded.data.profile.name !== result.data.profile.name) setRefining(initialRefining);
    const nextView = loaded || view === "grid" ? view : "main";
    setView(nextView);
    syncUrlWith(nextView, result.data.profile.name);
    setLoaded(prev => ({ data: result.data, goal: prev ? initialGoal : goal, version: (prev?.version ?? 0) + 1 }));
  }

  function compare(slot?: number, phase?: number) {
    setTool(prev => !prev || slot ? { slot, phase, version: (prev?.version ?? 0) + 1 } : prev);
    setView("infuse");
    syncUrlWith("infuse", named);
    if (slot) requestAnimationFrame(() => document.getElementById("tools")?.scrollIntoView({block: "start"}));
  }

  function showPolish(slot?: number, line?: number) {
    if (!polish || slot !== undefined) setPolish({ slot, line });
    setView("polish");
    syncUrlWith("polish", named);
    if (slot !== undefined) requestAnimationFrame(() => document.getElementById("tools")?.scrollIntoView({block: "start"}));
  }

  const pet = usePetCheck(loaded?.data.profile ?? (view==="polish" || view==="infuse" ? profile : undefined));
  const character = pet.profile ?? profile;
  const settled = loaded && !pet.checking ? pet.profile : undefined;
  useEffect(() => { if (fresh && settled) remember(settled); }, [fresh, settled]);

  // The run on the first screen of E shows the number itself, so there this is only read aloud.
  const found = profile && profile.name !== loaded?.data.profile.name && <span className={s.verified} data-quiet={(!loaded && look === "e") || undefined}>
    <CircleCheck size={16} />{profile.name} · 현재 전투력 {power(profile.power)}
  </span>;
  const feedback = (
    <div className={s.feedback} id="name-feedback" role="status" aria-live="polite">
      {check?.status === "checking" && <span data-quiet={!!loaded || look === "e" || undefined}><LoaderCircle size={15} />캐릭터 확인 중</span>}
      {check?.status === "error" && <span className={s.over}>{check.message}</span>}
      {!loaded && found}
      {invalid && <span className={s.over} id="target-warning">현재 전투력 이상의 목표를 입력해 주세요.</span>}
    </div>
  );

  const searchForm = (
    <form className={loaded ? s.search : s.firstSearch} onSubmit={submit}>
      <label className={s.query}><Search size={19} />
        <input id={loaded ? "header-character-name" : "character-name"} name="characterName"
          aria-label="캐릭터명" placeholder="캐릭터명 입력" autoComplete="off" maxLength={24}
          aria-describedby="name-feedback" aria-invalid={check?.status === "error"}
          onBlur={() => { if (!busy) void verify(); }}
          value={name} onChange={e => setName(e.target.value)} disabled={busy} />
      </label>
      {!loaded && !fresh && <GoalAmount entry current={profile?.power} goal={goal} change={setGoal} disabled={busy} />}
      <button className={s.primary} disabled={!name.trim() || busy || invalid} type="submit">
        {busy ? "조회 중" : loaded || fresh || view === "grid" ? "조회" : "스펙업 조회"}
      </button>
      {loaded && <div className={s.found} role="status">{found}</div>}
    </form>
  );

  // E has one row on top instead of two, so more of the result fits on the screen.
  const onTop = look === "e" && !!named;
  const menuStrip = (loaded || view !== "home") && <div className={s.toolbox} id="tools" ref={menu} data-dashboard={!!named}>
    {!named && <button type="button" className={s.backHome} onClick={goHome}>
      <ArrowLeft size={16} />검색으로
    </button>}
    <button aria-pressed={view === "main"} onClick={() => { setView("main"); syncUrl("main"); }}>
      {named ? <><TrendingUp size={17} />스펙업 비교</> : <><Hammer size={17} />슬롯 재련</>}
    </button>
    <button aria-pressed={view === "gems"} onClick={() => { setView("gems"); syncUrl("gems"); }}>
      <Gem size={17} />{named ? "보석" : "보석 합성"}
    </button>
    <button aria-pressed={view === "grid"} onClick={() => { setView("grid"); syncUrl("grid"); }}>
      <Layers3 size={17} />아크 그리드
    </button>
    <button aria-pressed={view === "infuse"} onClick={() => compare()}>
      <WandSparkles size={17} />마력 주입
    </button>
    <button aria-pressed={view === "polish"} onClick={() => showPolish()}>
      <Sparkles size={17} />고대 연마
    </button>
    <button aria-pressed={view === "craft"} onClick={() => { setView("craft"); syncUrl("craft"); }}>
      <Factory size={17}/>영지 제작
    </button>
  </div>;

  return (
    <div className={fresh ? s.app + " " + themes[look] : s.app} data-night={dark}>
      {look === "e" && <LookFont />}
      <LookBar look={look ?? "now"} change={changeLook} />
      <header className={s.header}>
        <div className={s.shell}>
          <button className={s.brand} onClick={goHome} aria-label="로테크 홈">
            로테크
          </button>
          {onTop && menuStrip}
          {loaded && searchForm}
          <nav>
            <button onClick={() => setNotice(true)} aria-label="공지" title="공지">
              <Megaphone size={18} /><span className={s.popTitle}>공지<ExternalLink size={11} className={s.popIcon} aria-hidden="true" /></span>
            </button>
            <button onClick={() => setInfo(true)} aria-label="계산 기준" title="계산 기준">
              <CircleQuestionMark size={18} /><span className={s.popTitle}>계산 기준<ExternalLink size={11} className={s.popIcon} aria-hidden="true" /></span>
            </button>
            <button className={s.icon} title={dark ? "라이트 모드" : "다크 모드"}
              aria-label={dark ? "라이트 모드" : "다크 모드"} onClick={() => {
                const root = document.documentElement;
                root.dataset.switching = "true";
                requestAnimationFrame(() => requestAnimationFrame(() => { delete root.dataset.switching; }));
                setDark(!dark);
                saveTheme(!dark);
              }}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
          </nav>
        </div>
      </header>
      <main className={s.shell}>
        {!loaded && view === "home" && fresh && <LookHome look={look} search={searchForm} feedback={feedback}
          open={openCharacter} tool={openStandaloneTool} accuracy={() => setNotice(true)} typed={!!name.trim()} found={profile} checking={check?.status === "checking"} />}
        {!loaded && view === "home" && !fresh && <>
          <section className={s.lookup}>
            <h1>로스트아크 스펙업 계산기</h1>
            <p>전투력 상승량과 골드 효율을 한눈에 비교하세요.</p>
            <GoalModes goal={goal} change={setGoal} disabled={busy} />
            {searchForm}
            {feedback}
            <PowerSteps goal={goal} change={setGoal} current={profile?.power}
              disabled={busy || (!!name.trim() && !profile)} />
          </section>
          <section className={s.toolHub} aria-label="단독 계산 도구">
            <div className={s.toolHubHead}>
              <h2>단독 계산 도구</h2>
              <span>아크 그리드 외에는 조회 없이 바로 계산</span>
            </div>
            <div className={s.toolGrid}>
              {toolList.map(({ id, label, desc, Icon }) => (
                <button key={id} type="button" className={s.toolItem} onClick={() => openStandaloneTool(id)}>
                  <span className={s.toolIcon}><Icon size={19} /></span>
                  <span className={s.toolText}>
                    <strong>{label}</strong>
                    <small>{desc}</small>
                  </span>
                  <ChevronRight className={s.toolArrow} size={17} />
                </button>
              ))}
            </div>
            <div className={s.homeNote}>
              <span>딜러 · 서포터 전투력 추정 · 2026.12.28</span>
              <button type="button" onClick={() => setNotice(true)}>정확도 보기<ExternalLink size={11} className={s.popIcon} aria-hidden="true" /></button>
            </div>
          </section>
        </>}
        {loaded && feedback}
        {!onTop && menuStrip}
        {view!=="craft" && pet.prompt}
        {view==="craft" && <Craft/>}
        {(loaded || view !== "home") && <div hidden={view !== "main" && view !== "gems" && view !== "grid"}>
          {loaded ? <Dashboard key={loaded.version} data={{...loaded.data,profile:pet.profile??loaded.data.profile}} initialGoal={loaded.goal} compare={compare} checking={pet.checking} collection={pet.collection}
            settings={refining} update={setRefining} showPolish={showPolish} tab={view === "gems" || view === "grid" ? view : "main"}
            showGrid={() => { setView("grid"); syncUrl("grid"); }} look={look} />
            : opening ? look === "e" ? <StrategyOpening name={opening} /> : <Opening name={opening} />
            : view === "grid" ? <section className={s.lookup}>
              <h1>아크 그리드</h1>
              <p>보유 젬으로 전투력이 가장 높은 배치를 찾고, 젬 가공과 코어 활성화의 골드 효율을 비교합니다.</p>
              {searchForm}
              {feedback}
            </section>
            : view === "gems" ? <StandaloneGems /> : <Refinement settings={refining} update={setRefining} />}
        </div>}
        {polish && (loaded || view !== "home") && <div hidden={view !== "polish"}>
          <Polish profile={character} market={loaded?.data.market ?? (check?.status === "ready" ? check.data.market : undefined)}
            initialSlot={polish.slot} initialLine={polish.line} settings={refining} update={setRefining}
            key={[character?.name, polish.slot, polish.line].join(":")} />
        </div>}
        {tool && (loaded || view !== "home") && <div hidden={view !== "infuse"}>
          <Infusion key={tool.version + ":" + (character?.name ?? "")} profile={character} settings={refining} update={setRefining}
            initialSlot={tool.slot} initialPhase={tool.phase} />
        </div>}
      </main>
      {notice && <Notice hidden={hidden} dismiss={dismiss} />}
      {info && <Basis onClose={() => setInfo(false)} />}
    </div>
  );
}
