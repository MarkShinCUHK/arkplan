/** The pages that tell how the numbers of this site come about. `tool` is the calculator a page is about. */
export const topics = [
  { id: "power", label: "전투력", title: "전투력은 이렇게 계산합니다", desc: "공식 전투력에 장비를 바꾸기 전과 후의 차이를 더하는 방법, 실제 캐릭터와 맞춰 본 결과" },
  { id: "cuts", label: "전투력 구간", title: "전투력마다 열리는 레이드와 보상", desc: "2부 레이드 최소 입장 전투력과 모험가 의뢰, 지옥 보상이 바뀌는 전투력" },
  { id: "refine", label: "슬롯 재련", title: "재련 비용은 이렇게 계산합니다", desc: "단계별 성공률과 평균 횟수, 장인의 기운, 불씨와 바늘을 넣을지 정하는 방법", tool: "refine" },
  { id: "infuse", label: "마력 주입", title: "마력 주입 확률과 평균 횟수", desc: "옵션 종류와 등급의 확률, 위상을 올리는 데 드는 평균 횟수와 비용", tool: "infuse" },
  { id: "polish", label: "고대 연마", title: "고대 연마 효과와 확률", desc: "줄마다 나오는 효과의 확률과 수치, 번뜩임을 계산에 넣는 방법", tool: "polish" },
  { id: "gems", label: "보석 합성", title: "보석은 사는 게 쌀까, 합치는 게 쌀까", desc: "목표 레벨까지 필요한 보석 개수와 가장 싼 방법을 찾는 순서", tool: "gems" },
  { id: "grid", label: "아크 그리드", title: "젬을 어디에 끼울지 정하는 방법", desc: "코어 등급별 의지력, 젬의 기본 의지력과 효과, 배치를 고르는 기준", tool: "grid" },
  { id: "craft", label: "영지 제작", title: "영지 제작은 이렇게 비교합니다", desc: "융화 재료와 마력핵 1회 제작에 드는 결정과 골드, 사는 값과 비교하는 방법", tool: "craft" },
  { id: "about", label: "로테크 소개", title: "로테크는 어떤 사이트인가요", desc: "로테크가 하는 일과 하지 않는 일, 계산에 쓰는 자료의 출처" }
] as const;
export type Topic = (typeof topics)[number];
export type TopicId = Topic["id"];

/** The first one is what /guide opens. */
export const guidePath = ({ id }: Pick<Topic, "id">) => id === topics[0].id ? "/guide" : "/guide/" + id;
