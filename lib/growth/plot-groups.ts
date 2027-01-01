type Point<T> = { x: number; y: number; row: T };

/** Coordinates are fractions of the plot. Keep the first point as the anchor
 * so adding another item cannot move two previously separate targets together. */
export function plotGroups<T>(points: Point<T>[], width: number, height: number) {
  const groups: { x: number; y: number; rows: T[] }[] = [];
  const spacing = width < 500 ? 36 : 30;
  for (const { x, y, row } of points) {
    const group = groups.find(g => Math.abs(g.x - x) * width < spacing && Math.abs(g.y - y) * height < spacing);
    if (group) group.rows.push(row);
    else groups.push({ x, y, rows: [row] });
  }
  return groups;
}
