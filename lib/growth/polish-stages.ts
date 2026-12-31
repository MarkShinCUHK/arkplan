import { statsByItem } from "../score/gear";
import { slots, type Equipment } from "./types";

const order = ["고급", "희귀", "영웅", "전설", "유물", "고대"];
/** The last stage of a grade. The next grade starts over at 0, with the same item level. */
export const lastPolish = 5;
type Polished = Pick<Equipment, "id" | "grade" | "level" | "polish">;
const statsOf = (id: number, grade: string, level: number) => statsByItem[[slots[id].replace(/ [12]$/, ""), grade, level].join(":")];

/** The grade above, when its item takes over right where this one ends. */
function gradeAbove(g: Polished) {
  const next = order[order.indexOf(g.grade) + 1];
  return order.includes(g.grade) && next && statsOf(g.id, next, g.level + 5 * (lastPolish - g.polish)) ? next : undefined;
}

/** How far 연마 goes: the last stage of this grade, or of the grade above. */
export const polishEnd = (g: Polished) => gradeAbove(g) ? 2 * lastPolish + 1 : lastPolish;

/** The item at a stage. Stages past the last one belong to the grade above: 6 is its stage 0. */
export function polishAt(g: Polished, to: number) {
  const above = to > lastPolish, grade = above ? gradeAbove(g) ?? g.grade : g.grade;
  const level = g.level + 5 * ((above ? to - 1 : to) - g.polish);
  return { above, grade, polish: above ? to - lastPolish - 1 : to, level, stats: statsOf(g.id, grade, level) };
}

/** Items used up on the way: those fed to this one, those fed to the one above, and that one itself. */
export function polishItems(g: Polished, to: number) {
  const { above, grade, polish } = polishAt(g, to), here = (above ? lastPolish : to) - g.polish;
  return [...here ? [{ grade: g.grade, fed: here, worn: 0 }] : [], ...above ? [{ grade, fed: polish, worn: 1 }] : []];
}
