/** The pages that tell how the numbers of this site come about. `tool` is the calculator a page is about.
 *  `search` and `desc` are for search results, `title` stands on the page. */
export const topics = [
  { id: "power", label: "전투력", title: "전투력은 이렇게 계산합니다", search: "로아 전투력 계산 방법과 정확도",
    desc: "로스트아크 공식 전투력에 장비를 바꾸기 전과 후의 차이를 더하는 방법, 실제 캐릭터와 맞춰 본 결과를 정리했습니다." },
  { id: "cuts", label: "전투력 구간", title: "전투력마다 열리는 레이드와 보상", search: "로아 전투력 컷: 레이드 입장과 보상 단계",
    desc: "로스트아크 2부 레이드 최소 입장 전투력, 모험가 의뢰와 지옥 보상이 바뀌는 구간을 표로 정리했습니다." },
  { id: "refine-cost", label: "재련 비용표", title: "재련 비용표", search: "로아 재련 비용표: 25강까지 평균 골드", tool: "refine",
    desc: "로스트아크 무기, 완갑, 방어구 슬롯 재련에 단계마다 평균 얼마가 드는지 지금 거래소 시세로 계산한 표입니다." },
  { id: "refine", label: "슬롯 재련", title: "재련 비용은 이렇게 계산합니다", search: "로아 재련 확률표: 평균 횟수와 장인의 기운", tool: "refine",
    desc: "로스트아크 슬롯 재련의 단계별 성공률과 평균 횟수, 불씨와 바늘을 넣을지 정하는 방법입니다." },
  { id: "infuse", label: "마력 주입", title: "마력 주입 확률과 평균 횟수", search: "로아 마력 주입 확률표: 옵션과 위상", tool: "infuse",
    desc: "로스트아크 마력 주입의 옵션 종류와 등급별 확률, 위상을 올리는 데 드는 평균 횟수와 비용입니다." },
  { id: "infuse-cost", label: "주입 기댓값", title: "마력 주입 기댓값", search: "로아 마력 주입 기댓값: 옵션별 횟수와 골드", tool: "infuse",
    desc: "로스트아크 장신구와 보구에서 원하는 옵션과 위상이 나올 때까지 평균 몇 번, 몇 골드가 드는지 정리한 표입니다." },
  { id: "polish", label: "고대 연마", title: "고대 연마 효과와 확률", search: "로아 고대 연마 확률표: 줄별 효과와 수치", tool: "polish",
    desc: "로스트아크 고대 장비의 줄마다 나오는 연마 효과와 확률, 번뜩임을 계산에 넣는 방법입니다." },
  { id: "gems", label: "보석 합성", title: "보석은 사는 게 쌀까, 합치는 게 쌀까", search: "로아 보석 시세와 합성 효율: 살까, 합칠까", tool: "gems",
    desc: "로스트아크 보석을 목표 레벨까지 올릴 때 필요한 개수와 가장 싼 방법을 찾는 순서입니다." },
  { id: "grid", label: "아크 그리드", title: "젬을 어디에 끼울지 정하는 방법", search: "로아 아크그리드 젬 배치: 코어별 의지력", tool: "grid",
    desc: "로스트아크 아크 그리드의 코어 등급별 의지력, 젬의 기본 의지력과 효과, 배치를 고르는 기준입니다." },
  { id: "craft", label: "영지 제작", title: "영지 제작은 이렇게 비교합니다", search: "로아 융화 재료 제작 효율과 마력핵 비용", tool: "craft",
    desc: "로스트아크 융화 재료와 마력핵을 한 번 만드는 데 드는 결정과 골드, 사는 값과 비교하는 방법입니다." },
  { id: "about", label: "로테크 소개", title: "로테크는 어떤 사이트인가요", search: "로테크 소개: 하는 일과 자료 출처",
    desc: "로스트아크 스펙업 계산 사이트 로테크가 하는 일과 하지 않는 일, 계산에 쓰는 자료를 소개합니다." }
] as const;
export type Topic = (typeof topics)[number];
export type TopicId = Topic["id"];

/** The first one is what /guide opens. */
export const guidePath = ({ id }: Pick<Topic, "id">) => id === topics[0].id ? "/guide" : "/guide/" + id;
