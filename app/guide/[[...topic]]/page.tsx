import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
  return topic ? { title: topic.title + " | 로테크 loatech", description: "로스트아크 " + topic.desc + ".", alternates: { canonical: guidePath(topic) } } : {};
}

export default async function Guide(props: Props) {
  const topic = await opened(props);
  if (!topic) notFound();
  const Content = contents[topic.id];
  return <PlainPage title={topic.title} wide>
    <div className={c.guide}>
      <nav aria-label="계산 방법">{topics.map(x => <a key={x.id} href={guidePath(x)} aria-current={x.id === topic.id ? "page" : undefined}>{x.label}</a>)}</nav>
      <article>
        <Content />
        {"tool" in topic && <p className={c.open}><a href={"/?tool=" + topic.tool}>{topic.label} 계산기 열기</a></p>}
      </article>
    </div>
  </PlainPage>;
}
