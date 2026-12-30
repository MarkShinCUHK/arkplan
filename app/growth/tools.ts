import { Factory, Gem, Hammer, Layers3, Sparkles, WandSparkles } from "lucide-react";

/** Calculators that open without a character. plain says the same in words a newcomer knows. */
export const toolList = [
  { id: "refine", label: "슬롯 재련", desc: "무기·완갑·방어구 평균 비용", plain: "장비 단계를 올리는 데 평균 얼마가 드는지", kind: "refine", Icon: Hammer },
  { id: "gems", label: "보석 합성", desc: "바로 구매와 하위 합성 비교", plain: "보석을 사는 게 싼지, 합치는 게 싼지", kind: "gem", Icon: Gem },
  { id: "grid", label: "아크 그리드", desc: "보유 젬 최적 배치·가공·코어 활성화", plain: "가진 젬을 어디에 끼우면 좋은지", kind: "core", Icon: Layers3 },
  { id: "infuse", label: "마력 주입", desc: "위상·옵션 확률과 변성 비용", plain: "원하는 옵션이 나올 확률과 비용", kind: "phase", Icon: WandSparkles },
  { id: "polish", label: "고대 연마", desc: "효과 변환 확률과 기대 비용", plain: "원하는 연마 효과가 나올 확률과 비용", kind: "polish", Icon: Sparkles },
  { id: "craft", label: "영지 제작", desc: "완제품 구매와 직접 제작 비교", plain: "완제품을 사는 게 싼지, 만드는 게 싼지", kind: "avatar", Icon: Factory }
] as const;
export type ToolId = (typeof toolList)[number]["id"];
