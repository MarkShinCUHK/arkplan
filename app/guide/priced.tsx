import { getCraftMarket, getMarket } from "../api/growth/market-reader";
import { craftOptions, recipes } from "@/lib/growth/craft";
import { solveGems } from "@/lib/growth/gem-prices";
import { coresPerTry, grades, jointTries, kinds, optionChance, pressFee } from "@/lib/growth/infusion";
import { gemName } from "@/lib/growth/market";
import { lastPhase, valued } from "@/lib/growth/options";
import { cores, refineCosts } from "@/lib/growth/refine";
import { num, Pair, Table, times } from "./parts";
import c from "./guide.module.css";

/* The tables that follow the market. They are worked out with the code of the calculators whenever a page is opened. */

const gold = (n: number | null | undefined) => n && Number.isFinite(n) ? num(Math.round(n)) + " G" : "시세 없음";
/** When the prices were read, written out so that a number quoted elsewhere keeps its date. */
const when = (time: string | null | undefined) => time ? new Date(time).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) : undefined;
const priced = (time: string | null | undefined) => time ? when(time) + " 공식 거래소 최저가로 계산했습니다." : "지금은 거래소 시세를 받지 못했습니다. 잠시 뒤에 다시 열어 주세요.";

const parts = [{ id: 0, name: "무기" }, { id: 34, name: "완갑" }, { id: 36, name: "방어구" }];
const spans = [5, 10, 15, 20, 25];

export async function RefineCost() {
  const market = await getMarket(false);
  const costs = parts.map(x => refineCosts({ index: x.id, from: 0, to: spans.at(-1)! }, market, false));
  const sum = (part: number, to: number) => costs[part][to - 1].gold;
  const bare = (n: number | null | undefined) => gold(n).replace(" G", "");
  return <>
    {sum(0, 15) && <p className={c.answer}>무기를 0강에서 10강까지 올리는 데 평균 {gold(sum(0, 10))}, 15강까지는 {gold(sum(0, 15))}가 듭니다. 방어구 한 부위는 10강까지 {gold(sum(2, 10))}, 15강까지 {gold(sum(2, 15))}입니다.</p>}
    <p>{priced(market.updated)} 표의 값은 모두 골드이고 방어구는 한 부위 기준입니다. 재료를 전부 사고, 장인의 기운 0%에서 시작하고, 불씨와 바늘은 비용이 줄 때만 넣는다고 봅니다. 평균값이라 운에 따라 실제로 드는 골드는 크게 달라집니다.</p>
    <div className={c.thirds}>
      <Table title="0강부터 모두 더한 비용" head={["목표", ...parts.map(x => x.name)]} rows={spans.map(to => [to + "강", ...parts.map((_, i) => bare(sum(i, to)))])} />
      {spans.map(to => <Table key={to} title={to - 4 + "~" + to + "강 한 단계씩"} head={["단계", ...parts.map(x => x.name)]}
        rows={Array.from({ length: 5 }, (_, i) => to - 5 + i).map(from => [from + " → " + (from + 1), ...costs.map(x => bare(x[from].steps[from].gold))])} />)}
    </div>
  </>;
}

const wantedKinds = valued.map(kind => ({ kind, name: kinds[kind] }));
const triesFor = (kind: number, grade: number, lines = 1) => 1 / optionChance(Array.from({ length: lines }, () => ({ kind, grade })));

export async function InfuseCost() {
  const market = await getMarket(false);
  const press = cores.map((name, i) => pressFee(!!i) + coresPerTry * market.prices[name]);
  const ahead = (phase: number) => jointTries(0, phase);
  const options = (title: string, lines: number) => <Table title={title} head={["옵션", ...grades]}
    rows={wantedKinds.map(({ kind, name }) => [name, ...grades.map((_, grade) => num(Math.round(triesFor(kind, grade, lines) * (lines > 1 ? 1 : 10)) / (lines > 1 ? 1 : 10)))])} />;
  return <Pair words={<>
    <p className={c.answer}>스킬 피해가 하급 이상으로 한 줄 나오려면 평균 {times(triesFor(1, 1))}, 중급 이상이면 {times(triesFor(1, 2))} 주입해야 합니다. 위상을 {lastPhase}까지 올리는 데는 평균 {times(ahead(lastPhase))}이 듭니다.</p>
    <p>한 번 누를 때 장신구와 팔찌는 {num(pressFee(false))} G, 보구는 {num(pressFee(true))} G가 들고 마력핵을 {coresPerTry}개씩 씁니다.{press.every(x => x > 0) && ` 마력핵까지 사서 쓰면 한 번에 장신구 ${gold(press[0])}, 보구 ${gold(press[1])}입니다.`}</p>
    {options("그 등급 이상이 한 줄 나올 때까지 평균 횟수", 1)}
    {options("그 등급 이상이 두 줄 나올 때까지 평균 횟수", 2)}
    <p className={c.note}>평균만큼 눌렀을 때 이미 나왔을 확률은 셋 중 둘쯤이라 두세 배가 걸리는 일도 드물지 않습니다.</p>
  </>} side={<Table title="처음부터 그 위상까지" head={["위상", "평균 횟수", "장신구·팔찌", "보구"]}
    rows={Array.from({ length: lastPhase }, (_, i) => [String(i + 1), times(ahead(i + 1)), ...press.map(x => gold(x * ahead(i + 1)))])}>
    주입할 때 내는 골드에 마력핵 값을 더했습니다. {priced(market.updated)} 경험치 0에서 시작하고 옵션은 보지 않을 때입니다.
  </Table>} />;
}

const gemLevels = [12, 11, 10, 9, 8, 7];

export async function GemPrices() {
  const market = await getMarket();
  const prices = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, market.prices[gemName(i + 1)] ?? 0]));
  const solved = solveGems(prices, false);
  return <Table title="지금 시세로 본 보석" head={["레벨", "바로 사기", "합쳐서 만들기", "싼 쪽"]} rows={gemLevels.map(level => {
    const { best, craftOnly } = solved[level], known = Number.isFinite(best.direct) && craftOnly !== null;
    return [level + "레벨", gold(best.direct), gold(craftOnly), known ? best.method === "buy" ? "사기" : "합치기" : "-"];
  })}>{priced(market.gemsUpdated)} 합치는 값은 두 단계 아래까지 사서 만들 때입니다.</Table>;
}

const bundle = 10;

export async function CraftPrices() {
  const market = await getCraftMarket(), crystal = Math.round((market.prices["생명의 결정"] ?? 0) * 100);
  return <Table title={"지금 시세로 본 " + bundle + "개 값"} head={["완제품", "사기", "만들기", "싼 쪽"]} rows={recipes.map(item => {
    const { purchase, craft } = craftOptions({ item, wanted: bundle, stock: 0, bundle: crystal, price: market.prices[item.name] ?? 0, fee: item.fee });
    const known = Number.isFinite(purchase.value) && Number.isFinite(craft.value);
    return [item.name, gold(purchase.value), gold(craft.value), known ? purchase.value <= craft.value ? "사기" : "만들기" : "-"];
  })}>{priced(market.crystalTime && market.updated)}</Table>;
}
