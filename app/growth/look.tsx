import { Eye } from "lucide-react";
import s from "./look.module.css";

/** Design versions under review. The address picks one with ?look=, and without it the site stays as it is. */
export const looks = [
  { id: "now", name: "지금 화면" },
  { id: "a", name: "A 스카우터" },
  { id: "b", name: "B 길잡이" },
  { id: "c", name: "C 성장판" },
  { id: "d", name: "D 모아보기" },
  { id: "e", name: "E 공략판" }
] as const;
export type Look = (typeof looks)[number]["id"];

export function readLook(value: string | null | undefined): Look | undefined {
  return looks.find(l => l.id === value)?.id;
}

/** Switches the design in place, so one character can be compared across versions without a new lookup. */
export function LookBar({ look, change }: { look: Look; change: (next: Look) => void }) {
  return <div className={s.bar} role="group" aria-label="디자인 버전 비교">
    <span><Eye size={15} aria-hidden="true" />시안 비교</span>
    {looks.map(l => <button key={l.id} type="button" aria-pressed={look === l.id} onClick={() => change(l.id)}>{l.name}</button>)}
  </div>;
}
