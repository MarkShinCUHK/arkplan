import { useMemo, useState } from "react";
import { groupGems, type Line } from "@/lib/growth/gem-groups";
import { total } from "@/lib/growth/plan";
import { atOnce } from "@/lib/growth/stages";
import type { Kind } from "@/lib/growth/types";
import type { DashboardView } from "./use-dashboard";
import { kindOrder } from "./words";

/** The same two columns as the equipment window in the game, with the character between them. */
export const leftSlots = [0, 34, 1, 5, 2, 3, 4, 36], rightSlots = [6, 7, 8, 9, 10, 26, 35, 37];

/** What one popup shows together. */
export const partner: Partial<Record<Kind, Kind>> = { polish: "tune", tune: "polish" };

/** The next stage of every upgrade, by where it sits on the character, with what each category adds up to. */
export function useBoard(d: DashboardView) {
  const { p, groups, selected, chosen } = d;
  const [mark, setMark] = useState<Kind | "">("");
  const [table, setTable] = useState(false);
  // An avatar is bought at once at the grade the plan wants, and an infusion starts with the lines it wants.
  const all = useMemo(() => groupGems(p, groups.map(g => {
    const planned = chosen.find(r => r.id === g[0].id);
    return planned && (atOnce(planned.kind) ? planned : planned.kind === "phase" && d.wayTo(planned)[0]) || g[0];
  // eslint-disable-next-line react-hooks/exhaustive-deps -- wayTo reads only the groups, the prices behind them and the plan
  })), [p, groups, chosen]);
  // Partners share one row of their item: the planned one, otherwise the one that gives more for its gold.
  const shown = useMemo(() => {
    const before = ({ row: a }: Line, { row: b }: Line) => Number(selected.has(b.id)) - Number(selected.has(a.id))
      || (a.efficiency ?? Infinity) - (b.efficiency ?? Infinity) || kindOrder.indexOf(a.kind) - kindOrder.indexOf(b.kind);
    return all.filter(l => {
      const other = all.find(x => x.row.kind === partner[l.row.kind] && x.row.index === l.row.index);
      return !other || !(before(l, other) > 0);
    });
  }, [all, selected]);
  const sums = useMemo(() => kindOrder.flatMap(kind => {
    const items = all.filter(l => l.row.kind === kind && !(kind === "core" && p.grid?.cores.length)).flatMap(l => l.members);
    return items.length ? [{ kind, count: items.length, gain: total(p, items).gain }] : [];
  }), [p, all]);
  return { all, shown, sums, mark, setMark, table, setTable };
}
export type Board = ReturnType<typeof useBoard>;
