import { LoaderCircle } from "lucide-react";
import s from "./planner.module.css";

// Shown when a shared link opens a character directly, in the shape of the result.
export function Opening({ name }: { name: string }) {
  return <section className={s.opening} aria-busy="true">
    <div className={s.openingHead} role="status">
      <LoaderCircle size={20} />
      <div><h1>{name}</h1><p>공식 전투정보실에서 장비와 시세를 불러오는 중입니다.</p></div>
    </div>
    <div className={s.layout} aria-hidden="true">
      <div className={s.openingRows}>{Array.from({ length: 8 }, (_, i) =>
        <div key={i}><i /><i /><i /><i /></div>)}</div>
      <div className={s.openingPlan}><i /><i /><i /></div>
    </div>
  </section>;
}
