import { useMemo, useState } from "react";
import { groupGems } from "@/lib/growth/gem-groups";
import { total } from "@/lib/growth/plan";
import { materialReach } from "@/lib/growth/route";
import type { Kind } from "@/lib/growth/types";
import type { DashboardView } from "./use-dashboard";
import { kindOrder } from "./words";

/** The same two columns as the equipment window in the game, with the character between them. */
export const leftSlots = [0, 34, 1, 5, 2, 3, 4, 36], rightSlots = [6, 7, 8, 9, 10, 26, 35, 37];

/** Every upgrade by where it sits on the character, with what each category adds up to. */
export function useBoard(d: DashboardView) {
  const { p, groups, rows, preview } = d;
  const [mark, setMark] = useState<Kind | "">("");
  const [table, setTable] = useState(false);
  const all = useMemo(() => groupGems(p, rows.map(r => preview.find(x => x.id === r.id) ?? r)), [p, rows, preview]);
  const reach = useMemo(() => materialReach(p, groups), [p, groups]);
  const sums = useMemo(() => kindOrder.flatMap(kind => {
    const items = all.filter(l => l.row.kind === kind && !(kind === "core" && p.grid?.cores.length)).flatMap(l => l.members);
    return items.length ? [{ kind, count: items.length, gain: total(p, items).gain }] : [];
  }), [p, all]);
  return { all, reach, sums, mark, setMark, table, setTable, dim: (k: Kind) => !!mark && mark !== k };
}
export type Board = ReturnType<typeof useBoard>;
