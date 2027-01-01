import { shortGrade, type Graded as Parts } from "@/lib/growth/options";
import { Grade } from "./shared";

/** The grades of the lines have the colours of the item grades. */
const colours = ["", "고급", "희귀", "영웅", "전설"];
export const Level = ({ grade }: { grade: number }) => <Grade name={colours[grade]}>{shortGrade(grade)}</Grade>;
/** A text about lines, such as 옵션: 피해 하 × 1 급, with its grades coloured. */
export const Graded = ({ parts }: { parts: Parts }) => parts.map((x, i) => typeof x === "number" ? <Level key={i} grade={x} /> : x);
