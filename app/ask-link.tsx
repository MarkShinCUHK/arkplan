import { ExternalLink, MessageCircle } from "lucide-react";
import { ask } from "./site";
import s from "./growth/planner.module.css";

/** In the header of every page, because a wrong number is noticed on the result. */
export function AskLink() {
  return <a href={ask} target="_blank" rel="noreferrer" aria-label="문의 (카카오톡 오픈채팅)" title="문의 (카카오톡 오픈채팅)">
    <MessageCircle size={18} /><span className={s.popTitle}>문의<ExternalLink size={11} className={s.popIcon} aria-hidden="true" /></span>
  </a>;
}
