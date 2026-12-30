import type { Kind } from "@/lib/growth/types";

/** What each kind of upgrade is, for someone who has not met the word yet. The names stay the ones in the game. */
export const words: Record<Kind, { name: string; what: string }> = {
  refine: { name: "재련", what: "장비 단계를 올립니다. 실패할 수 있어 평균 비용으로 보여 줍니다." },
  phase: { name: "마력 주입", what: "마력핵으로 장신구·팔찌·인장·성물의 위상을 올립니다." },
  gem: { name: "보석", what: "스킬에 끼운 보석의 레벨을 올립니다. 사거나 낮은 보석을 합쳐 만듭니다." },
  book: { name: "유물 각인서", what: "각인서 5권을 읽을 때마다 1단계 오릅니다." },
  avatar: { name: "아바타", what: "부위마다 힘·민첩·지능이 영웅은 1%, 전설은 2% 오릅니다." },
  core: { name: "아크 그리드", what: "코어에 젬을 끼워 포인트를 채우면 효과가 켜집니다." },
  slot: { name: "각인 슬롯", what: "비법서와 실링으로 올립니다. 실패하지 않습니다." },
  polish: { name: "연마", what: "같은 부위·같은 등급 장비를 재료로 씁니다. 누를 때 골드가 조금 듭니다." }
};
/** Gold upgrades first, then the ones that need materials. */
export const kindOrder: Kind[] = ["refine", "phase", "gem", "book", "avatar", "core", "slot", "polish"];

/** Gold in the short form players say. */
export function shortGold(n: number) {
  if (n >= 1e8) return (n / 1e8).toFixed(1) + "억";
  if (n >= 1e4) return (n / 1e4).toLocaleString("ko-KR", { maximumFractionDigits: n < 1e6 ? 1 : 0 }) + "만";
  return Math.round(n).toLocaleString("ko-KR");
}
