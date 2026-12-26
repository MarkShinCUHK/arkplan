import { env } from "cloudflare:workers";

type Sibling = { CharacterName: string; ServerName: string; ItemAvgLevel: string };

export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.trim() ?? "";
  if (!/^[가-힣A-Za-z0-9]{2,24}$/.test(name)) return new Response(null,{status:400});
  const key = (env as { LOSTARK_API_JWT?:string }).LOSTARK_API_JWT?.trim().replace(/^bearer\s+/i,"");
  if (!key) return new Response(null,{status:503});
  try {
    const res = await fetch("https://developer-lostark.game.onstove.com/characters/"+encodeURIComponent(name)+"/siblings",{
      headers:{accept:"application/json",Authorization:"bearer "+key}, signal:AbortSignal.timeout(8000), redirect:"manual"
    });
    if (!res.ok) return new Response(null,{status:res.status===429 ? 429 : 502});
    const rows = await res.json() as Sibling[];
    const main = rows.find(r=>r.CharacterName.toLowerCase()===name.toLowerCase());
    if (!main) return new Response(null,{status:404});
    const names = rows.filter(r=>r!==main && r.ServerName===main.ServerName &&
      Number(r.ItemAvgLevel.replaceAll(",",""))>=1700).map(r=>r.CharacterName);
    return Response.json({names:[...new Set(names)]},{headers:{"Cache-Control":"no-store"}});
  } catch { return new Response(null,{status:502}); }
}
