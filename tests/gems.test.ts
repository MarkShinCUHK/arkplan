import { strict as assert } from "node:assert";
import { test } from "node:test";
import { load } from "cheerio/slim";
import { shownGems, skillGems } from "../lib/growth/profile";
import { candidates, estimate } from "../lib/growth/power";
import { gemCost } from "../lib/growth/gems";
import { groupShared, sharedBooks, sharedUpgrades } from "../lib/growth/roster";
import { gemName, normalizeMarket } from "../lib/growth/market";
import type { Profile } from "../lib/growth/types";

const gem=(level:number,bound=false)=>({level:"Lv."+level,name:gemName(level)+(bound?" (귀속)":""),icon:""});
const skill=(id:number,gem1?:object,gem2?:object)=>JSON.stringify({id,name:"스킬"+id,gem1,gem2});
const empty=Array.from({length:11},(_,SlotIndex)=>({SlotIndex,IsEmpty:true}));
const equip=(SlotIndex:number,EquipSkillId:number,Level=8)=>({
  SlotIndex,IsEmpty:false,Level,EquipSkillId,EquipSlotType:0});
const mixed=skillGems([equip(0,111),...empty.slice(1)],[skill(111,gem(8),gem(8,true))],2);
const market={...normalizeMarket(),prices:{[gemName(8)]:100,[gemName(9)]:300}};
const p:Profile={...mixed,name:"테스트",server:"서버",portrait:"",job:"",style:"",role:"dealer",
  power:4000,level:1750,engravings:[],gear:[{id:0,level:1750,grade:"고대",attack:10000,main:10000,
    extraMain:0,phase:0,refine:0,polish:0,amplification:0,icon:""}]};
const rows=(profile:Profile,replace=false)=>candidates(profile,replace).filter(r=>r.kind==="gem");

test("같은 스킬·레벨이어도 원정대 피해와 귀속 가속을 별개로 읽고 현재 레벨 대비 변화만 계산",()=>{
  assert.equal(mixed.gemsIncomplete,false);
  assert.deepEqual(mixed.gems.map(g=>[g.source,g.socket]),[["roster","피해"],["character","가속"]]);
  assert.equal(rows(p).length,1);
  const [shared,bound]=rows(p,true);
  assert.notEqual(shared.id,bound.id);
  assert.equal(bound.from,8);
  assert.equal(estimate(p,[bound]).gain,estimate(p,[shared]).gain);
  assert.equal(gemCost(p,market,bound,true).gold,300);
  assert.equal(gemCost(p,market,shared,true).gold,200);
});

test("귀속 전용, 공용 전용, 미배치 공유 보석과 빈 슬롯 구분",()=>{
  const bound={...p,...skillGems(empty,[skill(12,gem(6,true))],1)};
  assert.equal(rows(bound).length,0);
  assert.equal(rows(bound,true)[0].from,6);
  const only={...p,...skillGems([equip(0,10),...empty.slice(1)],[skill(10,gem(8))],1)};
  assert.equal(rows(only).length,1);
  assert.equal(rows(only)[0].from,8);
  const inactive=skillGems([equip(0,0),...empty.slice(1)],[skill(12)],0);
  assert.equal(rows({...p,...inactive}).length,0);
  assert.equal(rows({...p,...skillGems(empty,[skill(1)],0)},true).length,0);
});

test("변신 스킬이 되풀이하는 보석 설명은 한 번만 센다",()=>{
  const tip=(text:string)=>`<div data-gemtooltip="${text}"></div>`;
  const page=load(tip("블레이즈 스윕 피해")+tip("블레이즈 스윕 피해")+tip("블레이즈 스윕 재사용")+tip("임페일 쇼크 피해"));
  assert.equal(shownGems(page),3);
});

test("누락, 잘못된 레벨, 중복, 상충하는 스킬 정보를 빈 슬롯 구매로 바꾸지 않는다",()=>{
  for(const info of [
    skillGems(undefined,[],0),skillGems(empty,["{"],1),skillGems(empty,[skill(1,gem(0,true))],1),
    skillGems(empty,[skill(1,gem(8,true)),skill(1,gem(8,true))],2),
    skillGems([equip(0,1),...empty.slice(1)],[skill(1,gem(9))],1),
    skillGems([equip(0,1),...empty.slice(1)],[skill(1,gem(8))],2)
  ]) {
    assert.equal(info.gemsIncomplete,true);
    assert.deepEqual(rows({...p,...info},true),[]);
  }
});

test("공유 슬롯별로 한 번만 비용 계산하고 동일 캐릭터·귀속·다른 서버·정보 불일치 제외",()=>{
  const alt={...p,name:"부캐",power:3000,role:"support" as const,
    ...skillGems([equip(0,123),...empty.slice(1)],[skill(123,gem(8))],1)};
  const {rows:result}=sharedUpgrades(p,[alt,alt,{...alt,name:"타서버",server:"다른서버"},
    {...alt,name:"이전",rosterSlots:Array(11).fill(9)}],market,true);
  const r=result.find(r=>r.to===9)!;
  assert.equal(r.cost.gold,200);
  assert.equal(r.users.length,2);
  assert.equal(r.gain,Math.round((estimate(p,rows(p)).gain+estimate(alt,rows(alt)).gain)*100)/100);
  assert.equal(result.length,4);
  // Another slot with the same users and price joins the line. A different price does not.
  const again=groupShared([...result,{...r,index:5},{...r,index:6,cost:{...r.cost,gold:999}}]);
  assert.deepEqual(again.map(g=>g.slots).sort(),[1,1,1,1,2]);
  assert.equal(again.find(g=>g.slots===2)?.to,9);
});

test("각인서는 그 각인을 낀 원정대 캐릭터의 상승을 한 번의 비용에 합친다",()=>{
  const main={...p,engravings:[{name:"원한",book:1,slot:0}]};
  const alt={...main,name:"부캐",power:3000}, old={...alt,name:"예전 기록",engravings:[{name:"원한",book:0,slot:0}]};
  const sold={...market,prices:{"유물 원한 각인서":1000}};
  const rows=sharedBooks(main,[alt,alt,{...alt,name:"타서버",server:"다른서버"},{...alt,name:"안 낌",engravings:[]}],sold);
  assert.deepEqual(rows.map(r=>[r.from,r.to,r.cost.gold]).sort(),[[1,2,5000],[1,3,10000],[1,4,15000]]);
  const one=rows.find(r=>r.to===2)!, gain=(who:Profile)=>estimate(who,candidates(who).filter(r=>r.kind==="book")).gain;
  assert.deepEqual(one.users.map(u=>u.name),["테스트","부캐"]);
  assert.equal(one.gain,Math.round((gain(main)+gain(alt))*100)/100);
  // A page saved before the last book does not make the roster read it again.
  const [late]=sharedBooks(old,[main],sold).filter(r=>r.to===2);
  assert.equal(late.from,1);
  const [step]=candidates(old).filter(r=>r.kind==="book"), at=(to:number)=>estimate(old,[{...step,to}]).gain;
  assert.equal(late.users.find(u=>u.name==="예전 기록")!.gain,Math.round((at(2)-at(1))*100)/100);
});
