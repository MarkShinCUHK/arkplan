import { load } from "cheerio/slim";
import { kinds, type Effect } from "./infusion";
import { Equipment, Profile, slots, type AvatarInfo, type GridCore, type SkillGem } from "./types";

type Field = { type: string; value: string | {
  leftStr0?: string;
  leftStr2?: string;
  slotData?: { iconPath?: string };
  Element_000?: string;
  Element_001?: string;
} };
type Armory = {
  Equip?: Record<string, Record<string, Field | null>>;
  ArkGrid?: Record<string, Record<string, Field | null>>;
  ArkPassivePointInfo?: { name?: string; Name?: string };
  GrowthGem?: {
    SlotIndex: number; Level?: number; Icon?: string; IsEmpty: boolean; EquipSlotType?: number;
    EquipSkillId?: number;
  }[];
};

export class ProfileError extends Error {}

function plain(html: unknown) {
  return typeof html === "string"
    ? html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").trim()
    : "";
}

function icon(path?: string) {
  if (!path || !/^efui_iconatlas\/[\w/.-]+$/i.test(path)) return "";
  return "https://cdn-lostark.game.onstove.com/" + path;
}

function amount(value: string, pattern: RegExp) {
  return Number(value.replaceAll(",", "").match(pattern)?.[1] ?? 0);
}

export function parseEffects(html: string): Effect[] | undefined {
  const colors = ["FFFFFF", "91FE02", "00B5FF", "CE43FC", "FE9600"];
  const $ = load(html);
  const effects = $("font[color]").toArray().map(el => {
    const kindName = el.previousSibling;
    const name = kindName?.type === "text" ? kindName.data.replace(/\s/g, "").replace(/지원$/, "") : "";
    const kind = kinds.findIndex(k => k.replace(/\s/g, "") === name);
    const grade = colors.indexOf($(el).attr("color")?.replace("#", "").toUpperCase() ?? "");
    return { kind, grade };
  });
  return effects.length === 3 && effects.every(e => e.kind >= 0 && e.grade >= 0) ? effects : undefined;
}

export function equipment(data: Pick<Armory,"Equip">): Equipment[] {
  const gear: Equipment[] = [];
  for (const [key, item] of Object.entries(data.Equip ?? {})) {
    const id = Number(key.match(/_(\d{3})$/)?.[1]);
    const info = item?.Element_001?.value;
    if (!(id in slots) || !info || typeof info !== "object") continue;
    const label = plain(info.leftStr2);
    const grade = plain(info.leftStr0).split(/\s/)[0];
    // An Esther weapon stays a tier 3 item until its last ella stage.
    if (!label.includes("티어 4") && !(id === 0 && grade === "에스더")) continue;

    const entry: Equipment = {
      id, icon: icon(info.slotData?.iconPath), grade,
      level: amount(label, /레벨\s*(\d+)/), polish: 0, refine: 0, amplification: 0,
      phase: 0, attack: 0, main: 0, extraMain: 0
    };
    if (entry.grade === "에스더") {
      const stage = plain(JSON.stringify(item)).match(/엘라\s*부여\s*(\d)\s*단계/);
      if (stage) entry.ella = Number(stage[1]);
    }
    let infused = false;
    for (const field of Object.values(item)) {
      if (field?.type !== "ItemPartBox" || !field.value || typeof field.value === "string") continue;
      const title = plain(field.value.Element_000);
      const body = plain(field.value.Element_001);
      if (title === "기본 효과") {
        entry.vitality = amount(body, /체력\s*\+(\d+)/);
        entry.attack = amount(body, /무기 공격력\s*\+(\d+)/);
        entry.main = amount(body, /(?:힘|민첩|지능)\s*\+(\d+)/);
      }
      if (title === "추가 효과") {
        const pct = amount(body, /장비 기본 효과\s*\+([\d.]+)%/);
        if (pct > 0) entry.baseEffectPct = pct;
      }
      if (title.includes("[연마]")) {
        entry.polish = amount(title, /(\d+)단계/);
        if (body) {
          const polished = body.replaceAll(",", "").split("\n").flatMap(line => {
            const m = line.match(/(무기\s*공격력|기본\s*공격력|극대화|가호|숙련도|성흔|힘\s*\/\s*민첩\s*\/\s*지능|최대\s*마나|최대\s*생명력|무력화\s*피해)\s*\+([\d.]+)(%?)/);
            return m ? [{ name: m[1].replace(/\s/g, ""), value: Number(m[2]), isPercent:m[3]==="%" }] : [];
          });
          if (polished.length === entry.polish) entry.polished = polished;
        }
      }
      if (title.includes("[재련]")) {
        entry.refine = amount(title, /(\d+)단계/);
        entry.amplification = amount(body, /공격 증폭력\s*\+(\d+)/);
      }
      if (title.includes("위상")) entry.phase = amount(title, /위상\s*(\d+)단계/);
      if (title.includes("위상 기본 효과")) entry.phasePct = amount(body, /기본 공격력\s*\+([\d.]+)%/);
      if (title.includes("마력 주입 효과")) {
        entry.effects = parseEffects(field.value.Element_001 ?? "");
        const values = Array.from(body.replaceAll(",", "").matchAll(/\+([\d.]+)/g), m => Number(m[1]));
        if (entry.effects && values.length === 3) entry.effectValues = values;
        entry.extraMain = Array.from(body.replaceAll(",", "").matchAll(/(?:힘|민첩|지능)\s*\+(\d+)/g))
          .reduce((sum, match) => sum + Number(match[1]), 0);
        infused = true;
      }
    }
    if (entry.phase && !infused) entry.bare = true;
    gear.push(entry);
  }
  return gear.sort((a, b) => a.id - b.id);
}

