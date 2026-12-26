"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ChevronRight, CircleCheck, CircleQuestionMark, Factory, Gem, Hammer, Layers2, LoaderCircle, Megaphone, Moon, Search, Sun, TrendingUp, WandSparkles } from "lucide-react";
import { Modal, ModelLink, power } from "./shared";
import { belowCurrent, type Goal, GoalAmount, GoalModes, initialGoal, RaidPresets, raidSource } from "./goal";
import { useCharacterCheck } from "./use-character-check";
import { Refinement } from "./refinement";
import { Craft } from "./craft";
import { initialRefining } from "@/lib/growth/refine";
import { Infusion } from "./infusion";
import { Polish } from "./polish";
import type { Snapshot } from "@/lib/growth/types";
import { Dashboard } from "./dashboard";
import s from "./planner.module.css";

const noticeKey = "arkplan-notice-dealer-score-v1";

const toolList = [
  { id: "refine", label: "슬롯 재련 비용", desc: "무기·완갑·방어구 기대 비용", Icon: Hammer },
  { id: "infuse", label: "마력 주입 비교", desc: "위상·옵션 확률과 변성 비용", Icon: WandSparkles },
  { id: "polish", label: "연마 옵션", desc: "고대 연마·번뜩임 기대 횟수", Icon: Gem },
  { id: "craft", label: "영지 제작", desc: "완제품 구매와 직접 제작 비교", Icon: Factory }
] as const;
type ToolId = (typeof toolList)[number]["id"];
type ViewId = "home" | "main" | "infuse" | "polish" | "craft";

function toolFromUrl(): ViewId {
  if (typeof window === "undefined") return "home";
  const key = new URLSearchParams(window.location.search).get("tool");
  if (key === "refine") return "main";
  if (key === "infuse" || key === "polish" || key === "craft") return key;
  return "home";
}

