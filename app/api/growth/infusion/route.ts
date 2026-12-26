import { getMarket, fetchScrolls } from "../market-reader";
import type { InfusionMarket } from "@/lib/growth/scroll-market";

export const dynamic = "force-dynamic";

export async function GET() {
  const [materials, scrolls] = await Promise.all([getMarket(false), fetchScrolls()]);
  const age = Date.now() - Date.parse(materials.updated ?? "");
  function quote(name: string) {
    const price = materials.prices[name];
    return age >= -300_000 && age < 3600_000 && Number.isFinite(price) && price > 0 ? price : null;
  }
  const core = quote("장신구 마력핵"), relicCore = quote("보구 마력핵");
  const result: InfusionMarket = { ...scrolls, core, relicCore, coreAt: core || relicCore ? materials.updated : null };
  return Response.json(result, {
    headers: { "Cache-Control": result.updated && core && relicCore ? "public, max-age=90" : "no-store" }
  });
}
