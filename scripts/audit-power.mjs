// Run with node --env-file=.dev.vars --import tsx scripts/audit-power.mjs.
// Nothing from the armory, including names, is persisted. Only aggregate diagnostics are printed.
import { setTimeout as sleep } from "node:timers/promises";
import { load } from "cheerio/slim";
import { fetchProfile } from "../lib/growth/profile.ts";
import { gem, engravingFactor } from "../lib/growth/power.ts";
import { groupedFolds, validate } from "./power-fit.mjs";

const groups = ["바드","건슬링어","도화가","소서리스","홀리나이트","슬레이어","발키리","블레이드","브레이커","기상술사",
  "워로드","인파이터","데빌헌터","아르카나","창술사","배틀마스터","블래스터","디스트로이어"];
const key=process.env.LOSTARK_API_JWT?.trim().replace(/^bearer\s+/i,"");
if(!key) throw Error("Missing server credential");
const target = 180;
let previous=0, lookups=0;
async function read(path) {
  for(let retry=0;retry<3;retry++){
    await sleep(Math.max(0,previous+1100-Date.now()));
    previous=Date.now();lookups++;
    const r=await fetch("https://developer-lostark.game.onstove.com/"+path,{
      headers:{Authorization:"bearer "+key,accept:"application/json"},redirect:"manual",signal:AbortSignal.timeout(13000)
    });
    if(r.status===429){await sleep(62000);continue;}
    if(r.status===401||r.status===403) throw Error("Authorization failed");
    if(!r.ok||r.status===204) return null;
    return r.json();
  }
  throw Error("API limit");
}

async function seeds() {
  const names=new Set();
  const pages=[];
  for(const job of groups){
    const r=await fetch("https://loagg.com/ranking?type=combat&job="+encodeURIComponent(job),
      {signal:AbortSignal.timeout(13000)});
    if(!r.ok) break;
    const $=load(await r.text());
    pages.push($("table a[href^='/character/']").toArray().map(el=>
      decodeURIComponent($(el).attr("href").split("/")[2])).filter(n=>/^[가-힣A-Za-z0-9]{2,24}$/.test(n)));
    await sleep(1100);
  }
  for(let i=0;i<10;i++) {
    // Sample extra support rosters, independent of the measured outcome.
    for(const page of pages.slice(0,7)) if(page[i])names.add(page[i]);
    for(const index of [0,2,4,6]) if(pages[index]?.[i+3])names.add(pages[index][i+3]);
    for(const page of pages.slice(7)) if(page[i])names.add(page[i]);
  }
  return names;
}

const value=s=>Number(String(s).replaceAll(",",""));
function pct(s) {return Number(s.replace(/<[^>]*>/g,"").match(/([\d.]+)%/)?.[1]??0);}
const logPct=x=>Math.log1p(x/100);
function inputs(d,p) {
  const stat=Object.fromEntries(d.ArmoryProfile.Stats.map(s=>[s.Type,value(s.Value)]));
  const base=Number(d.ArmoryProfile.Stats.find(s=>s.Type==="공격력")?.Tooltip.join(" ")
    .replace(/<[^>]*>/g,"").replaceAll(",","").match(/기본 공격력은\s*(\d+)/)?.[1]);
  const grid=d.ArkGrid?.Slots??[];
  const effects=Object.fromEntries((d.ArkGrid?.Effects??[]).map(e=>[e.Name,pct(e.Tooltip)]));
  const sum=f=>p.gear.reduce((a,g)=>a+f(g),0);
  const totals={};
  for(const item of d.ArmoryEquipment)for(const f of Object.values(JSON.parse(item.Tooltip))){
    if(f?.type!=="ItemPartBox")continue;
    const title=f.value.Element_000.replace(/<[^>]*>/g,"").trim();
    if(!/마력 주입|연마/.test(title))continue;
    const lines=f.value.Element_001.replace(/<br\s*\/?>/gi,"\n").replace(/<[^>]*>/g,"").split("\n");
    for(const line of lines) {
      const m=line.replace(/\s|,/g,"").match(/([^+]+)\+([\d.]+)%/);
      if(m)totals[m[1]]=(totals[m[1]]??0)+Number(m[2]);
    }
  }
  const engraving=p.engravings.reduce((s,e)=>s+Math.log(engravingFactor(e,p.role)/100),0);
  const gems=p.gems.reduce((s,g)=>s+logPct(gem[p.role][g.level]),0);
  const item=Math.sqrt(sum(g=>g.attack)*sum(g=>g.main+(p.role==="dealer"?g.extraMain:0))/6);
  const support=p.role==="support";
  const gridGem=(support?["낙인력","아군 공격 강화","아군 피해 강화"]:["공격력","추가 피해","보스 피해"])
    .reduce((s,k)=>s+logPct(effects[k]??0),0);
  const skill=["스킬위력","스킬피해"].reduce((s,k)=>s+logPct(totals[k+(support?"지원":"")]??0),0);
  const amp=Math.log1p(sum(g=>g.amplification)/10000);
  if(!base||!item||!Number.isFinite(gems+engraving+gridGem+amp+skill))return null;
  const stats=stat["치명"]+stat["특화"]+stat["신속"]+stat["기량"];
  const rank=grid.reduce((s,c)=>s+[9,10,14,17,18,19,20].filter(t=>c.Point>=t).length,0);
  const known=p.engravings.filter(e=>engravingFactor(e,p.role)>100).length;
  return {base:Math.log(base),item:Math.log(item),amp,engraving,gems,gridGem,
    core:grid.reduce((s,c)=>s+c.Point,0),ancient:grid.filter(c=>c.Grade==="고대").length,
    skill,boost:logPct(totals["기본공격력"]??0),skillCount:p.gems.length,coreCount:grid.length,
    active:grid.filter(c=>c.Point>=17).length,known,rank,stats,bookCount:p.engravings.length,
    esther:Number(p.gear.some(g=>g.grade==="에스더")),vitality:Math.log(stat["최대 생명력"]),
    attack:Math.log(stat["공격력"]),proficiency:stat["기량"],
    crit:stat["치명"],spec:stat["특화"],haste:stat["신속"],level:d.ArmoryProfile.CharacterLevel};
}

