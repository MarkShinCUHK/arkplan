import { strict as assert } from "node:assert";
import { test } from "node:test";
import { actionPool, cuts, outcome, prepareGoal, sampler } from "../lib/growth/grid-roll";
import { asPlan, compareGrid, gridOptions, priced, priceOf } from "../lib/growth/grid-compare";
import { bonus, goalFor, readCore, requirement, swapGain } from "../lib/growth/grid-gems";
import { createMarketReader } from "../lib/growth/official-market";
import { total } from "../lib/growth/plan";
import type { Profile, GridCore, GridGem, Market } from "../lib/growth/types";

const old:GridGem={name:"혼돈의 젬 : 침식",icon:"",will:4,points:4,
  effects:[{name:"공격력",level:2},{name:"추가 피해",level:2}]};
const core:GridCore={name:"혼돈의 해 코어 : 현란한 공격",grade:"유물",point:18,supply:15,isActive:true,
  stages:[10,14,17,18,19,20].map(point=>({point,text:""})),
  slots:[old,{...old,will:3,points:5},{...old,points:5},old]};
const item={grade:"전설",level:1770,icon:"",polish:0,refine:0,phase:0,amplification:0,extraMain:0};
const profile:Profile={name:"검증",job:"데빌헌터",role:"dealer",server:"",portrait:"",style:"",
  gear:[{...item,id:0,attack:110364,main:0},{...item,id:1,attack:0,main:153581}],power:5607.86,level:1770,
  grid:{cores:[core],levels:{공격력:19,"추가 피해":68}},engravings:[],gems:[],
  combat:{arkGrid:{cores:[core],gemEffects:[{name:"공격력",category:"ark_grid",value:1.02},
    {name:"추가 피해",category:"ark_grid",value:5.49}]}}};
const target={core:0,slot:0,type:0,next:true,line:"any",minLevel:0};
const prices={manual:{},pheon:""};
const market:Market={prices:{},updated:null,booksUpdated:null,flagged:[],gridPrices:{"영웅 혼돈의 젬 : 침식":7000}};

test("공식 가중치와 마지막 가공의 미등장 조건",()=>{
  const first=actionPool([1,1,1,1],1,false);
  assert.equal(first.total,8800);
  assert.equal(first.cumulative[0],1165);
  assert.equal(first.actions.includes(4),false);
  assert.deepEqual(actionPool([5,5,5,5],1,true).actions,[4,9,14,19,20,21,24]);
  assert.ok(!actionPool([2,3,4,5],2,false).actions.includes(22));
  assert.ok(!actionPool([2,3,4,5],0,false).actions.includes(23));
});

test("첫 가공부터 성공 가능 · 실패한 젬의 구매비와 가공비도 포함",()=>{
  const all=prepareGoal({efficiency:1,points:1,gain:()=>2});
  const sample=sampler(all,cuts[2])(2000);
  assert.deepEqual([sample.hits,sample.turns,sample.fee],[2000,2000,1800000]);
  assert.equal(outcome({...sample,hits:1000},100).gold,2000);
  assert.equal(outcome(sample,null).gold,null);
  assert.equal(outcome({...sample,hits:0},100).attempts,null);
});

test("화면의 활성 단계 10P가 아닌 장착 젬 합 12P에서 14P까지 계산",()=>{
  const low={...core,point:10,supply:15,slots:[{...old,points:5},old,{...old,points:3},null]};
  const p={...profile,grid:{cores:[low],levels:{}}};
  const r=requirement(p,{...target,slot:3});
  assert.equal(r.r.sum,12);
  assert.deepEqual([r.points,r.efficiency,r.goal],[2,5,14]);
  assert.equal(r.error,"");
  assert.equal(readCore({...low,slots:[null,old,old,old]}).valid,false);
  assert.equal(readCore({...low,supply:10}).valid,false);
  assert.equal(readCore({...low,isActive:false}).valid,false);
  assert.ok(requirement(profile,{...target,slot:1}).error.includes("최대 5P"));
  assert.ok(requirement(profile,{...target,type:2}).error.includes("의지력"));
  assert.ok(!gridOptions(profile,target).some(s=>s.slot===1));
});

