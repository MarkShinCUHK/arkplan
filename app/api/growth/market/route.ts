import { getCraftMarket, getMarket } from "../market-reader";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const data = params.get("craft")==="1" ? await getCraftMarket()
    : await getMarket(params.get("gems")==="1");
  return Response.json(data, { headers: { "Cache-Control": data.updated ? "public, max-age=90" : "no-store" } });
}
