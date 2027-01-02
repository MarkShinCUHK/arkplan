import { Gem, Layers3, Shuffle } from "lucide-react";
import { cutFee } from "@/lib/growth/grid-roll";
import { num } from "./shared";
import g from "./grid-intro.module.css";

const shown = [
  { Icon: Shuffle, title: "보유 젬 재배치", text: "가진 젬만으로 전투력이 가장 높은 자리를 찾습니다. 게임 화면을 공유하면 가방의 젬 목록도 읽습니다." },
  { Icon: Gem, title: "젬 새로 깎기", text: "한 번에 기본 " + num(cutFee) + " G인 가공으로 지금보다 좋은 젬을 얻을 확률과 평균 비용을 구합니다." },
  { Icon: Layers3, title: "코어 포인트 올리기", text: "코어 효과가 열리는 10, 14, 17, 18, 19, 20포인트까지 드는 골드와 오르는 전투력을 봅니다." }
];

/** What a lookup will show, for those who come here without having used it. */
export function GridIntro() {
  return <ul className={g.intro} aria-label="조회하면 보이는 것">{shown.map(({ Icon, title, text }) =>
    <li key={title}><h2><Icon size={17} />{title}</h2><p>{text}</p></li>)}</ul>;
}
