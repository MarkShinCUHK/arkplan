import { effectName, gradeRates, grades, typeRates, type Effect } from "@/lib/growth/infusion";
import { valued } from "@/lib/growth/options";
import type { Advice, Cell, Worth } from "@/lib/growth/transmute-advice";

export type Say = { amount: (n: number) => string; support: boolean };
export const odds = (n: number) => (100 * n).toLocaleString("ko-KR", { maximumFractionDigits: 1 }) + "%";
/** The particle depends on whether the last letter ends in a consonant. */
const ends = (word: string) => (word.charCodeAt(word.length - 1) - 0xac00) % 28 > 0;
const topic = (word: string) => word + (ends(word) ? "은" : "는");
export const object = (word: string) => word + (ends(word) ? "을" : "를");
const is = (word: string) => word + (ends(word) ? "이에요" : "예요");

export const lineText = (line: number) => ["첫", "두", "세"][line] + " 번째 줄";
export const cellText = ({ line, field }: Cell) => lineText(line) + " " + (field === "kind" ? "종류" : "등급");

/** What to do, as one order. */
export function orderText({ best, spare, save }: Advice) {
  if (typeof best === "string") return best === "save" ? "그만하고 저장하세요" : "저장하지 말고 다시 주입하세요";
  if (spare) return save > 0 ? "제어기는 아끼고 저장하세요" : "제어기는 아끼고 다시 주입하세요";
  return object(cellText(best)) + " 변성하세요";
}

/** Why this cell and not another, in two or three sentences. */
export function reasonsFor(advice: Advice, lines: Effect[], worth: Worth, left: number, { amount, support }: Say): string[] {
  const { best, second, cells, save, spare, used, fresh } = advice, all: string[] = [];
  const name = (x: Effect) => effectName(x.kind, support), worthOf = (x: Effect) => worth[x.kind]?.[x.grade] ?? 0;
  if (typeof best === "string") {
    if (cells.length) all.push("어느 칸을 바꿔도 평균은 지금보다 낮아져요. 가장 나은 " + cellText(second!) + "도 평균 " + amount(second!.mean) + "이에요.");
    else all.push("남은 변성이나 쓸 제어기가 없어요.");
    all.push(best === "save" ? "새 옵션이 저장된 옵션보다 " + amount(save) + " 좋아요." : "새 옵션이 저장된 옵션보다 좋지 않아요. 저장하지 않으면 지금 옵션이 그대로 남아요.");
    return all;
  }

  const line = lines[best.line], now = worthOf(line), has = valued.includes(line.kind) && worth[line.kind].some(n => n > 0);
  if (best.field === "grade") {
    const up = gradeRates.slice(line.grade + 1).reduce((a, b) => a + b, 0);
    all.push(has ? topic(name(line)) + " 지금 " + grades[line.grade] + "이라 " + amount(now) + "인데, 최상급이면 " + amount(worth[line.kind][4]) + "이에요. 지금보다 높은 등급이 나올 확률은 " + odds(up) + "예요."
      : topic(name(line)) + " 전투력이 없는 옵션이라 잃을 게 없어요. 등급을 올려 두면 다음에 종류만 바꿔도 좋은 옵션이 돼요.");
  } else {
    const up = valued.filter(k => worth[k][line.grade] > now + 1e-6);
    const chance = odds(up.reduce((sum, k) => sum + typeRates[k], 0));
    all.push((has ? topic(name(line)) + " 전투력이 낮은 종류예요. " : topic(name(line)) + " 전투력이 없는 옵션이라 잃을 게 없어요. ")
      + "더 좋은 종류가 나올 확률은 " + chance + "이고, 등급은 " + grades[line.grade] + " 그대로예요.");
  }
  // The best of the other lines is what a reader wonders about first.
  const good = lines.map((x, i) => ({ x, i, n: worthOf(x) })).filter(o => o.i !== best.line && o.n > 0 && o.x.grade > 2).sort((a, b) => b.n - a.n)[0];
  if (good) all.push(lineText(good.i) + " " + topic(name(good.x)) + " 이미 " + grades[good.x.grade] + "이라 두는 게 좋아요. 등급을 다시 뽑으면 " + odds(gradeRates.slice(0, good.x.grade).reduce((a, b) => a + b, 0)) + " 확률로 낮아져요.");
  if (second) {
    const gap = best.mean - second.mean;
    all.push("그다음으로 좋은 칸은 " + is(cellText(second)) + ". " + (gap < .03 * Math.max(best.mean, 1e-9) ? "평균이 거의 같아서 어느 쪽이든 괜찮아요." : "평균이 " + amount(gap).replace("+", "") + " 낮아요."));
  }
  const each = (best.mean - Math.max(0, save)) / used, usual = (fresh.rerolled - fresh.save) / fresh.used;
  if (spare) all.unshift("지금 변성하면 제어기 1개에 평균 " + amount(each) + "밖에 안 올라요. 새로 주입한 뒤에 쓰면 평균 " + amount(usual) + "이에요. 그래도 쓴다면 " + is(cellText(best)) + ".");
  else if (left > 0) all.push("제어기 1개에 평균 " + amount(each) + "이에요. 새로 주입한 뒤에 쓰는 평균은 " + amount(usual) + "이라 지금 쓸 만해요.");
  return all;
}
