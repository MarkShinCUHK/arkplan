import { env } from "cloudflare:workers";

type Sibling = { CharacterName: string; ServerName: string; ItemAvgLevel: string };
type Collectible = { Type: string; Point: number; MaxPoint: number;
  CollectiblePoints?: { PointName: string; Point: number; MaxPoint: number }[] };

const api = "https://developer-lostark.game.onstove.com/";

export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.trim() ?? "";
  if (!/^[가-힣A-Za-z0-9]{2,24}$/.test(name)) return new Response(null,{status:400});
  const key = (env as { LOSTARK_API_JWT?:string }).LOSTARK_API_JWT?.trim().replace(/^bearer\s+/i,"");
  if (!key) return new Response(null,{status:503});
  try {
    const read = (path:string) => fetch(api+path,{
      headers:{accept:"application/json",Authorization:"bearer "+key}, signal:AbortSignal.timeout(8000), redirect:"manual"
    });
    // Collection counts only sharpen the estimate, so the siblings do not depend on them.
    const [res,collection] = await Promise.all([
      read("characters/"+encodeURIComponent(name)+"/siblings"),
      read("armories/characters/"+encodeURIComponent(name)+"/collectibles").then(async r=>{
        const rows = r.ok ? await r.json() as Collectible[] | null : null;
        return rows?.length ? rows.map(c=>({name:c.Type,count:c.Point,max:c.MaxPoint,
          left:(c.CollectiblePoints ?? []).filter(x=>x.Point<x.MaxPoint).map(x=>x.PointName)})) : undefined;
      }).catch(()=>undefined)
    ]);
    if (!res.ok) return new Response(null,{status:res.status===429 ? 429 : 502});
    const rows = await res.json() as Sibling[];
    const main = rows.find(r=>r.CharacterName.toLowerCase()===name.toLowerCase());
    if (!main) return new Response(null,{status:404});
    const level = (r:Sibling) => Number(r.ItemAvgLevel.replaceAll(",",""));
    const names = rows.filter(r=>r!==main && r.ServerName===main.ServerName && level(r)>=1700)
      .sort((a,b)=>level(b)-level(a)).map(r=>r.CharacterName);
    return Response.json({names:[...new Set(names)],collection},{headers:{"Cache-Control":"no-store"}});
  } catch { return new Response(null,{status:502}); }
}