test("기존 효과 제거와 코어 단계 상승은 한 번씩, 합산 레벨 내림",()=>{
  assert.equal(bonus("추가 피해",68),5.49);
  assert.equal(bonus("공격력",19),1.02);
  assert.equal(bonus("보스 피해",23),2.49);
  assert.equal(swapGain(profile,target,4,old.effects),0);
  const stage=swapGain(profile,target,5,old.effects);
  assert.equal(stage,8.72);
  assert.ok(swapGain(profile,target,5,[])<0);
  assert.ok(swapGain(profile,target,5,[{name:"추가 피해",level:5}])>stage);
});

test("한 줄과 두 줄, Lv.4/5 및 포인트만 충족의 성공 결과 구분",()=>{
  const accepted=(line:string,minLevel:number,minPower:number)=>{
    const r=goalFor(profile,{...target,line,minLevel,minPower});
    return r.goal!.gains.filter(Number.isFinite).length;
  };
  assert.ok(accepted("any",0,-Infinity)>accepted("any",0,.01));
  assert.ok(accepted("any",4,.01)>accepted("any",5,.01));
  assert.ok(accepted("any",5,.01)>accepted("both",5,.01));
  assert.equal(accepted("보스 피해",4,.01),0);
  assert.equal(accepted("any",0,1000),0);
});

test("등급별 재현성·조건부 순상승·계획 반영·미지원 역할 제외",()=>{
  const run=(p:Profile,minPower:number)=>{
    const iterator=compareGrid(p,[{...target,minPower}],10000);
    let step=iterator.next();
    while (!step.done) step=iterator.next();
    return step.value;
  };
  const all=run(profile,-Infinity);
  assert.ok(all[2].loss>0 && all[2].noGood>0);
  assert.ok(all[2].oneFour>all[2].oneFive && all[2].oneFive>0 && all[2].oneFour+all[2].noGood<=1);
  const positive=run(profile,.01);
  assert.deepEqual(run(profile,.01),positive);
  assert.equal(positive.length,3);
  assert.ok(positive[2].hits>positive[1].hits && positive[1].hits>positive[0].hits);
  assert.equal(positive[2].loss,0);
  assert.equal(positive[2].coreGain.toFixed(2),"8.72");
  const offer=priced(profile,market,prices,positive[2]);
  const plan=asPlan(profile,offer)!;
  assert.equal(total(profile,[plan]).gain.toFixed(2),offer.gain!.toFixed(2));
  assert.equal(total(profile,[plan]).gold,offer.gold);
  assert.equal(asPlan(profile,{...offer,hits:5}),undefined);
  const support={...profile,role:"support" as const,combat:undefined};
  const result=run(support,.01);
  assert.ok(result[2].hits>0 && !result[2].scored);
  assert.equal(asPlan(support,priced(support,market,prices,result[2])),undefined);
});

test("동일 이름 등급별 실시간 가격 분리, 페온과 귀속, 미수신 처리", async()=>{
  const reader=createMarketReader(()=>"test",async(_,init)=>{
    if (!init?.body) return Response.json({Categories:[
      {Code:1,CodeName:"성장 재료",Subs:[{Code:4,CodeName:"아크 그리드 재료"}]},
      {Code:2,CodeName:"각인서"},{Code:3,CodeName:"보석"}]});
    const {CategoryCode,PageNo}=JSON.parse(String(init.body));
    const Name=["","장신구 마력핵","유물 원한 각인서","11레벨 성휘의 보석","혼돈의 젬 : 침식"][CategoryCode];
    return Response.json({PageSize:1,TotalCount:CategoryCode===4?3:1,
      Items:[{Name,Grade:cuts[PageNo-1].grade,CurrentMinPrice:PageNo*10,BundleCount:1}]});
  });
  const m=await reader.getMarket();
  assert.deepEqual([0,1,2].map(i=>priceOf(profile,m,prices,target,i).unit),[10,20,30]);
  assert.equal(priceOf(profile,m,{manual:{},pheon:"500"},target,2).unit,6030);
  assert.equal(priceOf(profile,m,{manual:{"영웅 혼돈의 젬 : 침식":"0"},pheon:"500"},target,2).unit,0);
  assert.equal(priceOf(profile,market,prices,target,0).unit,null);
});
