import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { BookOpenText, Dices, ExternalLink, Gem, Hammer, LayoutGrid, ScrollText, Shirt, Shuffle, Sparkles, WandSparkles, X } from "lucide-react";
import { categories, type Upgrade } from "@/lib/growth/types";
import s from "./planner.module.css";

export function ModelLink() {
  return <a className={s.modelLink} target="_blank" rel="noreferrer"
    href="https://loasplit.co.kr/simulator#sim-guide">
    기존 서포터 추정식 · 로아스플릿 <ExternalLink size={14} />
  </a>;
}

/** Sizes are chosen so that what is inside fits one screen without scrolling. */
export function Modal({ title, onClose, size, children }: {
  title: string; onClose: () => void; size?: "wide" | "full"; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null), leaving = useRef(0);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => {
      clearTimeout(leaving.current);
      node.close();
    };
  }, []);
  /** Fades out first. What a button inside does closes at once, because its result is what to look at. */
  function leave() {
    if (leaving.current) return;
    ref.current!.dataset.closing = "true";
    leaving.current = window.setTimeout(onClose, 150);
  }
  // Hangs on the page itself: where the button stands, its own rules would shrink the buttons in here.
  return createPortal(
    <dialog ref={ref} className={s.modal} data-size={size} aria-label={title} onCancel={e => { e.preventDefault(); leave(); }}
      onClick={e => { if (e.target === ref.current) leave(); }}>
      <div>
        <div className={s.between}>
          <h2>{title}</h2>
          <button className={s.icon} aria-label="닫기" onClick={leave}><X size={19} /></button>
        </div>
        {children}
      </div>
    </dialog>,
    document.querySelector("[data-night]") ?? document.body
  );
}

export const num = (n: number) => Math.round(n).toLocaleString("ko-KR");
export const power = (n: number) => n.toLocaleString("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const digits = (value: string) => value.replace(/[^0-9]/g, "").slice(0, 12);

export const symbols = {
  slot: ScrollText, book: BookOpenText, gem: Gem, polish: Sparkles,
  refine: Hammer, phase: WandSparkles, option: Dices, tune: Shuffle, core: LayoutGrid, avatar: Shirt
};

export function Mark({ row }: { row: Upgrade }) {
  const Icon = symbols[row.kind] ?? Sparkles;
  return (
    <span className={s.mark} data-kind={row.kind} data-grade={row.grade}>
      {row.icon ? <Image unoptimized src={row.icon} width={36} height={36} alt="" /> : <Icon size={20} />}
    </span>
  );
}

/** The name of a grade in the colours the game gives it. */
export function Grade({ name, children }: { name: string; children?: React.ReactNode }) {
  return <span className={s.grade} data-grade={name}>{children ?? name}</span>;
}

export function label(row: Upgrade) {
  return row.kind === "gem" || row.name.endsWith(categories[row.kind]) ? row.name : row.name + " " + categories[row.kind];
}
