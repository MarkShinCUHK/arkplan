import type { ReactNode } from "react";
import { guidePath, type TopicId } from "../guide/topics";
import s from "./planner.module.css";

/** The name of a calculator with the page that explains its numbers. Without a character the calculator is the page, so its name is the first heading. */
export function ToolTitle({ topic, alone, children }: { topic: TopicId; alone: boolean; children: ReactNode }) {
  const Heading = alone ? "h1" : "h2";
  return <div className={s.toolTitle}><Heading>{children}</Heading><GuideLink topic={topic} /></div>;
}

/** Opens beside the calculator, so what was typed there stays. */
export const GuideLink = ({ topic }: { topic: TopicId }) => <a href={guidePath({ id: topic })} target="_blank">계산 방법</a>;
