/** Calculators that open without a character, in words a newcomer knows. Each has the address "/" + id.
 *  `title` and `text` are for search results: a title says "로아" once, as players type it, and no word twice. */
export const toolList = [
  { id: "refine", label: "슬롯 재련", desc: "장비 단계를 올리는 데 평균 얼마가 드는지", kind: "refine", name: "로아 재련 계산기", about: "단계별 비용과 장인의 기운",
    text: "로스트아크 슬롯 재련에 드는 평균 골드와 재료를 거래소 시세로 계산하고, 불씨와 바늘을 언제 넣는 게 싼지 비교합니다." },
  { id: "gems", label: "보석 합성", desc: "보석을 사는 게 싼지, 합치는 게 싼지", kind: "gem", name: "로아 보석 합성 계산기", about: "사는 값과 시세 비교",
    text: "목표 레벨 보석을 바로 사는 값과 낮은 레벨을 모아 합치는 값을 로스트아크 거래소 시세로 비교합니다." },
  { id: "grid", label: "아크 그리드", desc: "가진 젬을 어디에 끼우면 좋은지", kind: "core", name: "로아 아크그리드 젬 최적화", about: "배치와 골드 효율",
    text: "가진 젬으로 로스트아크 전투력이 가장 높아지는 아크 그리드 배치를 찾고, 가공과 코어 활성화 비용을 비교합니다." },
  { id: "infuse", label: "마력 주입", desc: "원하는 옵션이 나올 확률과 비용", kind: "phase", name: "로아 마력 주입 계산기", about: "옵션 확률과 기댓값",
    text: "로스트아크 마력 주입에서 원하는 위상과 옵션이 나올 때까지 드는 평균 횟수, 골드, 마력핵을 계산합니다." },
  { id: "polish", label: "고대 연마", desc: "원하는 연마 효과가 나올 확률과 비용", kind: "polish", name: "로아 고대 연마 계산기", about: "효과 확률과 기댓값",
    text: "로스트아크 고대 장비에서 원하는 연마 효과가 나올 확률과 그때까지 드는 조율석, 골드를 계산합니다." },
  { id: "craft", label: "영지 제작", desc: "완제품을 사는 게 싼지, 만드는 게 싼지", kind: "avatar", name: "로아 영지 제작 계산기", about: "융화 재료와 마력핵",
    text: "로스트아크 융화 재료와 마력핵을 직접 만드는 비용과 거래소에서 사는 비용을 비교합니다." }
] as const;
export type ToolId = (typeof toolList)[number]["id"];

/** The second page of the infusion menu, with an address of its own. */
export const transmute = { id: "transmute", label: "변성 추천", name: "로아 마력 변성 추천", about: "화면 공유로 바로 확인",
  text: "로스트아크 마력 주입 화면을 공유하면 세 줄을 읽어 어느 칸을 변성할지, 저장할지를 이유와 함께 알려 드립니다." } as const;

export const toolPages = [...toolList, transmute];
export const pageOf = (id: string) => toolPages.find(x => x.id === id);
