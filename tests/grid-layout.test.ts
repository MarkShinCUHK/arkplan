import { strict as assert } from "node:assert";
import { test } from "node:test";
import { applyLayout, currentPicks, equippedGems, holdsWorn, layoutReady, layoutSetup, stackCut, validGem, type OwnedGem } from "../lib/growth/grid-layout";
import { scoreGrid, solveGrid } from "../lib/growth/grid-solve";
import { scoreModel } from "../lib/growth/projection";
import { total } from "../lib/growth/plan";
import type { Comparison } from "../lib/growth/cost";
import type { GridCore, GridGem, Profile } from "../lib/growth/types";

const points=[[4,4,4,5],[5,5,4,4],[4,4,4,5],[5,5,4,4],[4,4,4,5],[4,4,4,5]];
const names=["질서의 해 코어 : 예시","질서의 달 코어 : 예시","질서의 별 코어 : 예시",
  "혼돈의 해 코어 : 신념의 강화","혼돈의 달 코어 : 낙인의 흔적","혼돈의 별 코어 : 무기"];

/** Anonymous support totals, worn as 24 gems that add up to the same effect levels. */
function support():Profile {
  const ids=[0,1,2,3,4,5,6,7,8,9,10,26,34,35,36,37];
  const lines:Record<number,number[][]>={
    6:[[0,3],[0,1],[1,0]], 7:[[1,3],[1,2],[1,1]], 8:[[1,3],[1,2],[1,1]],
    9:[[0,3],[0,1],[1,0]], 10:[[0,3],[0,1],[1,0]], 26:[[3,1],[4,2],[6,0]], 35:[[0,3],[1,3],[1,2]]
  };
  const cores=names.map((name,i):GridCore=>({name,grade:i===0||i===4?"고대":"유물",point:[17,18,17,18,17,17][i],
    supply:i===0||i===4?17:15,isActive:true,stages:[10,14,17,18,19,20].map(point=>({point,text:""})),
    slots:points[i].map((p,k):GridGem=>({name:i<3?"질서의 젬 : 안정":"혼돈의 젬 : 침식",icon:"",will:k?4:3,points:p,
      effects:[{name:"낙인력",level:i*4+k<22?2:1},{name:"아군 피해 강화",level:i*4+k<8?2:1}]}))}));
  return {
    role:"support",name:"",server:"",portrait:"",job:"도화가",style:"만개",level:1755,power:5003.36,
    evidence:{rosterLevel:356,health:552559,baseHealth:472286,healthPct:9.34,points:[0,14,16,2]},
    gear:ids.map(id=>({
      id,level:1755,grade:"전설",icon:"",polish:1,refine:0,amplification:id===0?4542:0,
      main:id===5?151081:id===1?1499224:0,attack:id===0?428598:0,extraMain:0,
      vitality:id===1?233492:0,phase:[6,9,10].includes(id)?3:id===35?6:lines[id]?1:0,
      effects:lines[id]?.map(([kind,grade])=>({kind,grade}))
    })),
    gems:[9,9,8,9,8,8,9,8,9,9,8].map((level,id)=>({level,id,source:"roster" as const,socket:"피해",icon:"",skill:"",tradable:true})),
    engravings:["각성","마나의 흐름","분쇄의 주먹","전문의","구슬동자"].map((name,i)=>({name,book:[1,4,4,1,4][i],slot:i<2?7:0})),
    grid:{levels:{"아군 피해 강화":32,"낙인력":46},cores},
    combat:{
      characterLevel:70,profileBaseAttackPower:536929,profileAttackPower:544177,avatarMainStatPct:4,
      combatStats:{crit:76,specialization:1475,swiftness:1837,prowess:279},
      orbSpec:{season:4,name:"타오르는 태양의 보주",paradisePower:29085569},
      arkGrid:{gemEffects:[{category:"ark_grid",name:"공격력",value:1.35}],
        cores:cores.map(c=>({name:c.name,grade:c.grade,point:c.point,isActive:true}))}
    }
  };
}
const spare=(n:number,family:0|1,will:number,p:number,brand:number,ally:number):OwnedGem=>({id:"x"+n,family,type:0,will,points:p,
  effects:[{name:"낙인력",level:brand},{name:"아군 피해 강화",level:ally}]});