const rows=[], seen=new Set(), excluded={};
const reject=k=>excluded[k]=(excluded[k]??0)+1;
let group=0;
for(const n of await seeds()){
  if(rows.length>=target)break;
  if(seen.has(n))continue;
  const siblings=await read("characters/"+encodeURIComponent(n)+"/siblings");
  if(!siblings)continue;
  for(const s of siblings)seen.add(s.CharacterName);
  const eligible=siblings.filter(s=>value(s.ItemAvgLevel)>=1700).sort((a,b)=>value(b.ItemAvgLevel)-value(a.ItemAvgLevel));
  if(!eligible.length)continue;
  const id=group++;
  // Spread each expedition across the level range, without using combat power for sampling.
  const sample=[...new Set([eligible[0],eligible.at(-1),eligible[Math.floor(eligible.length/2)],eligible[1],eligible[2],eligible.at(-2)])].filter(Boolean);
  for(const member of sample) {
    if(rows.length>=target)break;
    const name=member.CharacterName;
    try{
      const p=await fetchProfile(name);
      if(p.level<1700||p.gemsIncomplete){reject("incomplete");continue;}
      const d=await read("armories/characters/"+encodeURIComponent(name));
      const official=d?.ArmoryProfile;
      if(!official||p.power!==value(official.CombatPower)||p.level!==value(official.ItemAvgLevel)
        ||p.name!==official.CharacterName||p.style!==d.ArkPassive?.Title){reject("mismatch");continue;}
      const fromAPI=d.ArmorySkills.flatMap(s=>[s.DamageGem,s.HasteGem].flatMap((g,i)=>
        g?[s.Name+":"+i+":"+g.Level.replace(/^Lv\./,"")+":"+g.Name.includes("(귀속)")]:[])).sort();
      const active=p.gems.map(g=>g.skill+":"+(g.socket==="피해"?0:1)+":"+g.level+":"+(g.source==="character")).sort();
      if(JSON.stringify(fromAPI)!==JSON.stringify(active)){reject("gemMismatch");continue;}
      const x=inputs(d,p);
      if(!x || Object.values(x).some(v=>!Number.isFinite(v))){reject("inputs");continue;}
      rows.push({group:id,job:p.job,role:p.role,level:p.level,x,y:p.power,style:p.style});
    }catch(e){
      if(["API limit","Authorization failed"].includes(e.message))throw e;
      reject(e.name);
    }
  }
  if(id%5===0)console.log({rosters:group,accepted:rows.length,lookups,excluded});
  if(group>=18&&rows.length<5)break;
}
console.log("Coverage",{n:rows.length,groups:new Set(rows.map(r=>r.group)).size,jobs:new Set(rows.map(r=>r.job)).size,
  levels:[Math.min(...rows.map(r=>r.level)),Math.max(...rows.map(r=>r.level))],lookups,excluded});
const folds=groupedFolds(rows);
const full=({x})=>x.skillCount===11&&x.coreCount===6&&x.bookCount===5;
for(const role of ["dealer","support"]){
  const all=rows.filter(r=>r.role===role);
  console.log(role,{folds:folds.map(f=>f.filter(r=>r.role===role).length),n:all.length,full:all.filter(full).length});
  if(folds.length<2 || all.length<10)continue;
  for(const mode of ["gear","base","constrained","stats","complete"]){
    const {range,...metrics}=validate(folds,role,mode,full);
    console.log(mode,JSON.stringify(metrics));
    if(mode==="complete")console.log("Coefficients across folds",JSON.stringify(range));
  }
}
