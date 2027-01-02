"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, CircleCheck, CircleQuestionMark, ExternalLink, Factory, Gem, Hammer, Layers3, LoaderCircle, Megaphone, Moon, Search, Sparkles, Sun, TrendingUp, WandSparkles } from "lucide-react";
import { Modal, ModelLink, power } from "./shared";
import { entrySource } from "@/lib/growth/thresholds";
import { usePetCheck } from "./pet-check";
import { useCharacterCheck } from "./use-character-check";
import { Refinement } from "./refinement";
import { Craft } from "./craft";
import { StandaloneGems } from "./gems-tab";
import { initialRefining } from "@/lib/growth/refine";
import { Infusion } from "./infusion";
import { decodeInfusion, encodeInfusion, type InfusionLink } from "@/lib/growth/infusion-link";
import type { Effect } from "@/lib/growth/infusion";
import { Polish } from "./polish";
import type { Snapshot } from "@/lib/growth/types";
import { Logo } from "./logo";
import { Home } from "./home";
import { Result, ResultOpening } from "./result";
import { GridIntro } from "./grid-intro";
import { GuideLink } from "./tool-title";
import { toolList, transmute, type ToolId } from "./tools";
import { unofficial } from "../site";
import { AskLink } from "../ask-link";
import { pageTitle } from "../page-meta";
import { remember } from "./recent";
import { AdBottom, AdReturn, AdSides, useAds } from "./ads";
import ad from "./ads.module.css";
import s from "./planner.module.css";
import theme from "./theme.module.css";

// A cookie, so the server can draw the first screen in the right theme.
function saveTheme(dark: boolean) {
  document.cookie = `arkplan-theme=${dark ? "dark" : "light"}; path=/; max-age=31536000; samesite=lax`;
}

const noticeKey = "arkplan-notice-dealer-score-v1";

type ViewId = "home" | "main" | "gems" | "grid" | "infuse" | "polish" | "craft";

/** The infusion menu has a second page with an address of its own. */
const rollingKey = transmute.id;
type Place = ViewId | typeof rollingKey;

/** A calculator has a path of its own, a character stands in the query of the first page. */
function addressOf(next: Place, charName?: string, request?: InfusionLink) {
  if (!charName) return next === "home" ? "/" : "/" + (next === "main" ? "refine" : next);
  const query = new URLSearchParams({ name: charName });
  if (next !== "main" && next !== "home") query.set("tool", next);
  if (next === "infuse" && request) query.set("infusion", encodeInfusion(request));
  return "/?" + query;
}

function syncUrlWith(next: Place, charName?: string, replace = false, request?: InfusionLink) {
  if (typeof window === "undefined") return;
  const target = addressOf(next, charName, request);
  if (replace) window.history.replaceState(null, "", target);
  else window.history.pushState(null, "", target);
}

function viewFrom(key: string | null, hasName: boolean): ViewId {
  if (key === "gems" || key === "grid" || key === "infuse" || key === "polish" || key === "craft") return key;
  if (key === rollingKey) return "infuse";
  if (key === "refine") return "main";
  return hasName ? "main" : "home";
}

function Notice({ hidden, dismiss }: { hidden: boolean; dismiss: (hide: boolean) => void }) {
  const [hide, setHide] = useState(hidden);
  const close = () => dismiss(hide);
  return <Modal title="전투력 계산 정확도 안내" size="wide" onClose={close}>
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
    <Modal title="전투력과 비용 계산 기준" size="full" onClose={onClose}>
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
        <p>동료와 펫 도감은 공격력에 합쳐져 나와서, 원정대 캐릭터들의 공격력으로 합계를 거꾸로 계산합니다.</p>
        <h3>골드 강화</h3>
        <p>아바타는 착용 중인 무기·머리·상의·하의 부위 중 주스탯 2% 미만인 부위만 골라 직업별 공식 거래소 최저가(영웅 1% · 전설 2%)를 불러와 비교합니다. 상하의 일체형 세트는 상의·하의로 절반씩 나눠 계산합니다.</p>
        <p>보유 젬 재배치는 장착 젬과 등록한 젬·코어로 만들 수 있는 배치 가운데 2부 전투력이 가장 높은 것을 찾습니다. 젬 목록은 화면 공유나 스크린샷에서 브라우저가 직접 읽으며 서버로 보내지 않습니다.</p>
        <p>아크 그리드 젬은 장착 젬 하나를 바꾸는 경우의 평균 가공비와 거래소 구매가를 비교합니다. 코어 등급 자체를 바꾸는 비용은 별도입니다.</p>
        <p>재련은 불씨·바늘을 최적으로 넣을 때, 안 넣을 때, 매번 넣을 때의 평균 비용을 비교합니다. 성공률은 단계마다 고정하며 선택 재료를 넣으면 성공률과 장인의 기운 증가량이 두 배가 됩니다. 기본 증가량은 성공률 ÷ 2.15 소수 둘째 자리 버림입니다.</p>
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
        <h3>로스트아크와의 관계</h3>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- next/link throws on a click in the built site */}
        <p>{unofficial} 로스트아크의 이름과 이미지에 대한 권리는 스마일게이트에 있습니다. <a href="/guide">계산 방법</a> · <a href="/privacy">개인정보 안내</a></p>
      </div>
    </Modal>
  );
}

