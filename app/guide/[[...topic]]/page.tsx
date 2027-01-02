import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd, trail } from "../../json-ld";
import { pageMeta } from "../../page-meta";
import { pageOf } from "../../growth/tools";
import { PlainPage } from "../../plain-page";
import { contents } from "../contents";
import { guidePath, topics } from "../topics";
import c from "../guide.module.css";

type Props = { params: Promise<{ topic?: string[] }> };

async function opened({ params }: Props) {
  const path = (await params).topic ?? [];
  return path.length ? topics.slice(1).find(x => path.length === 1 && x.id === path[0]) : topics[0];
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const topic = await opened(props);
  return topic ? pageMeta({ title: topic.search + " | 로테크", text: topic.desc, path: guidePath(topic), card: "tool" in topic ? topic.tool : "home" }) : {};
}

export default async function Guide(props: Props) {
  const topic = await opened(props);
  if (!topic) notFound();
  const Content = contents[topic.id];
  return <PlainPage title={topic.title} wide>
    <JsonLd data={[trail(["계산 방법", "/guide"], ...(topic === topics[0] ? [] : [[topic.label, guidePath(topic)] as [string, string]]))]} />
    <div className={c.guide}>
      <nav aria-label="계산 방법">{topics.map(x => <a key={x.id} href={guidePath(x)} aria-current={x.id === topic.id ? "page" : undefined}>{x.label}</a>)}</nav>
      <article>
        <Content />
        {"tool" in topic && <p className={c.open}><a href={"/" + topic.tool}>{pageOf(topic.tool)!.label} 계산기 열기</a></p>}
      </article>
    </div>
  </PlainPage>;
}
