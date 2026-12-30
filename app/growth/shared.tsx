import { useEffect, useRef } from "react";
import Image from "next/image";
import { BookOpenText, ExternalLink, Gem, Hammer, LayoutGrid, ScrollText, Shirt, Sparkles, WandSparkles, X } from "lucide-react";
import { categories, type Upgrade } from "@/lib/growth/types";
import s from "./planner.module.css";

export function ModelLink() {
  return <a className={s.modelLink} target="_blank" rel="noreferrer"
    href="https://loasplit.co.kr/simulator#sim-guide">
    기존 서포터 추정식 · 로아스플릿 <ExternalLink size={14} />
  </a>;
}

export function Modal({ title, onClose, children }: {
  title: string; onClose: () => void; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={ref} className={s.modal} aria-label={title} onCancel={onClose}
      onClick={e => { if (e.target === ref.current) onClose(); }}>
      <div>
        <div className={s.between}>
          <h2>{title}</h2>
          <button className={s.icon} aria-label="닫기" onClick={onClose}><X size={19} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export const num = (n: number) => Math.round(n).toLocaleString("ko-KR");
export const power = (n: number) => n.toLocaleString("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const digits = (value: string) => value.replace(/[^0-9]/g, "").slice(0, 12);

export const symbols = {
  slot: ScrollText, book: BookOpenText, gem: Gem, polish: Sparkles,
  refine: Hammer, phase: WandSparkles, core: LayoutGrid, avatar: Shirt
};

export function Mark({ row }: { row: Upgrade }) {
  const Icon = symbols[row.kind] ?? Sparkles;
  return (
    <span className={s.mark} data-kind={row.kind}>
      {row.icon ? <Image unoptimized src={row.icon} width={36} height={36} alt="" /> : <Icon size={20} />}
    </span>
  );
}

export function label(row: Upgrade) {
  return row.kind === "gem" || row.name.endsWith(categories[row.kind]) ? row.name : row.name + " " + categories[row.kind];
}