const icons = { refine: Hammer, gems: Gem, grid: Layers3, infuse: WandSparkles, polish: Sparkles, craft: Factory };

type Loaded = { data: Snapshot; version: number };

/** `link` is what the address names, so the server already draws that screen instead of the home screen. */
export default function GrowthPlanner({ link, night }: { link: { name: string; tool: string; infusion?: string }; night: boolean }) {
  const linked = viewFrom(link.tool, !!link.name);
  const [dark, setDark] = useState(night);
  const [info, setInfo] = useState(false);
  const [notice, setNotice] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [name, setName] = useState(link.name);
  const [loaded, setLoaded] = useState<Loaded>();
  const [busy, setBusy] = useState(!!link.name);
  // The character the address names, until it has loaded.
  const [opening, setOpening] = useState(link.name);
  const [view, setView] = useState<ViewId>(linked);
  const [polish, setPolish] = useState<{ slot?: number; line?: number } | undefined>(linked === "polish" ? {} : undefined);
  const [refining, setRefining] = useState(initialRefining);
  // Stays once opened, so its numbers are kept, but is no hidden part of the other calculators.
  const [refined, setRefined] = useState(linked === "main");
  if (view === "main" && !refined) setRefined(true);
  const [tool, setTool] = useState<{ request?: InfusionLink; version: number } | undefined>(() =>
    linked === "infuse" ? { request: link.name ? decodeInfusion(link.infusion ?? null) : undefined, version: 1 } : undefined);
  const [rolling, setRolling] = useState(link.tool === rollingKey);
  const { check, verify } = useCharacterCheck(name.trim());
  const profile = check?.status === "ready" ? check.data.profile : undefined;
  const named = loaded?.data.profile.name ?? (opening || undefined);

  // None while a character is still read.
  const ads = useAds() && !opening && (loaded || view !== "home" ? "tools" : "home");

  function syncUrl(next: ViewId, replace = false) {
    syncUrlWith(next, named, replace);
  }

  function openTool(id: ToolId) {
    if (id === "infuse") return compare();
    if (id === "polish") return showPolish();
    const next = id === "refine" ? "main" : id;
    setView(next);
    syncUrl(next);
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
    setLoaded({ data: result.data, version: 1 });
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
    const params = new URLSearchParams(window.location.search), key = window.location.pathname.slice(1) || params.get("tool");
    const target = params.get("name")?.trim() ?? "";
    const next = viewFrom(key, !!target);
    setRolling(key === rollingKey);
    if (next === "infuse") {
      const request = target ? decodeInfusion(params.get("infusion")) : undefined;
      setTool(prev => ({ request, version: (prev?.version ?? 0) + 1 }));
    } else if (target !== named) setTool(undefined);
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

  // The address changes without a new page, so the title of the tab has to follow by hand.
  const place = named || view === "home" ? undefined : view === "infuse" && rolling ? rollingKey : view === "main" ? "refine" : view;
  useEffect(() => { document.title = pageTitle(place); }, [place]);

  // On a narrow screen the chosen menu can lie outside the strip.
  const menu = useRef<HTMLDivElement>(null);
  const menuShown = !!loaded || view !== "home";
  useEffect(() => {
    const strip = menu.current, chosen = strip?.querySelector("[aria-pressed=true], [aria-current]");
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
    if (!name.trim() || busy) return;
    setBusy(true);
    const result = await verify(true);
    setBusy(false);
    if (result?.status !== "ready") return;
    if (loaded && loaded.data.profile.name !== result.data.profile.name) {
      setRefining(initialRefining);
      setTool(view === "infuse" ? { version: 1 } : undefined);
    }
    const nextView = loaded || view === "grid" ? view : "main";
    setView(nextView);
    syncUrlWith(nextView === "infuse" && rolling ? rollingKey : nextView, result.data.profile.name);
    setLoaded(prev => ({ data: result.data, version: (prev?.version ?? 0) + 1 }));
  }

  function compare(slot?: number, phase?: number, lines: Effect[] = []) {
    const request = slot && phase ? { slot, phase, lines } : undefined;
    if (!tool || request || tool.request) setTool({ request, version: (tool?.version ?? 0) + 1 });
    setView("infuse");
    if (request) setRolling(false);
    syncUrlWith(rolling && !request ? rollingKey : "infuse", named, false, request);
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
  useEffect(() => { if (settled) remember(settled); }, [settled]);

  // The run on the first screen shows the number itself, so there this is only read aloud.
  const found = profile && profile.name !== loaded?.data.profile.name && <span className={s.verified} data-quiet={!loaded || undefined}>
    <CircleCheck size={16} />{profile.name} · 현재 전투력 {power(profile.power)}
  </span>;
  const feedback = (
    <div className={s.feedback} id="name-feedback" role="status" aria-live="polite">
      {check?.status === "checking" && <span data-quiet="true"><LoaderCircle size={15} />캐릭터 확인 중</span>}
      {check?.status === "error" && <span className={s.over}>{check.message}{loaded && " 현재 표시 중: " + loaded.data.profile.name}</span>}
      {!loaded && found}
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
      <button className={s.primary} disabled={!name.trim() || busy} type="submit">
        {busy ? "조회 중" : "조회"}
      </button>
      {loaded && <div className={s.found} role="status">{found}</div>}
    </form>
  );

  const menuStrip = (loaded || view !== "home") && <div className={s.toolbox} id="tools" ref={menu} data-dashboard={!!named}>
    {!named && <button type="button" className={s.backHome} onClick={goHome}>
      <ArrowLeft size={16} />검색으로
    </button>}
    {toolList.map(({ id, label }) => {
      const chosen = viewFrom(id, true) === view, Icon = named && id === "refine" ? TrendingUp : icons[id];
      const open = () => openTool(id);
      if (named) return <button key={id} type="button" aria-pressed={chosen} onClick={open}><Icon size={17} />{id === "refine" ? "스펙업 비교" : id === "gems" ? "보석" : label}</button>;
      // Without a character every calculator is a page, so the menu is made of links.
      return <a key={id} href={"/" + id} aria-current={chosen ? "page" : undefined} onClick={e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        open();
      }}><Icon size={17} />{label}</a>;
    })}
  </div>;

  return (
    <div className={s.app + " " + theme.site + " " + ad.page} data-night={dark} data-ads={ads || undefined}>
      <header className={s.header}>
        <div className={s.shell}>
          <button className={s.brand} onClick={goHome} aria-label="로테크 홈">
            <Logo size={22} />로테크
          </button>
          {/* One row on top instead of two, so more of the result fits on the screen. */}
          {named && menuStrip}
          {loaded && searchForm}
          <nav>
            <button onClick={() => setNotice(true)} aria-label="공지" title="공지">
              <Megaphone size={18} /><span className={s.popTitle}>공지<ExternalLink size={11} className={s.popIcon} aria-hidden="true" /></span>
            </button>
            <button onClick={() => setInfo(true)} aria-label="계산 기준" title="계산 기준">
              <CircleQuestionMark size={18} /><span className={s.popTitle}>계산 기준<ExternalLink size={11} className={s.popIcon} aria-hidden="true" /></span>
            </button>
            <AskLink />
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
      {ads === "tools" && <AdSides />}
      <main className={s.shell}>
        {!loaded && view === "home" && <Home search={searchForm} feedback={feedback}
          open={openCharacter} tool={openTool} accuracy={() => setNotice(true)} typed={!!name.trim()} found={profile} checking={check?.status === "checking"} ads={ads === "home"} />}
        {loaded && feedback}
        {!named && menuStrip}
        {view!=="craft" && pet.prompt}
        {view==="craft" && <Craft alone={!named} />}
        {(loaded || view !== "home") && <div hidden={view !== "main" && view !== "gems" && view !== "grid"}>
          {loaded ? <Result key={loaded.version} data={{...loaded.data,profile:pet.profile??loaded.data.profile}} compare={compare} paused={view !== "main"} checking={pet.checking} collection={pet.collection}
            settings={refining} update={setRefining} showPolish={showPolish} tab={view === "gems" || view === "grid" ? view : "main"}
            showGrid={() => { setView("grid"); syncUrl("grid"); }} />
            : opening ? <ResultOpening name={opening} />
            : view === "grid" ? <section className={s.lookup}>
              <h1>아크 그리드</h1>
              <p>보유 젬으로 전투력이 가장 높은 배치를 찾고, 젬 가공과 코어 활성화의 골드 효율을 비교합니다. <GuideLink topic="grid" /></p>
              {searchForm}
              {feedback}
              <GridIntro />
            </section>
            : view === "gems" ? <StandaloneGems /> : refined && <Refinement settings={refining} update={setRefining} />}
        </div>}
        {polish && (loaded || view !== "home") && <div hidden={view !== "polish"}>
          <Polish alone={!named} profile={character} market={loaded?.data.market ?? (check?.status === "ready" ? check.data.market : undefined)}
            initialSlot={polish.slot} initialLine={polish.line} settings={refining} update={setRefining}
            key={[character?.name, polish.slot, polish.line].join(":")} />
        </div>}
        {tool && !opening && (loaded || view !== "home") && <div hidden={view !== "infuse"}>
          <Infusion alone={!named} key={tool.version + ":" + (character?.name ?? "")} profile={character} settings={refining} update={setRefining}
            initial={tool.request} active={view === "infuse"} rolling={rolling} setRolling={next => { setRolling(next); syncUrlWith(next ? rollingKey : "infuse", named); }} />
        </div>}
      </main>
      {ads === "tools" && <AdBottom />}
      {ads && <AdReturn quiet={view === "grid" || (view === "infuse" && rolling)} />}
      {notice && <Notice hidden={hidden} dismiss={dismiss} />}
      {info && <Basis onClose={() => setInfo(false)} />}
    </div>
  );
}
