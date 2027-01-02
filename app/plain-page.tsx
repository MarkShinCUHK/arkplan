import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { ArrowLeft } from "lucide-react";
import { AskLink } from "./ask-link";
import { Logo } from "./growth/logo";
import s from "./growth/planner.module.css";
import theme from "./growth/theme.module.css";
import c from "./plain-page.module.css";

/* Plain links: next/link throws on a click in the built site (vinext), though it works on the dev server. */
/* eslint-disable @next/next/no-html-link-for-pages */

/** A page to read, without the search of the planner. */
export async function PlainPage({ title, wide, children }: { title: string; wide?: boolean; children: ReactNode }) {
  const night = (await cookies()).get("arkplan-theme")?.value === "dark";
  return <div className={s.app + " " + theme.site + " " + c.site} data-wide={wide} data-night={night}>
    <header className={s.header}><div className={s.shell}>
      <a className={s.brand + " " + c.brand} href="/" aria-label="로테크 홈"><Logo size={22} />로테크</a>
      <nav><AskLink /></nav>
    </div></header>
    <main className={s.shell + " " + c.page}>
      <a className={c.back} href="/"><ArrowLeft size={16} />검색으로</a>
      <h1>{title}</h1>
      {children}
    </main>
  </div>;
}