const bag=[spare(1,0,3,5,5,5),spare(2,0,4,5,5,4),spare(3,1,3,5,5,3),spare(4,1,4,5,4,5),spare(5,1,3,4,5,5)];

test("지금 배치 그대로면 전투력도 그대로",()=>{
  const p=support(), copy=structuredClone(p);
  assert.ok(scoreModel(p) && layoutReady(p));
  const setup=layoutSetup(p,[],[],{})!, picks=currentPicks(setup);
  const same=applyLayout(p,setup,{value:0,picks,exact:true})!;
  assert.deepEqual([same.gain,same.moves,same.power,same.spare.length],[0,0,p.power,0]);
  assert.deepEqual(same.cores.map(c=>c.core.point),p.grid!.cores.map(c=>c.point));
  assert.deepEqual(p,copy);
});

test("탐색 값의 차이는 전체 전투력 식의 변화와 같음",()=>{
  const p=support(), setup=layoutSetup(p,bag,[{slot:"질서의 달",type:"달",grade:"고대"}],{})!;
  const result=solveGrid(setup.input)!, layout=applyLayout(p,setup,result)!;
  const before=scoreGrid(setup.input,currentPicks(setup));
  assert.ok(result.exact && layout.gain>0 && layout.row);
  assert.ok(Math.abs(Math.log(layout.row.gridSwap!.ratio)-(result.value-before))<1e-9);
  assert.equal(total(p,[layout.row]).power,layout.power);
  assert.equal(layout.row.gold,0);
  for (const c of layout.cores) {
    assert.ok(c.used<=c.core.supply && c.gems.length<=4);
    assert.equal(c.sum,c.gems.reduce((n,g)=>n+g.points,0));
  }
  const all=[...layout.cores.flatMap(c=>c.gems),...layout.spare];
  assert.equal(all.length,24+bag.length);
});

test("최소 포인트를 지키고, 지킬 수 없으면 결과 없음",()=>{
  const p=support(), keep=layoutSetup(p,bag,[],{"질서의 별":19})!;
  const layout=applyLayout(p,keep,solveGrid(keep.input)!)!;
  assert.ok(layout.cores[2].core.point>=19);
  const all=Object.fromEntries(names.map(n=>[n.split(" 코어")[0],20]));
  assert.equal(solveGrid(layoutSetup(p,[],[],all)!.input),null);
});

test("장착을 풀고 읽은 목록은 장착 젬과 두 번 세지 않음",()=>{
  const p=support(), worn=equippedGems(p), order=worn.filter(g=>g.family===0).map((g,i)=>({...g,id:"s"+i}));
  const owned=[...order,...bag], held=holdsWorn(p,owned);
  assert.deepEqual(held,[true,false]);
  assert.deepEqual(layoutSetup(p,owned,[],{},held)!.pools.map(l=>l.length),[12+2,12+3]);
  assert.deepEqual(holdsWorn(p,bag),[false,false]);
});

test("재배치 뒤의 가공안은 두 효과를 함께 계획에 반영",()=>{
  const p=support(), setup=layoutSetup(p,bag,[],{})!, layout=applyLayout(p,setup,solveGrid(setup.input)!)!;
  const cut:Comparison={...layout.row!,name:"시험",gold:50000,value:50000,gridSwap:{ratio:1.002,grade:"영웅",goal:18,slot:0,pheons:12}};
  const both=stackCut(p,layout,cut)!;
  assert.ok(Math.abs(both.gridSwap!.ratio-layout.row!.gridSwap!.ratio*1.002)<1e-12);
  assert.ok(both.gain>layout.gain);
  assert.deepEqual([both.gold,both.gridSwap!.pheons,both.gridSwap!.layout],[50000,12,true]);
});

test("게임에 나올 수 없는 젬은 거름",()=>{
  const ok=spare(1,0,3,5,5,5);
  assert.ok(validGem(ok));
  for (const bad of [{...ok,will:8},{...ok,will:2},{...ok,points:6},{...ok,type:3},{...ok,effects:ok.effects.slice(1)},
    {...ok,effects:[ok.effects[0],ok.effects[0]]},{...ok,effects:[ok.effects[0],{name:"보스 피해",level:3}]},
    {...ok,effects:[ok.effects[0],{name:"아군 피해 강화",level:0}]}]) assert.equal(validGem(bad),false);
});
