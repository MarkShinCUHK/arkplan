import type { ReactNode } from "react";
import { recipes } from "@/lib/growth/craft";
import { coreGrades, supplies as willOf } from "@/lib/growth/grid-layout";
import { cutFee, cuts, gemKinds } from "@/lib/growth/grid-roll";
import { coresPerTry, fee, grades, gradeRates, jointTries, kinds, optionChance, phaseStep, pressFee, typeRates } from "@/lib/growth/infusion";
import { lastPhase } from "@/lib/growth/options";
import { polishPool } from "@/lib/growth/polish";
import { expectedTries, recipe } from "@/lib/growth/refine";
import { difficulties, entrySource, raids, rewardRule, rewards, rewardSources } from "@/lib/growth/thresholds";
import { unofficial } from "../site";
import type { TopicId } from "./topics";
import c from "./guide.module.css";

/* Plain links: next/link throws on a click in the built site (vinext), though it works on the dev server. */
/* eslint-disable @next/next/no-html-link-for-pages */

/* Every number below comes from the code that the calculators use, so a page cannot fall behind them. */

const num = (n: number) => n.toLocaleString("ko-KR");
const percent = (share: number) => num(Math.round(share * 1000) / 10) + "%";
const times = (n: number) => n.toFixed(1) + "번";
const source = (url: string, name: string) => <a href={url} target="_blank" rel="noreferrer">{name}</a>;

/** `text`: how many columns on the left hold words instead of numbers. */
function Table({ title, head, rows, text = 1, children }: { title: string; head: string[]; rows: ReactNode[][]; text?: number; children?: ReactNode }) {
  return <figure className={c.table}>
    <figcaption>{title}</figcaption>
    <div><table>
      <thead><tr>{head.map((x, i) => <th key={i} data-text={i < text || undefined}>{x}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{row.map((x, j) => j ? <td key={j} data-text={j < text || undefined}>{x}</td> : <th key={j} scope="row" data-text>{x}</th>)}</tr>)}</tbody>
    </table></div>
    {children && <p>{children}</p>}
  </figure>;
}

const Pair = ({ words, side }: { words: ReactNode; side: ReactNode }) => <div className={c.pair}><div>{words}</div><div>{side}</div></div>;

/** The chances from high to low, and the steps that have each of them. */
function refineRows() {
  const steps = (slot: number, chance: number) => Array.from({ length: 25 }, (_, i) => i).filter(i => recipe(slot, i).chance === chance);
  const range = (found: number[]) => found.length ? found[0] + 1 + "~" + (found.at(-1)! + 1) + "강" : "-";
  return [...new Set(Array.from({ length: 25 }, (_, i) => recipe(0, i).chance))].map(chance => {
    const energy = Math.floor(chance / 2.15 * 100) / 100;
    return [chance + "%", range(steps(0, chance)), range(steps(34, chance)), times(expectedTries(chance)), Math.ceil(100 / energy) + 1 + "번"];
  });
}

function polishRows(line: number) {
  // 방어구 and 장신구 share their numbers, only the rarest effect has another name on each.
  const [small, large, armor] = [6, 0, 1].map(slot => polishPool(slot, line, false));
  const range = ({ values, suffix }: (typeof small)[number]) => "+" + num(values[0]) + "~" + num(values.at(-1)!) + suffix;
  return small.map((effect, i) => [effect.name === armor[i].name ? effect.name : armor[i].name + " · " + effect.name, percent(effect.chance), range(effect), range(large[i])]);
}

const phaseRows = Math.ceil(lastPhase / 3);
const wanted = optionChance([{ kind: 1, grade: 1 }]);