/**
 * Gems on the skill list. A transformed skill, such as those of 가디언나이트, repeats the tooltip of the skill
 * it comes from word for word. Two real gems never match, since a tooltip names the skill and the effect.
 */
export function shownGems($: ReturnType<typeof load>) {
  return new Set($("[data-gemtooltip]").toArray().map(el => $(el).attr("data-gemtooltip"))).size;
}

// GrowthGem is the shared inventory, not the set of active skill gems.
// The two sockets of a single skill may have different sources at the same level.
export function skillGems(roster: Armory["GrowthGem"], skills: string[], tooltipCount: number) {
  const rosterSlots: (number | null)[] = Array(11).fill(null);
  const sockets = new Map<string, number>();
  const seen = new Set<string>();
  const gems: SkillGem[] = [];
  let incomplete = !skills.length || roster?.length !== 11;
  for (const item of roster ?? []) {
    const id = item.SlotIndex;
    if (!Number.isInteger(id) || id < 0 || id >= 11 || rosterSlots[id] !== null) {
      incomplete = true;
      continue;
    }
    if (item.IsEmpty === true) { rosterSlots[id] = 0; continue; }
    if (!item.Level || !Number.isInteger(item.Level) || item.Level < 1 || item.Level > 12) {
      incomplete = true;
      continue;
    }
    rosterSlots[id] = item.Level;
    if (!item.EquipSkillId) continue;
    const key = item.EquipSkillId + ":" + item.EquipSlotType;
    if (sockets.has(key)) incomplete = true;
    sockets.set(key, id);
  }
  for (const raw of skills) {
    try {
      const skill = JSON.parse(raw);
      for (const [index, gem] of [skill.gem1, skill.gem2].entries()) {
        if (!gem) continue;
        const key = skill.id + ":" + index;
        const level = Number(/^Lv\.\s*(\d+)$/.exec(gem.level)?.[1]);
        const slot = sockets.get(key);
        const bound = plain(gem.name).endsWith("(귀속)");
        const valid = slot === undefined ? bound : !bound && rosterSlots[slot] === level;
        if (!valid || !Number.isInteger(skill.id) || !plain(skill.name) || !gem.name ||
          !Number.isInteger(level) || level < 1 || level > 12 || seen.has(key)) {
          incomplete = true;
          continue;
        }
        seen.add(key);
        gems.push({ id: slot ?? 11 + skill.id * 2 + index, level, skill: plain(skill.name),
          icon: icon(gem.icon), socket: index === 0 ? "피해" : "가속",
          source: bound ? "character" : "roster", tradable: !bound });
      }
    } catch { incomplete = true; }
  }
  if (sockets.size !== gems.filter(g=>g.source==="roster").length ||
      tooltipCount !== gems.length || gems.length > 11 || rosterSlots.includes(null)) incomplete = true;
  return { gems, rosterSlots, gemsIncomplete: incomplete };
}

const combatStats = ["치명","특화","신속","기량"];

/** What the page states each combat stat got from potions. The first such line after a stat's total is its own. */
export function potionStats(text: string) {
  const line = text.replace(/\s+/g," ");
  return combatStats.map(name=>{
    const own = line.match(new RegExp(name+" \\d+ (?:(?!물약 및).)*물약 및 원정대 레벨 보상 효과로 (\\d+)만큼"));
    return own ? Number(own[1]) : null;
  });
}

