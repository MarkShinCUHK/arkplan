import { getMarket } from "./market-reader";
import { fetchProfile, ProfileError } from "@/lib/growth/profile";

export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.trim() ?? "";
  try {
    const profile = await fetchProfile(name);
    if (new URL(request.url).searchParams.get("profileOnly")==="1") {
      return Response.json({ profile }, { headers: { "Cache-Control": "no-store" } });
    }
    const market = await getMarket();
    return Response.json({ profile, market }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ProfileError) return Response.json({ error: error.message }, { status: 422 });
    return Response.json({ error: "전투정보실에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: 502 });
  }
}
