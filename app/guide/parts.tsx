import type { ReactNode } from "react";
import c from "./guide.module.css";

export const num = (n: number) => n.toLocaleString("ko-KR");
export const percent = (share: number) => num(Math.round(share * 1000) / 10) + "%";
export const times = (n: number) => n.toFixed(1) + "번";
export const source = (url: string, name: string) => <a href={url} target="_blank" rel="noreferrer">{name}</a>;

/** `text`: how many columns on the left hold words instead of numbers. */
export function Table({ title, head, rows, text = 1, children }: { title: string; head: string[]; rows: ReactNode[][]; text?: number; children?: ReactNode }) {
  return <figure className={c.table}>
    <figcaption>{title}</figcaption>
    <div><table>
      <thead><tr>{head.map((x, i) => <th key={i} data-text={i < text || undefined}>{x}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{row.map((x, j) => j ? <td key={j} data-text={j < text || undefined}>{x}</td> : <th key={j} scope="row" data-text>{x}</th>)}</tr>)}</tbody>
    </table></div>
    {children && <p>{children}</p>}
  </figure>;
}

export const Pair = ({ words, side }: { words: ReactNode; side: ReactNode }) => <div className={c.pair}><div>{words}</div><div>{side}</div></div>;
