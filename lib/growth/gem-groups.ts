import type { Comparison } from "./cost";
import type { Profile } from "./types";

/** Upgrades that read as one line: a single row, or every gem that takes the same step at the same price. */
export type Line = { row: Comparison; members: Comparison[] };

export function gemPlan(line: Line, selected: ReadonlyMap<string, number>) {
  const levels = new Map<number, number>();
  for (const member of line.members) {
    const level = selected.get(member.id);
    if (level !== undefined) levels.set(level, (levels.get(level) ?? 0) + 1);
  }
  return {
    addTo: levels.size === 1 ? [...levels.keys()][0] : line.row.to,
    summary: [...levels].sort(([a], [b]) => a - b).map(([level, count]) => level + "레벨 " + count + "개").join(" · ")
  };
}

export const isBound = (p: Profile, row: Comparison) => p.gems.find(g => g.id === row.index)?.source === "character";

/** Combat power counts a gem by its level alone, so which skill holds it does not matter. */
export function groupGems(p: Profile, rows: Comparison[]): Line[] {
  const lines = new Map<string, Line>();
  for (const row of rows) {
    const key = row.kind === "gem" ? ["gem", isBound(p, row), row.from, row.to, row.gold].join(":") : row.id;
    const line = lines.get(key);
    if (line) line.members.push(row);
    else lines.set(key, { row, members: [row] });
  }
  return [...lines.values()];
}

/** Gems a typed price holds for: the same level and source, whatever target each one shows. */
export function sameGems(p: Profile, row: Comparison, rows: Comparison[]) {
  if (row.kind !== "gem") return [row];
  return rows.filter(r => r.kind === "gem" && r.from === row.from && isBound(p, r) === isBound(p, row));
}
