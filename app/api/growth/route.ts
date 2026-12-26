import { getAvatarMarket, getMarket } from "./market-reader";
import { fetchProfile, ProfileError } from "@/lib/growth/profile";
import type { AvatarSlot } from "@/lib/growth/types";

export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.trim() ?? "";
  try {
    const profile = await fetchProfile(name);
    if (new URL(request.url).searchParams.get("profileOnly")==="1") {
      return Response.json({ profile }, { headers: { "Cache-Control": "no-store" } });
    }
    const avatarNeeds: { slot: AvatarSlot; grade: "영웅" | "전설" }[] = [];
    if (profile.role === "dealer" && profile.job) {
      for (const a of profile.avatarSlots ?? []) {
        if (a.pct < 1) avatarNeeds.push({ slot: a.slot, grade: "영웅" });
        if (a.pct < 2) avatarNeeds.push({ slot: a.slot, grade: "전설" });
      }
    }
    const [baseMarket, avatars] = await Promise.all([
      getMarket(),
      avatarNeeds.length ? getAvatarMarket(profile.job, avatarNeeds) : Promise.resolve(undefined)
    ]);
    const market = avatars && Object.keys(avatars).length ? { ...baseMarket, avatars } : baseMarket;
    return Response.json({ profile, market }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ProfileError) return Response.json({ error: error.message }, { status: 422 });
    return Response.json({ error: "전투정보실에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: 502 });
  }
}