/** Support and dealer ark passive of each support class. */
const passives: Record<string, [support: string, dealer: string]> = {
  바드: ["절실한 구원", "진실된 용맹"], 홀리나이트: ["축복의 오라", "심판자"], 도화가: ["만개", "회귀"], 발키리: ["해방자", "빛의 기사"]
};

/**
 * The listed ark passive can be left over from the other role. The game rewords infusion lines with the role,
 * "스킬 위력 지원" for a supporter and "스킬 위력" for a dealer, and equipment is live, so the wording holds.
 */
export function playedPassive(job: string, listed: string, equip: Armory["Equip"]) {
  const pair = passives[job];
  if (!pair || !listed) return listed;
  const text = Object.values(equip ?? {}).map(item => plain(JSON.stringify(item))).join(" ");
  const support = /스킬\s*(?:위력|피해)\s*지원\s*\+[\d.]+%/.test(text), dealer = /스킬\s*(?:위력|피해)\s*\+[\d.]+%/.test(text);
  if (support === dealer || support === (listed === pair[0])) return listed;
  return support ? pair[0] : pair[1];
}

/** The official power takes a support class without an ark passive for a supporter, whatever its engravings are. */
export const playsSupport = (job: string, style: string) => !!passives[job] && (!style || style === passives[job][0]);

export function parseProfile(html: string): Profile {
  const $ = load(html);
  const name = $(".profile-character-info__name").first().text().trim();
  // During maintenance every address answers with the same notice, and with status 200.
  if (!name && html.includes("/Inspection/Data")) throw new ProfileError("로스트아크 점검 중이라 조회할 수 없습니다. 점검이 끝난 뒤 다시 시도해 주세요.");
  if (!name) throw new ProfileError("캐릭터를 찾지 못했습니다. 캐릭터명을 확인해 주세요.");
  const marker = "$.Profile =";
  const script = $("script").toArray().map(el => $(el).html() ?? "").find(s => s.includes(marker));
  if (!script) throw new Error("Missing armory data");
  const data: Armory = JSON.parse(script.slice(script.indexOf(marker) + marker.length).trim().replace(/;$/, ""));
  const power = amount($(".level-info2__item span").last().text(), /([\d.]+)/);
  const level = amount($(".level-info2__expedition span").last().text(), /([\d]+(?:\.\d+)?)/);
  const gear = equipment(data);
  if (!power || !level || !$(".profile-ability-battle").text().includes("기량")
    || gear.length !== Object.keys(slots).length || gear.some(g => !g.level || !(g.attack || g.main))) {
    throw new ProfileError("2부 전투정보가 필요합니다. 게임에 접속하고 티어 4 장비 16부위를 착용한 뒤 다시 시도해 주세요.");
  }

  const job = $(".profile-character-info__img img").first().attr("alt") ?? "";
  const style = playedPassive(job, (data.ArkPassivePointInfo?.Name ?? data.ArkPassivePointInfo?.name ?? "").trim(), data.Equip);
  const portrait = $(".profile-equipment__character img").first().attr("src") ?? "";
  const engravings = $(".profile-ability-engrave li > span").toArray().flatMap(el => {
    const fonts = $(el).find("font");
    const name = fonts.first().text().trim();
    if (!name || fonts.length < 2) return [];
    return [{ name, slot: amount($(el).find(".lv").text(), /(\d+)/), book: Number(fonts.last().text()) }];
  });

  const equipped = skillGems(data.GrowthGem,
    $("[data-skill]").toArray().map(el => $(el).attr("data-skill") ?? ""),
    shownGems($));
  const support = playsSupport(job, style);
  return {
    name, power, level, gear, ...equipped, engravings, style, job, role:support ? "support" : "dealer",
    ...profileFields($,data,style),
    server: $(".profile-character-info__server").first().text().replace("@", "").trim(),
    portrait: portrait.startsWith("https://cdn-lostark.game.onstove.com/armory/") ? portrait : ""
  };
}

export async function fetchProfile(name: string) {
  if (!/^[가-힣A-Za-z0-9]{2,24}$/.test(name)) throw new ProfileError("올바른 캐릭터명을 입력해 주세요.");
  const res = await fetch("https://lostark.game.onstove.com/Profile/Character/" + encodeURIComponent(name), {
    signal: AbortSignal.timeout(12000), cache: "no-store"
  });
  if (res.status === 404) throw new ProfileError("캐릭터를 찾지 못했습니다.");
  if (!res.ok) throw new Error("Armory unavailable");
  return parseProfile(await res.text());
}
/** An avatar in the overlay slot keeps listing its main stat, with a note that it does not apply. */
export function avatarStat(worn: { pct:number; note:string }[]): Pick<AvatarInfo,"pct"|"unused"> {
  const best = (list: typeof worn) => Math.max(0, ...list.map(a => a.pct));
  const pct = best(worn.filter(a => !a.note.includes("적용되지 않는 상태"))), any = best(worn);
  return any > pct ? { pct, unused: any } : { pct };
}

