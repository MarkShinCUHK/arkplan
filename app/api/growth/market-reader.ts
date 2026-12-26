import { env } from "cloudflare:workers";
import { createMarketReader } from "@/lib/growth/official-market";

export const { getMarket, fetchScrolls, getCraftMarket, getAvatarMarket } = createMarketReader(
  () => (env as { LOSTARK_API_JWT?:string }).LOSTARK_API_JWT
);
