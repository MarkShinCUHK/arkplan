import { gemName, normalizeMarket, type Item, type Feed } from "./market";
import { scrollPrices } from "./scroll-market";
import { supplies } from "./refine";
import type { AvatarPrice, AvatarSlot, Market } from "./types";

type Group = "material" | "gem" | "book" | "scroll" | "life" | "grid";
const avatarCategoryCodes: Record<AvatarSlot, number> = {
  "무기": 20005, "머리": 20010, "상의": 20050, "하의": 20060
};
type Category = { Code: number; CodeName: string; Subs?: Category[] };
type Page = { TotalCount: number; PageSize: number; Items: Item[] | null };
const endpoint = "https://developer-lostark.game.onstove.com/markets/";
const required = new Set<string>([...supplies,"장신구 마력핵","보구 마력핵"]);
const gems = new Set(Array.from({length:12}, (_,i)=>gemName(i+1)));

export function createMarketReader(key: () => string | undefined, request = fetch) {
  const feeds = new Map<Group,Feed>();
  const pending = new Map<Group, Promise<Feed | undefined>>();
  const failed = new Map<Group,number>();
  let categories: Category[] | undefined, options: Promise<Category[]> | undefined;
  let retryAt = 0;

  async function api<T>(path: "items" | "options", body?: object): Promise<T> {
    const jwt = key()?.trim().replace(/^bearer\s+/i,"");
    if (!jwt || Date.now() < retryAt) throw Error("Market unavailable");
    const response = await request(endpoint + path, {
      method: body ? "POST" : "GET", redirect:"manual",
      headers: { accept:"application/json", "Content-Type":"application/json", Authorization:"bearer "+jwt },
      signal: AbortSignal.timeout(5000), body:body ? JSON.stringify(body) : undefined
    });
    if (response.status === 429) {
      const reset = Number(response.headers.get("X-RateLimit-Reset"))*1000;
      retryAt = reset > Date.now() && reset-Date.now()<120000 ? reset : Date.now()+60000;
    }
    if (!response.ok) throw Error("Official market "+response.status);
    return response.json() as Promise<T>;
  }
  async function codes(): Promise<Category[]> {
    if (categories) return categories;
    options ??= api<{Categories:Category[]}>("options").then(data=>{
      if (!Array.isArray(data.Categories)) throw Error("Missing market categories");
      return categories=data.Categories;
    }).finally(()=>{options=undefined;});
    return options;
  }
  async function read(group:Group):Promise<Feed> {
    const pattern = {material:/재련\s*재료|성장\s*재료/, grid:/성장\s*재료/, gem:/^보석$/,book:/각인서/,scroll:/주문서/,life:/^생활$/}[group];
    const parent = (await codes()).find(c=>pattern.test(c.CodeName));
    if (!parent) throw Error("Unknown market category");
    const category = group==="grid" ? parent.Subs?.find(c=>c.CodeName==="아크 그리드 재료") :
      group==="material" ? parent.Subs?.find(c=>c.CodeName==="슬롯 성장 재료") ?? parent : parent;
    if (!category) throw Error("Unknown market category");
    const items:Item[] = [];
    for (let n=1; n<=12; n++) {
      const data = await api<Page>("items",{
        CategoryCode:category.Code, PageNo:n, Sort:"GRADE", SortCondition:"DESC",
        ...(group==="grid" ? {ItemName:"젬"} : {}),
        ...(group==="book" ? {ItemGrade:"유물"} : {}),
        ...(group==="life" ? {ItemName:"생명의 결정"} : {})
      });
      if (!Array.isArray(data?.Items) || !Number.isInteger(data.TotalCount) || !(data.PageSize>0))
        throw Error("Missing market page");
      for (const item of data.Items) {
        if (typeof item.Name!=="string" || !(item.CurrentMinPrice>0)) continue;
        item.Name=item.Name.trim();
        if (group==="grid" && (!/^(고급|희귀|영웅)$/.test(item.Grade ?? "") ||
          !/^(질서|혼돈)의 젬 : /.test(item.Name) || item.BundleCount!==1)) continue;
        if (group==="life" && (item.Name!=="생명의 결정" || item.BundleCount!==100)) continue;
        if (group==="material" && !required.has(item.Name)) continue;
        if (group==="gem" && !gems.has(item.Name)) continue;
        if (group==="book" && !/^유물 .+ 각인서$/.test(item.Name)) continue;
        items.push(item);
      }
      if (data.TotalCount <= n*data.PageSize) {
        if (!items.length) throw Error("No prices");
        return {items,updateTime:new Date().toISOString()};
      }
    }
    throw Error("Unexpected market page count");
  }
  function feed(group:Group) {
    const saved=feeds.get(group);
    const age=Date.now()-Date.parse(saved?.updateTime??"");
    if (saved && age < 180_000) return Promise.resolve(saved);
    const existing=pending.get(group);
    if (existing) return existing;
    const stale=age<3600_000 ? saved : undefined;
    if ((failed.get(group)??0)>Date.now() || retryAt>Date.now()) return Promise.resolve(stale);
    const task = read(group).then(result=>{
      feeds.set(group,result);
      return result;
    }).catch((error:unknown)=>{
      const reason = error instanceof Error ? error.message : "";
      console.warn("Market lookup failed", group,
        /^(Official market \d+|Missing market categories|Missing market page|Unknown market category|No prices|Unexpected market page count|Market unavailable)$/.test(reason)
          ? reason : error instanceof Error ? error.name : "unknown");
      failed.set(group,Date.now()+15000);
      return stale;
    }).finally(()=>pending.delete(group));
    pending.set(group,task);
    return task;
  }
  async function getMarket(full=true):Promise<Market> {
    if (!key()) return {...normalizeMarket(),status:"missing-key"};
    const [materials,books,gem,grid] = await Promise.all([feed("material"),full?feed("book"):undefined,
      full?feed("gem"):undefined,full?feed("grid"):undefined]);
    const merged = normalizeMarket({items:[...materials?.items??[],...gem?.items??[]],updateTime:materials?.updateTime??""},books);
    merged.updated = materials?.updateTime??null;
    merged.gemsUpdated = gem?.updateTime??null;
    if (grid) {
      merged.gridPrices = Object.fromEntries(grid.items.map(i=>[i.Grade+" "+i.Name,i.CurrentMinPrice]));
      merged.gridUpdated = grid.updateTime;
    }
    merged.status = retryAt>Date.now() ? "limited" : !materials && !books && !gem ? "unavailable" :
      (!materials || [...required].some(k=>!merged.prices[k]) || (full && (!books || !gem))) ? "partial" : "ready";
    return merged;
  }
  async function fetchScrolls() {
    const data = key() ? await feed("scroll") : undefined;
    return scrollPrices(data && {updatedAt:data.updateTime,items:data.items.map(i=>({
      name:i.Name,bundleCount:i.BundleCount??1,unitPrice:i.CurrentMinPrice
    }))});
  }
  async function getCraftMarket() {
    const [market,life]=await Promise.all([getMarket(false),key()?feed("life"):undefined]);
    const crystals=normalizeMarket(life);
    return {...market,prices:{...market.prices,...crystals.prices},crystalTime:life?.updateTime??null};
  }
  const avatarCache = new Map<string, { at: number; price: AvatarPrice | null }>();
  const avatarPending = new Map<string, Promise<AvatarPrice | null>>();
  async function getAvatarMarket(
    charClass: string,
    requests: { slot: AvatarSlot; grade: "영웅" | "전설" }[]
  ): Promise<Record<string, AvatarPrice>> {
    const out: Record<string, AvatarPrice> = {};
    if (!key() || !charClass || !requests.length || Date.now() < retryAt) return out;
    const unique = new Map(requests.map(r => [`${r.slot}:${r.grade}`, r]));
    await Promise.all(Array.from(unique.entries()).map(async ([suffix, { slot, grade }]) => {
      const cacheKey = `${charClass}:${suffix}`;
      const cached = avatarCache.get(cacheKey);
      if (cached && Date.now() - cached.at < 180_000) {
        if (cached.price) out[suffix] = cached.price;
        return;
      }
      let task = avatarPending.get(cacheKey);
      if (!task) {
        task = api<Page>("items", {
          CategoryCode: avatarCategoryCodes[slot],
          CharacterClass: charClass,
          ItemGrade: grade,
          PageNo: 1,
          Sort: "CURRENT_MIN_PRICE",
          SortCondition: "ASC"
        }).then(data => {
          const best = (data.Items ?? []).find(i => typeof i?.Name === "string" && i.CurrentMinPrice > 0);
          const price: AvatarPrice | null = best
            ? { name: best.Name.trim(), price: Math.round(best.CurrentMinPrice), icon: best.Icon }
            : null;
          avatarCache.set(cacheKey, { at: Date.now(), price });
          return price;
        }).catch(() => {
          avatarCache.set(cacheKey, { at: Date.now() - 150_000, price: null });
          return null;
        }).finally(() => avatarPending.delete(cacheKey));
        avatarPending.set(cacheKey, task);
      }
      const found = await task;
      if (found) out[suffix] = found;
    }));
    return out;
  }
  return {getMarket,fetchScrolls,getCraftMarket,getAvatarMarket};
}
