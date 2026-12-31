import { useEffect, useRef, useState } from "react";
import type { Refining } from "@/lib/growth/refine";
import { follow, type Work } from "@/lib/growth/work";

function* nothing(): Work<void> {}
const entries = (r: Refining) => JSON.stringify([r.stock, r.energy, r.prices].map(x => Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)));

/** Holds what is typed about materials until "계산하기" is pressed. prepare: the slow part of showing it. */
export function useDraft(held: Refining, update: (next: Refining) => void, prepare?: (next: Refining) => Work<unknown>) {
  const [typed, setTyped] = useState<{ over: Refining; now: Refining }>();
  const [percent, setPercent] = useState<number>();
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  // What was typed over other numbers, such as those of the last character, no longer counts.
  const now = typed?.over === held ? typed.now : held;
  const pending = now !== held && entries(now) !== entries(held);

  async function calculate(after?: () => void) {
    if (!pending || percent !== undefined) return;
    setPercent(1);
    const done = await follow(prepare?.(now) ?? nothing(), setPercent, () => gone.current);
    if (!done) return;
    setPercent(undefined);
    update(now);
    after?.();
  }
  return { held, now, pending, percent, calculate, type: (next: Refining) => { if (percent === undefined) setTyped({ over: held, now: next }); } };
}
export type Draft = ReturnType<typeof useDraft>;