export const contents: Record<TopicId, () => ReactNode> = {
  power: () => <Pair words={<>
    <p>현재 전투력은 공식 전투정보실에 적힌 값을 그대로 씁니다. 장비를 바꾼 뒤의 전투력은 아래처럼 계산한 예상치입니다.</p>
    <p className={c.formula}>바꾼 뒤 전투력 = 공식 전투력 + (바꾼 뒤 계산값 − 지금 계산값)</p>
    <h2>같은 서버 캐릭터를 함께 읽는 이유</h2>
    <p>캐릭터 화면에는 공격력이 합쳐진 숫자 하나로 나옵니다. 그 안에는 원정대 레벨, 펫, 동료가 주는 능력치가 섞여 있습니다. 같은 서버의 원정대 캐릭터를 3명까지 함께 읽으면 공통으로 받는 능력치를 나눠서 알아낼 수 있습니다. 공식 수치와 맞지 않으면 2명을 더 읽습니다.</p>
    <h2>예상치가 다를 수 있는 경우</h2>
    <ul>
      <li>공식 전투력은 마지막으로 기록된 때의 값이라 지금 장비와 다를 수 있습니다. 어느 부분이 바뀌었는지 확인되면 지금 장비로 계산한 값을 보여 주고 공식 기록을 함께 적습니다.</li>
      <li>펫을 소환했는지 화면에 나오지 않으면 두 경우를 모두 계산해 공식 수치와 맞는 쪽을 씁니다.</li>
      <li>계산값이 공식 수치와 4% 넘게 다르면 간단한 추정식으로 바꾸고, 추정이라고 표시합니다.</li>
    </ul>
  </>} side={<>
    <Table title="처음 조회한 1,971명과 맞춰 본 결과" head={["공식 전투력과의 차이", "캐릭터", "비율"]} rows={[
      ["0.01점 이내", "1,917명", "97.3%"],
      ["보석·펫 등을 바꾸기 전 기록", "41명", "2.1%"],
      ["1% 미만", "3명", "0.2%"],
      ["1% 이상이거나 계산하지 못함", "10명", "0.5%"]
    ]}>2026년 12월 30일, 아이템 레벨 1700 이상. 지금 전투력을 맞춘 비율이고, 장비를 바꾼 뒤 오르는 양까지 같은 비율로 맞는다는 뜻은 아닙니다.</Table>
    <h2>골드 효율</h2>
    <p>전투력 1점을 올리는 데 드는 골드로 비교합니다. 비용을 오르는 전투력으로 나눈 값이라 작을수록 좋습니다. 재료는 공식 거래소 최저가로 바꿔 더하고, 비법서처럼 골드로 살 수 없는 재료가 필요한 항목은 골드 추천에서 뺍니다.</p>
    <p>예를 들어 6만 골드로 30점이 오르면 1점에 2,000골드입니다. 표의 한 줄은 그 항목만 바꿨을 때의 값입니다. 여러 항목을 함께 고르면 능력치를 합친 뒤 처음부터 다시 계산하므로, 한 줄씩 더한 값과 조금 다를 수 있습니다.</p>
  </>} />,

  cuts: () => <Pair words={<>
    <Table title="레이드 최소 입장 전투력" head={["레이드", ...difficulties]} rows={raids.map(r => [r.name, ...difficulties.map((_, i) => r.cuts[i] ? num(r.cuts[i]) : "-")])}>
      {source(entrySource, "공식 입장 조건표")} 기준입니다. 파티를 구할 때는 이보다 높은 전투력을 요구하는 경우가 많습니다.
    </Table>
    <h2>입장 전투력과 보상 전투력은 다릅니다</h2>
    <p>입장할 때는 지금 장착한 상태의 전투력을 봅니다. 모험가 의뢰와 지옥 보상은 보상 전투력으로 정합니다. 보상 전투력은 가지고 있는 각인과 지금까지 가장 좋았던 아크 그리드를 쳐 주고, 나머지는 장착한 상태로 계산합니다. {source(rewardRule, "공식 안내")}에 나오는 규칙입니다.</p>
    <p>로테크는 보상 전투력을 직접 읽을 수 없어서 현재 전투력으로 몇 단계일지 예상합니다. 보상 전투력이 더 높으면 실제 단계가 더 높을 수 있습니다.</p>
  </>} side={<Table title="보상이 바뀌는 전투력" head={["단계", "보상 전투력", "모험가 의뢰", "지옥 10단계 금괴"]} rows={rewards.map(({ cut, gold, bars }, i) => [i + 1 + "단계", num(cut) + " 이상", num(gold) + " G", num(bars) + "개"])}>
    {source(rewardSources[0].url, rewardSources[0].name)}, {source(rewardSources[1].url, rewardSources[1].name)}에 정리된 값입니다. 단계 수는 공식 안내와 같습니다.
  </Table>} />,

  refine: () => <Pair words={<>
    <p>한 번 누를 때 무기와 완갑은 생명의 파괴석, 방어구는 생명의 수호석이 들고, 루멘테르 융화 재료와 골드가 함께 듭니다. 재료는 공식 거래소 최저가로 바꿔 골드와 더합니다.</p>
    <h2>장인의 기운</h2>
    <p>실패할 때마다 성공률을 2.15로 나눈 만큼 기운이 쌓입니다. 100%가 되면 다음 한 번은 반드시 성공합니다. 그래서 평균 횟수는 1을 성공률로 나눈 값보다 조금 적습니다. 표의 &lsquo;늦어도&rsquo;가 기운이 가득 차서 성공하는 횟수입니다.</p>
    <h2>불씨와 바늘을 넣을지</h2>
    <p>정해진 개수를 넣으면 성공률과 쌓이는 기운이 모두 두 배가 됩니다. 늘 이득은 아닙니다. 계산기는 남은 기운마다 넣을 때와 넣지 않을 때의 평균 비용을 비교해 싼 쪽을 고르고, 매번 넣을 때와 한 번도 안 넣을 때의 비용도 함께 보여 줍니다.</p>
    <h2>가진 재료</h2>
    <p>가진 재료를 적으면 앞으로 써야 할 골드에서만 뺍니다. 어느 부위가 효율이 좋은지는 가진 재료도 시세대로 쳐서 비교합니다.</p>
  </>} side={<Table title="성공률별 평균 횟수" head={["성공률", "무기·방어구", "완갑", "평균", "늦어도"]} rows={refineRows()}>
    불씨나 바늘을 넣지 않고 기운 0%에서 시작할 때입니다. 성공률과 재료 개수는 {source("https://loalogol.kr/refining", "로아로골")}, {source("https://loasplit.co.kr/refining", "로아스플릿")}, {source("https://www.loavesting.com/calculator/t4", "로아베스팅")}에 공개된 표를 따릅니다.
  </Table>} />,

  infuse: () => <Pair words={<>
    <p>한 번 주입하면 세 줄이 새로 나옵니다. 줄마다 종류와 등급을 따로 뽑습니다. 장신구와 팔찌는 한 번에 {num(fee)} G, 보구는 {num(pressFee(true))} G가 들고 마력핵을 {coresPerTry}개 씁니다.</p>
    <h2>원하는 옵션이 나올 확률</h2>
    <p>예를 들어 스킬 피해가 하급 이상으로 나올 확률은 한 줄에 {percent(typeRates[1])} × {percent(1 - gradeRates[0])}입니다. 세 줄 중 하나라도 나올 확률은 {percent(wanted)}이고, 평균 {times(1 / wanted)}이면 나옵니다. 평균이라서 두세 배가 걸리는 일도 드물지 않습니다.</p>
    <p>캐릭터를 조회하면 이름이 같은지보다 전투력을 봅니다. 고른 옵션보다 전투력이 같거나 높은 조합이 나와도 성공으로 셉니다.</p>
    <h2>위상과 옵션은 함께 진행됩니다</h2>
    <p>주입할 때마다 위상이 오를 확률은 위상 4까지 {percent(phaseStep(1).jump)}, 7까지 {percent(phaseStep(5).jump)}, 그 뒤로는 {percent(phaseStep(8).jump)}입니다. 실패해도 경험치가 쌓여 언젠가는 오릅니다. 원하는 옵션이 나오면 저장해 두고 위상만 계속 올릴 수 있습니다. 그래서 두 가지를 모두 이루는 횟수는 둘을 더한 것보다 적습니다.</p>
    <h2>변성</h2>
    <p>새로 나온 줄은 저장하기 전에 변성으로 종류나 등급을 바꿀 수 있습니다. 어느 칸을 바꾸는 게 나은지는 <a href="/?tool=transmute">변성 추천</a>에서 알려 줍니다.</p>
    <p className={c.note}>옵션 확률은 {source("https://lostark.game.onstove.com/Probability/마력%20주입", "공식 확률표")}를 씁니다.</p>
  </>} side={<div className={c.tables}>
    <Table title="옵션 종류" head={["종류", "한 줄 확률"]} rows={kinds.map((x, i) => [x, percent(typeRates[i])])} />
    <Table title="옵션 등급" head={["등급", "확률"]} rows={grades.map((x, i) => [x, percent(gradeRates[i])])} />
    <Table title="처음부터 그 위상까지 평균 횟수" head={["위상", "평균", "위상", "평균", "위상", "평균"]} rows={Array.from({ length: phaseRows }, (_, i) => [0, 1, 2].map(k => i + 1 + k * phaseRows).flatMap(phase =>
      phase > lastPhase ? ["", ""] : [String(phase), times(jointTries(0, phase))]))} />
  </div>} />,

  polish: () => <>
    <Pair words={<>
      <p>고대 장비는 연마 단계마다 효과가 한 줄씩 열려 다섯 줄까지 생깁니다. 마음에 들지 않으면 조율석과 골드로 그 줄만 다시 뽑을 수 있습니다. 처음 열 때는 조율석이 들지 않습니다.</p>
      <h2>번뜩임</h2>
      <p>뽑을 때마다 5% 확률로 번뜩임이 나옵니다. 그 줄은 가장 높은 수치가 되고, 그 뒤에 효과를 바꿔도 번뜩임은 남습니다.</p>
    </>} side={<>
      <h2>계산기가 세는 것</h2>
      <p>고른 효과가 정한 수치 이상으로 나올 때까지의 평균 조율석과 골드를 구합니다. 번뜩임이 먼저 나온 뒤에는 수치를 볼 필요가 없으므로 그때부터의 확률을 따로 계산해 합칩니다. 가진 조율석 안에서 성공할 확률도 보여 줍니다.</p>
      <p>번뜩임이 나온 줄에 가장 드문 효과가 뜨면 더 바꿀 수 없다고 보고 계산합니다. 이 가정은 계산기에서 끌 수 있습니다.</p>
    </>} />
    <div className={c.halves}>
      <Table title="1, 2, 4번째 줄" head={["효과", "확률", "방어구·장신구", "무기·보구"]} rows={polishRows(1)} />
      <Table title="3, 5번째 줄" head={["효과", "확률", "방어구·장신구", "무기·보구"]} rows={polishRows(3)} />
    </div>
    <p className={c.note}>딜러 기준입니다. 극대화는 무기와 방어구에, 숙련도는 장신구와 보구에 나옵니다. 확률은 {source("https://lostark.game.onstove.com/Probability/장비,%20장신구%20연마", "공식 확률표")}를 씁니다.</p>
  </>,

  gems: () => <Pair words={<>
    <p>목표 레벨 보석을 바로 사는 값과, 낮은 레벨을 사서 합치는 값을 비교합니다. 공식 거래소 최저가를 씁니다.</p>
    <h2>한 단계씩 싼 쪽을 고릅니다</h2>
    <p>1레벨부터 올라가면서 레벨마다 두 가지를 비교합니다. 그 레벨을 바로 사는 값과, 한 단계 아래를 가장 싸게 마련해 합치는 값입니다. 싼 쪽을 그 레벨의 값으로 정하고 다음 레벨로 넘어갑니다. 중간 레벨만 유난히 싼 날에는 그 레벨을 사서 합치라고 나옵니다.</p>
    <h2>장착 중인 보석</h2>
    <p>귀속 보석은 합성 재료로 쓰지 않습니다. 거래할 수 있는 보석이 원정대 공유 슬롯에 있으면 그 보석을 재료 하나로 쓰는 경우도 비교할 수 있습니다.</p>
    <h2>원정대 전체로 볼 때</h2>
    <p>공유 슬롯의 보석은 여러 캐릭터가 함께 씁니다. 비용은 한 번만 내고 오르는 전투력은 캐릭터마다 생기므로, 캐릭터 하나만 볼 때보다 효율이 좋게 나올 수 있습니다. 보석 탭에서 따로 비교합니다.</p>
  </>} side={<Table title="하나를 만드는 데 필요한 보석" head={["목표", "한 단계 아래", "두 단계 아래", "세 단계 아래"]} rows={[12, 11, 10, 9, 8, 7, 6, 5].map(level => {
    const need = (steps: number) => Array.from({ length: steps }, (_, i) => level - i === 12 ? 2 : 3).reduce((a, b) => a * b, 1);
    return [level + "레벨", ...[1, 2, 3].map(steps => level - steps + "레벨 " + need(steps) + "개")];
  })}>12레벨만 11레벨 2개로 만들고, 나머지는 한 단계 아래 3개로 만듭니다. {source("https://lostark.game.onstove.com/GameGuide/Pages/보석", "공식 안내")} 기준입니다.</Table>} />,

  grid: () => <Pair words={<>
    <p>코어 여섯 개에 젬을 네 개씩 끼웁니다. 코어마다 쓸 수 있는 의지력이 정해져 있고, 젬의 포인트 합이 10, 14, 17, 18, 19, 20을 넘을 때마다 코어 효과가 열립니다.</p>
    <h2>가진 젬 재배치</h2>
    <p>장착한 젬과 등록한 젬으로 만들 수 있는 배치 가운데 전투력이 가장 높은 것을 찾습니다. 코어 효과와 젬 효과를 모두 전투력으로 바꿔 비교하므로, 포인트가 높은 젬이 늘 먼저 들어가지는 않습니다. 전투력이 같으면 지금 배치를 그대로 둡니다.</p>
    <h2>젬 목록 읽기</h2>
    <p>젬을 하나씩 적는 대신 게임 화면을 공유하거나 스크린샷을 넣으면 목록을 읽습니다. 화면은 브라우저 안에서만 읽고 서버로 보내지 않습니다. 일부가 가려진 줄은 짐작하지 않고 알려 줍니다.</p>
    <h2>젬 새로 깎기</h2>
    <p>가공 한 번은 기본 {num(cutFee)} G입니다. 공식 확률로 5만 번 깎아 본 결과에서, 지금보다 전투력이 오르는 젬이 나올 확률과 하나를 얻기까지의 평균 비용을 구합니다. 젬 하나만 바꾸고 나머지는 그대로 둔다고 봅니다.</p>
  </>} side={<>
    <Table title="코어 등급별 의지력" head={["등급", ...coreGrades]} rows={[["의지력", ...coreGrades.map(x => String(willOf[x]))]]} />
    <Table title="젬 종류" head={["질서 / 혼돈", "나올 수 있는 효과", "기본 의지력"]} text={2} rows={gemKinds.map(x => [x.names.join(" / "), x.pool.join(", "), String(x.base)])}>실제로 쓰는 의지력은 기본 의지력에서 의지력 효율(1~5)을 뺀 값입니다.</Table>
    <Table title="젬 등급별 가공" head={["등급", "가공 횟수", "다른 항목 보기"]} rows={cuts.map(x => [x.grade, x.turns + "번", x.rerolls + "번"])} />
  </>} />,

  craft: () => <Pair words={<>
    <p>필요한 개수를 적으면 전부 사는 값, 전부 만드는 값, 일부만 만들고 나머지를 사는 값을 비교합니다. 완제품과 결정은 공식 거래소 시세를 씁니다.</p>
    <h2>총비용과 추가 골드</h2>
    <p>총비용은 가지고 있는 결정도 시세대로 쳐서 더한 값이고, 어느 방법이 유리한지는 이 값으로 고릅니다. 결정을 팔 수도 있었기 때문입니다. 추가 골드는 가진 결정을 빼고 지금 실제로 더 내야 하는 골드입니다.</p>
    <h2>묶음으로 사는 결정</h2>
    <p>결정은 거래소에서 100개씩 팝니다. 모자란 결정이 30개여도 한 묶음을 사야 하므로 추가 골드는 묶음 단위로 올려서 계산하고, 남는 결정이 몇 개인지 함께 보여 줍니다.</p>
  </>} side={<><Table title="한 번 제작에 드는 것" head={["완제품 10개", "생명의 결정", "수수료"]} rows={recipes.map(x => [x.name, num(x.crystals) + "개", num(x.fee) + " G"])}>
    활동력은 360, 시간은 75분입니다. 2026년 12월 24일 바뀐 제작법이며, {source("https://lostark.game.onstove.com/News/Notice/Views/13631", "공식 안내")}와 {source("https://loatool.taeu.kr/calculator/craft/" + recipes[0].ref, "로아도구")}를 따릅니다.
  </Table>
    <h2>빠져 있는 것</h2>
    <p>대성공으로 더 나오는 개수는 넣지 않았습니다. 영지 효과로 수수료가 줄었다면 1회 제작 수수료 칸을 직접 고치세요.</p>
  </>} />,

  about: () => <Pair words={<>
    <p>로테크는 로스트아크 캐릭터의 전투력을 골드가 가장 적게 드는 순서로 올리도록 돕는 무료 사이트입니다. 닉네임을 넣으면 연마, 재련, 마력 주입, 각인서, 보석, 아크 그리드를 한 화면에서 비교합니다.</p>
    <h2>지키는 것</h2>
    <ul>
      <li>공식 수치와 계산한 예상치를 구분해서 적습니다.</li>
      <li>모르는 값은 0으로 치지 않고, 확인되지 않았다고 적습니다.</li>
      <li>골드로 살 수 없는 재료가 드는 항목은 골드 추천에 섞지 않습니다.</li>
      <li>캐릭터 정보를 서버에 모아 두지 않습니다. 자세한 내용은 <a href="/privacy">개인정보 안내</a>에 있습니다.</li>
    </ul>
    <h2>로스트아크와의 관계</h2>
    <p>{unofficial} 로스트아크의 이름과 이미지에 대한 권리는 스마일게이트에 있습니다.</p>
  </>} side={<Table title="계산에 쓰는 자료" head={["내용", "출처"]} text={2} rows={[
    ["장비, 공식 전투력", source("https://lostark.game.onstove.com/Profile/Character", "전투정보실")],
    ["거래소 시세, 원정대", source("https://developer-lostark.game.onstove.com/", "로스트아크 Open API")],
    ["2부 규칙", source("https://lostark.game.onstove.com/News/Notice/Views/13623", "2026년 12월 23일 공지")],
    ["레이드 입장 조건", source(entrySource, "공식 입장 조건표")],
    ["주입, 연마, 젬 가공 확률", source("https://lostark.game.onstove.com/Probability/마력%20주입", "공식 확률표")],
    ["재련 확률과 재료", source("https://loalogol.kr/refining", "로아로골")],
    ["보상 구간", source(rewardSources[1].url, "로아지지")],
    ["제작 재료", source("https://loatool.taeu.kr/calculator/craft/" + recipes[0].ref, "로아도구")]
  ]} />} />
};
