import { getCraftMarket, getMarket } from "../market-reader";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const data = new URL(request.url).searchParams.get("craft")==="1" ? await getCraftMarket() : await getMarket(false);
  return Response.json(data, { headers: { "Cache-Control": data.updated ? "public, max-age=90" : "no-store" } });
}