/**
 * Points put into the four combat stats, -1 where the page does not say. A character that never opened its ark
 * passive lists none at all. Potions, cards and a pet alone stay far below what one filled stat shows, so higher
 * stats without points are a page that says too little.
 */
export function passivePoints(style:string, listed:readonly (number|undefined)[], shown:readonly number[]) {
  const unopened = !style && listed.every(n=>n===undefined) && shown.every(n=>n<=300);
  return listed.map(n=>n ?? (unopened ? 0 : -1));
}

function profileFields($: ReturnType<typeof load>, data: Armory, style: string) {
  function box(item: Record<string, Field | null> | undefined, key: string) {
    for (const field of Object.values(item ?? {})) {
      if (field?.type !== "ItemPartBox" || typeof field.value !== "object") continue;
      if (plain(field.value.Element_000) === key) return field.value.Element_001 ?? "";
    }
    return "";
  }
  const basic = $(".profile-ability-basic").text();
  const stat = (name: string) => amount($(".profile-ability-battle").text(), new RegExp(name+"\\s*(\\d+)"));
  const item = (id:number) => Object.entries(data.Equip ?? {}).find(([k])=>Number(k.split("_").at(-1))===id)?.[1];
  const orb = item(33);
  const avatarDefs: { slot: AvatarInfo["slot"]; ids: number[] }[] = [
    { slot: "무기", ids: [12, 19] },
    { slot: "머리", ids: [13, 20] },
    { slot: "상의", ids: [14, 21] },
    { slot: "하의", ids: [15, 22] }
  ];
  const avatarSlots: AvatarInfo[] = avatarDefs.map(({ slot, ids }) => ({
    slot, ...avatarStat(ids.map(i => {
      const text = plain(box(item(i), "기본 효과"));
      return { pct: amount(text, /(?:힘|민첩|지능)\s*\+([\d.]+)%/), note: plain(JSON.stringify(item(i) ?? "")) };
    }))
  }));
  // Handle one-piece 상하의 세트 equipped on slot 14/21 (gives 2% 영웅 / 4% 전설 combined).
  const bodyLabel = [14, 21].map(i => {
    const val = item(i)?.Element_001?.value;
    return typeof val === "object" ? plain(val.leftStr0) : "";
  }).join(" ");
  if (avatarSlots[2].pct > 2 || (bodyLabel.includes("상하의") && avatarSlots[2].pct >= 2 && avatarSlots[3].pct === 0)) {
    const half = avatarSlots[2].pct / 2;
    avatarSlots[2] = { slot: "상의", pct: half };
    avatarSlots[3] = { slot: "하의", pct: half };
  }
  const avatarMainStatPct = avatarSlots.reduce((sum, a) => sum + a.pct, 0);
  const gemBasePct: Record<number,number> = {};
  $("[data-gemtooltip]").each((_,el)=>{
    try {
      const gem = JSON.parse($(el).attr("data-gemtooltip") ?? "");
      const level = amount(plain(gem?.Element_000?.value),/(\d+)레벨/);
      if (level) gemBasePct[level] = amount(plain(box(gem,"슬롯 공용 효과")),/기본 공격력\s*([\d.]+)%/);
    } catch { /* Older tooltips use the level table. */ }
  });
  let finalFlat = 0, finalPct = 0, weaponFlat = 0, weaponPct = 0;
  const list = $(".arkgrid__core-effect");
  const gridCores: GridCore[] = [];
  const cores = list.find(".core_list > li").toArray().map(el=>{
    const node = $(el);
    const key = node.find("[data-item]").attr("data-item") ?? "";
    const grid = data.ArkGrid?.[key];
    const name = node.find(".core_name").text().trim();
    const point = amount(node.find(".core_point").text(),/(\d+)P/);
    const title = grid?.Element_001?.value;
    const grade = typeof title==="object" ? plain(title.leftStr0).split(/\s/)[0] : "";
    const condition = box(grid,"코어 옵션 발동 조건");
    const isActive = (!condition.includes("전용") || (!!style && plain(condition).includes(style))) &&
      !condition.includes("redDot");
    const stages = plain(box(grid,"코어 옵션")).split(/(?=\[\d+P\])/).flatMap(line=>{
      const m = line.match(/^\[(\d+)P\]\s*([\s\S]*)/);
      return m ? [{point:Number(m[1]),text:m[2].trim()}] : [];
    });
    const supply = amount(plain(box(grid,"코어 공급 의지력")),/(\d+)/);
    const slots = Array.from({length:4},(_,i)=>{
      const gem = data.ArkGrid?.[key + "_00" + i];
      if (!gem) return null;
      const raw = plain(box(gem,"젬 효과"));
      const title = gem.Element_001?.value;
      return {
        name:plain(gem.Element_000?.value), icon:icon(typeof title==="object" ? title.slotData?.iconPath : undefined),
        will:amount(raw,/필요 의지력\s*:\s*(\d+)/), points:amount(raw,/포인트\s*:\s*(\d+)/),
        effects:Array.from(raw.matchAll(/\[([^\]]+)\]\s*Lv\.\s*(\d+)/g),m=>({name:m[1].trim(),level:Number(m[2])}))
      };
    });
    gridCores.push({name,point,grade,isActive,supply,stages,slots});
    if (isActive && name.endsWith(": 공격")) {
      for (const text of plain(box(grid,"코어 옵션")).split("\n")) {
        const stage = amount(text,/\[(\d+)P\]/);
        if (!stage || stage>point) continue;
        finalFlat += amount(text,/공격력이\s*([\d,]+)\s*증가/);
        finalFlat += amount(text,/추가로\s*([\d,]+)\s*증가/);
        finalPct += amount(text,/공격력이\s*([\d.]+)%\s*증가/);
      }
    }
    if (isActive && name.endsWith(": 무기")) {
      for (const text of plain(box(grid,"코어 옵션")).split("\n")) {
        const stage = amount(text,/\[(\d+)P\]/);
        if (!stage || stage>point || !text.includes("무기 공격력")) continue;
        weaponFlat += amount(text,/(?:공격력이?|추가로)\s*(\d+)\s*증가/);
        weaponPct += amount(text,/무기 공격력이?\s*([\d.]+)%/);
      }
    }
    return {name,point,grade,isActive};
  });
  const levels: Record<string, number> = {};
  list.find(".effect_list > li").each((_,el)=>{
    const label = $(el).children("span").text();
    levels[label.split("Lv.")[0].trim()] = amount(label,/Lv\.\s*(\d+)/);
  });
  const grid = {cores:gridCores,levels};
  const invested = new Map<string,number>();
  $(".item__info .name").each((_,el)=>{
    const price = $(el).siblings(".point").text();
    if (price.includes("포인트")) invested.set($(el).text().trim(), amount(price, /(\d+)\s*포인트/));
  });
  const evidence = {
    rosterLevel:amount($(".level-info").text(), /원정대 레벨\s*Lv\.(\d+)/),
    health:amount(basic,/최대 생명력\s*(\d+)/),
    baseHealth:amount(basic,/체력으로 최대 생명력이\s*(\d+)/),
    healthPct:amount(basic,/활성력으로 최대 생명력이\s*([\d.]+)%/),
    points:passivePoints(style,combatStats.map(k=>invested.get(k)),combatStats.map(stat)),
    potions:potionStats($(".profile-ability-battle").text())
  };
  const gemEffects = list.find(".effect_list > li").toArray().map(el=>({
    category:"ark_grid", name:$(el).children("span").text().split("Lv.")[0].trim(),
    value:amount($(el).find(".gem-tooltip").text(),/\+([\d.]+)%/)
  }));
  const combat: Profile["combat"] = {
    characterLevel:amount($(".level-info__item").text(),/전투 레벨\s*Lv\.(\d+)/) || 70,
    profileAttackPower:amount(basic,/공격력\s*(\d+)/) || null,
    profileBaseAttackPower:amount(basic,/기본 공격력은\s*(\d+)/) || null,
    combatStats:{crit:stat("치명"),specialization:stat("특화"),swiftness:stat("신속"),prowess:stat("기량")},
    avatarMainStatPct, attackContext:{finalFlat,finalPct:Math.round(finalPct*10000)/10000,weaponFlat,weaponPct}, arkGrid:{cores,gemEffects},
    orbSpec:orb ? { name:plain(orb.Element_000?.value),
      season:amount(plain(box(orb,"보주 효과")),/시즌\s*(\d+)/),
      paradisePower:amount(plain(box(orb,"보주 효과")),/낙원력\s*[:：]\s*(\d+)/),
      fixedDamage:amount(plain(box(orb,"보주 효과")),/(\d+)(?:의)?\s*(?:추가\s*)?고정 피해/) } : null
  };
  return {combat,gemBasePct,avatarSlots,grid,evidence};
}