function Notice({ hidden, dismiss }: { hidden: boolean; dismiss: (hide: boolean) => void }) {
  const [hide, setHide] = useState(hidden);
  const close = () => dismiss(hide);
  return <Modal title="예상 전투력 계산 기준 안내" onClose={close}>
    <div className={s.notice}>
      <p>현재 전투력은 공식 전투정보실 수치입니다. 강화 후에는 캐릭터 역할에 따라 다른 계산식을 적용합니다.</p>
      <div className={s.noticeData}>
        <h3>딜러 · 아크플랜 자체 계산식 (v0.3.2)</h3>
        <p>장착 장비·연마·마력 주입·보석·혼돈의 별·뇌운의 보주까지 반영한 강화 전후 비율을 실제 전투력(고정 보주 점수 제외)에 곱합니다. Open API 공격력의 미노출 주스탯 오차 영향을 받지 않습니다.</p>
        <p>펫과 일시 효과, 일부 저레벨 보석 수치는 실제 게임과 다를 수 있습니다.</p>
        <h3>서포터 · 로아스플릿</h3>
        <p>기존 2부 추정식을 그대로 사용합니다.</p>
        <ModelLink />
      </div>
      <p>로펙의 2부 업데이트가 끝나면 계산식을 검증한 뒤 <b>인게임 전투력과 로펙 점수</b> 두 기준으로 비교할 수 있게 바꿀 예정입니다.</p>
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
        <h3>현재 전투력과 예상 전투력</h3>
        <p>현재 전투력은 공식 전투정보실에서 가져옵니다. 보상 전투력이나 LOPEC 점수가 아닙니다.</p>
        <p><b>딜러 예상 전투력 = (현재 전투력 − 고정 보주) × 장착 기반 강화 전후 비율 + 고정 보주</b></p>
        <p>딜러는 장비 16부위 기본 능력치, 장비 기본 효과 %, 공격 증폭력, 기본 공격력(뇌운의 보주 포함), 혼돈의 별, 보석·각인·아크 그리드 효과를 모두 합산해 강화 전후 비율을 구합니다. Open API 공격력의 미노출 주스탯 오차 영향을 받지 않으며, 보주 고정 점수는 강화 배율에서 제외합니다. 이 값은 실측이 아닌 추정치입니다.</p>
        <p>서포터는 기존 로아스플릿 추정식으로 변경 전후 배율을 비교합니다. 재련은 (10,000 + 변경 후 증폭력 합계)를 (10,000 + 현재 합계)로 나눈 뒤 0.974제곱합니다.</p>
        <p>각 행은 단독 변경 기준입니다. 함께 선택하면 같은 종류의 능력치와 각인 효과를 합친 뒤 다시 계산합니다. 딜러와 서포터는 다른 계수를 적용합니다.</p>
        <h3>플레이 성장</h3>
        <p>성장 경로 표의 연마는 동일 티어·등급·부위 장비를 쓰며 단계당 아이템 레벨 +5, 딜러는 해당 레벨의 장비 수치표를 우선 사용합니다. 표에 없는 경우와 서포터는 25레벨당 기본 능력치 약 15% 상승으로 계산합니다. 무작위 효과와 에스더 무기 성장은 제외합니다. 별도 연마 옵션 탭에서 고대 장비의 효과와 변환 비용을 비교할 수 있습니다.</p>
        <p>각인 슬롯은 비법서와 실링으로 성장하며, 유물 각인서 5권을 읽어 올리는 단계와 별개입니다. 전투력 계수가 확인되지 않은 각인은 추천에서 제외합니다.</p>
        <h3>골드 성장</h3>
        <p>재련은 미사용, 매번 사용, 시도별 선택의 평균 비용을 비교합니다. 성공률은 단계마다 고정하며 선택 재료를 넣으면 성공률과 장인의 기운 증가량이 두 배가 된다고 봅니다. 기본 증가량은 성공률 ÷ 2.15를 소수 둘째 자리까지 버린 값입니다. 100% 도달 다음 시도는 확정입니다. 단계별 수량·확률은 커뮤니티 자료 기반 추정입니다.</p>
        <p>불씨·바늘 투입과 전투력 1당 비용은 보유 재료도 시세로 계산합니다. 예산과 목표 전투력은 추가 지출 기준입니다. 장인의 기운은 기본 0%입니다. 각 시도에서 보유량을 차감하고 다음 단계와 부위에는 평균 잔량을 반영하므로 실제 지출은 달라질 수 있습니다.</p>
        <p>마력 주입은 경험치 0부터 계산합니다. 딜러는 확인된 저장 옵션도 위상에 맞춰 올리고, 서포터는 위상 기본 효과만 반영합니다. 마력 주입 비교 탭에서 저장 옵션의 수치 변화와 변성을 따로 계산합니다.</p>
        <p>스킬에 실제 적용된 보석만 비교합니다. 캐릭터 귀속 보석은 기본으로 유지하고 합성 재료로 쓰지 않습니다. 귀속 보석 교체는 빈 공유 슬롯이 충분할 때만 선택할 수 있습니다. 원정대 합산은 같은 슬롯을 쓰는 캐릭터만 포함하며 현재 캐릭터의 성장 계획과 별도로 표시합니다. 1~6레벨 효과는 추정치입니다.</p>
        <p>직접 추가한 항목은 고정합니다. 나머지는 가격이 있는 골드 성장만 비교합니다. 예산을 입력하면 예상 전투력이 가장 높은 조합을, 목표 전투력이나 상승량을 입력하면 목표 이상이 되는 예상 비용이 낮은 조합을 찾습니다. 딜러의 조합이 많으면 중간 후보를 추리므로 최저 비용을 보장하지 않습니다.</p>
        <p>레이드 컷은 2부 콘텐츠 입장에 필요한 최소 전투력입니다. 파티 모집 조건과 다를 수 있고, 예상치로 실제 입장을 보장할 수는 없습니다.</p>
        <h3>자료 출처 · 2026.12.23 패치 기준</h3>
        <div className={s.sources}>
          <a href="https://lostark.game.onstove.com/News/Notice/Views/13623" target="_blank" rel="noreferrer">공식 패치 노트</a>
          <a href="https://lostark.game.onstove.com/GameGuide/Pages/각인" target="_blank" rel="noreferrer">각인 가이드</a>
          <ModelLink />
          <a href={raidSource} target="_blank" rel="noreferrer">공식 입장 조건표</a>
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

export default function GrowthPlanner() {
  const [dark, setDark] = useState(false);
  const [info, setInfo] = useState(false);
  const [notice, setNotice] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [name, setName] = useState("");
  const [loaded, setLoaded] = useState<Loaded>();
  const [goal, setGoal] = useState(initialGoal);
  const [busy, setBusy] = useState(false);
  const [composing, setComposing] = useState(false);
  const [view, setView] = useState<ViewId>("home");
  const [polish, setPolish] = useState<{ slot?: number; line?: number }>();
  const [cores, setCores] = useState("");
  const [refining, setRefining] = useState(initialRefining);
  const [tool, setTool] = useState<{ slot?: number; phase?: number; version: number }>();
  const { check, verify } = useCharacterCheck(name.trim(), composing);
  const profile = check?.status === "ready" ? check.data.profile : undefined;
  const invalid = !loaded && belowCurrent(goal, profile?.power);

  function syncUrl(next: ViewId, replace = false) {
    if (typeof window === "undefined" || loaded) return;
    const url = new URL(window.location.href);
    const param = next === "main" ? "refine" : next === "home" ? null : next;
    if (param) url.searchParams.set("tool", param);
    else url.searchParams.delete("tool");
    const target = url.pathname + url.search + url.hash;
    if (replace) window.history.replaceState(null, "", target);
    else window.history.pushState(null, "", target);
  }

  function openStandaloneTool(id: ToolId) {
    if (id === "refine") setView("main");
    else if (id === "infuse") compare();
    else if (id === "polish") showPolish();
    else setView("craft");
    syncUrl(id === "refine" ? "main" : id);
  }

  function goHome() {
    setLoaded(undefined);
    setView("home");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("tool");
      window.history.pushState(null, "", url.pathname + url.search + url.hash);
    }
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        setDark(localStorage.getItem("arkplan-theme") === "dark");
        setHidden(localStorage.getItem(noticeKey) === "hide");
      } catch {
        setHidden(false);
      }
      const initial = toolFromUrl();
      if (initial !== "home") {
        if (initial === "infuse") setTool({ version: 1 });
        if (initial === "polish") setPolish({});
        setView(initial);
      }
    });
    const onPop = () => {
      const next = toolFromUrl();
      if (next === "infuse") setTool(prev => prev ?? { version: 1 });
      if (next === "polish") setPolish(prev => prev ?? {});
      setView(next);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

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
    if (!name.trim() || busy || composing || invalid) return;
    setBusy(true);
    const result = await verify(true);
    setBusy(false);
    if (result?.status !== "ready" || (!loaded && belowCurrent(goal, result.data.profile.power))) return;
    if (loaded && loaded.data.profile.name !== result.data.profile.name) setRefining(initialRefining);
    if (!loaded) {
      setView("main");
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.delete("tool");
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
    }
    setLoaded(prev => ({ data: result.data, goal: prev ? initialGoal : goal, version: (prev?.version ?? 0) + 1 }));
  }

  function compare(slot?: number, phase?: number) {
    setTool(prev => !prev || slot ? { slot, phase, version: (prev?.version ?? 0) + 1 } : prev);
    setView("infuse");
    if (!loaded) syncUrl("infuse");
    if (slot) requestAnimationFrame(() => document.getElementById("tools")?.scrollIntoView({block: "start"}));
  }

  function showPolish(slot?: number, line?: number) {
    if (!polish || slot !== undefined) setPolish({ slot, line });
    setView("polish");
    if (!loaded) syncUrl("polish");
    if (slot !== undefined) requestAnimationFrame(() => document.getElementById("tools")?.scrollIntoView({block: "start"}));
  }

  const character = loaded?.data.profile ?? profile;

  const feedback = (
    <div className={s.feedback} id="name-feedback" role="status" aria-live="polite">
      {check?.status === "checking" && <span><LoaderCircle size={15} />캐릭터 확인 중</span>}
      {check?.status === "error" && <span className={s.over}>{check.message}</span>}
      {profile && profile !== loaded?.data.profile && <span className={s.verified}>
        <CircleCheck size={16} />{profile.name} · 현재 전투력 {power(profile.power)}
      </span>}
      {invalid && <span className={s.over} id="target-warning">현재 전투력 이상의 목표를 입력해 주세요.</span>}
    </div>
  );

  const searchForm = (
    <form className={loaded ? s.search : s.firstSearch} onSubmit={submit}>
      <label className={s.query}><Search size={19} />
        <input id={loaded ? "header-character-name" : "character-name"} name="characterName"
          aria-label="캐릭터명" placeholder="캐릭터명 입력" autoComplete="off" maxLength={24}
          aria-describedby="name-feedback" aria-invalid={check?.status === "error"}
          onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
          onBlur={() => { if (!busy) void verify(); }}
          value={name} onChange={e => setName(e.target.value)} disabled={busy} />
      </label>
      {!loaded && <GoalAmount entry current={profile?.power} goal={goal} change={setGoal} disabled={busy} />}
      <button className={s.primary} disabled={!name.trim() || busy || invalid} type="submit">
        {busy ? "조회 중" : loaded ? "불러오기" : "성장 경로 찾기"}
      </button>
    </form>
  );

  return (
    <div className={s.app} data-night={dark}>
      <header className={s.header}>
        <div className={s.shell}>
          <button className={s.brand} onClick={goHome} aria-label="아크플랜 홈">
            <Layers2 strokeWidth={2.6} size={26} />아크플랜
          </button>
          {loaded && searchForm}
          <nav>
            <button onClick={() => setNotice(true)} aria-label="공지" title="공지">
              <Megaphone size={18} /><span>공지</span>
            </button>
            <button onClick={() => setInfo(true)} aria-label="계산 기준" title="계산 기준">
              <CircleQuestionMark size={18} /><span>계산 기준</span>
            </button>
            <button className={s.icon} title={dark ? "라이트 모드" : "다크 모드"}
              aria-label={dark ? "라이트 모드" : "다크 모드"} onClick={() => {
                setDark(!dark);
                try { localStorage.setItem("arkplan-theme", dark ? "light" : "dark"); } catch { /* session only */ }
              }}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
          </nav>
        </div>
      </header>
      <main className={s.shell}>
        {!loaded && view === "home" && <>
          <section className={s.lookup}>
            <h1>로스트아크 성장 플래너</h1>
            <p>내 캐릭터의 예상 전투력과 골드 효율을 비교하세요.</p>
            <GoalModes goal={goal} change={setGoal} disabled={busy} />
            {searchForm}
            {feedback}
            <RaidPresets goal={goal} change={setGoal} current={profile?.power}
              disabled={busy || (!!name.trim() && !profile)} />
          </section>
          <section className={s.toolHub} aria-label="단독 계산 도구">
            <div className={s.toolHubHead}>
              <h2>단독 계산 도구</h2>
              <span>캐릭터 조회 없이 바로 계산</span>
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
              <span>딜러 자체 계산식 v0.3.2 · 2026.12.23 기준</span>
              <button type="button" onClick={() => setNotice(true)}>업데이트 안내</button>
            </div>
          </section>
        </>}
        {loaded && feedback}
        {(loaded || view !== "home") && <div className={s.toolbox} id="tools" data-dashboard={!!loaded}>
          {!loaded && <button type="button" className={s.backHome} onClick={goHome}>
            <ArrowLeft size={16} />검색으로
          </button>}
          <button aria-pressed={view === "main"} onClick={() => { setView("main"); if (!loaded) syncUrl("main"); }}>
            {loaded ? <><TrendingUp size={18} />성장 경로</> : <><Hammer size={18} />슬롯 재련 비용</>}
          </button>
          <button aria-pressed={view === "infuse"} onClick={() => compare()}>
            <WandSparkles size={18} />마력 주입 비교
          </button>
          <button aria-pressed={view === "polish"} onClick={() => showPolish()}>
            <Gem size={18} />연마 옵션
          </button>
          <button aria-pressed={view === "craft"} onClick={() => { setView("craft"); if (!loaded) syncUrl("craft"); }}>
            <Factory size={18}/>영지 제작
          </button>
        </div>}
        {view==="craft" && <Craft/>}
        {(loaded || view !== "home") && <div hidden={view !== "main"}>
          {loaded ? <Dashboard key={loaded.version} data={loaded.data} initialGoal={loaded.goal} compare={compare}
            settings={refining} update={setRefining} showPolish={showPolish} />
            : <Refinement settings={refining} update={setRefining} />}
        </div>}
        {polish && (loaded || view !== "home") && <div hidden={view !== "polish"}>
          <Polish profile={character} market={loaded?.data.market ?? (check?.status === "ready" ? check.data.market : undefined)}
            initialSlot={polish.slot} initialLine={polish.line}
            key={[character?.name, polish.slot, polish.line].join(":")} />
        </div>}
        {tool && (loaded || view !== "home") && <div hidden={view !== "infuse"}>
          <Infusion key={tool.version + ":" + (character?.name ?? "")} profile={character} stock={cores} setStock={setCores}
            initialSlot={tool.slot} initialPhase={tool.phase} />
        </div>}
      </main>
      {notice && <Notice hidden={hidden} dismiss={dismiss} />}
      {info && <Basis onClose={() => setInfo(false)} />}
    </div>
  );
}
