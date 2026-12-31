import { strict as assert } from "node:assert";
import { test } from "node:test";
import { gemName, normalizeMarket } from "../lib/growth/market";
import { createMarketReader } from "../lib/growth/official-market";
import { gemCost } from "../lib/growth/gems";
import { allTargets } from "../lib/growth/cost";
import { candidates } from "../lib/growth/power";
import { total } from "../lib/growth/plan";
import { allocate, stockPlan } from "../lib/growth/resource-plan";
import { attemptRows, initialRefining, supplies, recipe, refineCost, expectedTries, stageAttempts, type Refining } from "../lib/growth/refine";
import type { Market, Profile } from "../lib/growth/types";

const [red,blue,fusion,fire,needle] = supplies;
const market = {...normalizeMarket(),prices:{[red]:57,[blue]:8,[fusion]:183,[fire]:490,[needle]:392}};
const weapon = {index:0,from:0,to:1};
const gear = {icon:"",grade:"전설",level:1770,polish:0,amplification:0,refine:0,
  phase:0,attack:0,main:0,extraMain:0};
type Row = {index:number;from:number;to:number};
function compareStrategies(row:Row, prices:Market, owned:boolean, settings:Refining) {
  const none=refineCost(row,prices,owned,settings,"none");
  const always=refineCost(row,prices,owned,settings,"always");
  const mixed=refineCost(row,prices,owned,settings);
  return {none,always,mixed,best:mixed.goods[2].amount===0?none:mixed};
}
const p:Profile = {name:"테스트",power:4500,level:1770,role:"dealer",portrait:"",job:"",style:"",server:"",
  gear:[{...gear,id:0,attack:100000},{...gear,id:1,main:100000},{...gear,id:36,main:100000}],
  engravings:[],gems:[{id:0,level:10,skill:"테스트",icon:"",tradable:true,source:"roster",socket:"피해"}]};

test("일반 및 완갑의 단계별 추가 재료와 기본 성공률",()=>{
  assert.equal(recipe(0,9).boost,20);
  assert.equal(recipe(0,10).boost,25);
  assert.equal(recipe(34,5).boost,40);
  assert.equal(recipe(34,10).chance,10);
  assert.equal(recipe(34,15).boost,50);
  assert.equal(recipe(36,24).aid,needle);
  assert.equal(recipe(34,24).aid,fire);
  for (const index of [0,34,36,1]) {
    for (let from=0;from<25;from++) {
      const cost=compareStrategies({index,from,to:from+1},market,false,initialRefining);
      assert.ok(Math.abs(cost.none.tries-expectedTries(recipe(index,from).chance))<1e-7);
      assert.ok(cost.best.gold!<=cost.none.gold! && cost.best.gold!<=cost.always.gold!);
      assert.equal(stageAttempts({index,from,to:from+1},market,false,initialRefining).always.attempts.at(-1)?.boosted,false);
    }
  }
});

test("보유량과 무관하게 모든 투입 순서를 열거한 최소 기대 총비용과 일치",()=>{
  function exhaustive(energy:number, stone:number, f:number, aid:number, unit:number):number {
    const base=2888+Math.max(0,273-stone)*57+Math.max(0,10-f)*183;
    if (energy>=10000) return base;
    const next = (use:boolean) => exhaustive(energy+(use ? 2790:1395),Math.max(0,stone-273),
      Math.max(0,f-10),Math.max(0,aid-(use?20:0)),unit);
    return base+Math.min(.7*next(false),Math.max(0,20-aid)*unit+.4*next(true));
  }
  for (const energy of [0,3,50,90,100]) for(const unit of [10,500,3000]) for(const stock of [0,7,20,40,300]){
    const cost = refineCost(weapon,market,false,{energy:{0:energy},stock:{[red]:350,[fusion]:23,[fire]:stock},prices:{[fire]:unit}});
    assert.equal(cost.value,Math.round(exhaustive(energy*100,0,0,0,unit)));
    assert.ok(cost.gold!<=cost.value!);
    assert.ok(Math.abs(cost.steps[0].fees+cost.goods.reduce((a,g)=>a+g.cost,0)-cost.steps[0].gold!)<.0001);
  }
});

test("장기백에는 추가 재료 없이 한 번, 다음 단계 장인의 기운 초기화",()=>{
  const options={...initialRefining,energy:{0:100}};
  const x=refineCost(weapon,market,false,options,"always");
  assert.equal(x.tries,1);
  assert.equal(x.goods[2].amount,0);
  assert.equal(x.gold,2888+273*57+10*183);
  assert.ok(refineCost({...weapon,to:2},market,false,options).steps[1].tries>1);
});
test("시도별 표의 합계가 단계 비용, 평균 시도, 장기백과 같다",()=>{
  for (const index of [0,34,36]) for (const from of [0,10,15,19,24]) for (const energy of [0,40]) {
    const options={...initialRefining,energy:{[index]:energy},stock:{[red]:900,[fire]:30,[needle]:30}};
    const row={index,from,to:from+1};
    const shown=stageAttempts(row,market,false,options);
    const whole=compareStrategies(row,market,false,options);
    for (const [now,then] of [[shown.none,whole.none],[shown.always,whole.always],[shown.best,whole.mixed]] as const) {
      const sum=(f:(a:typeof now.attempts[number])=>number)=>now.attempts.reduce((n,a)=>n+f(a),0);
      assert.equal(now.attempts.length,then.guaranteed);
      assert.ok(Math.abs(sum(a=>a.reach)-then.tries)<1e-7);
      assert.ok(Math.abs(sum(a=>a.reach*a.cost)-now.gold!)<1e-3);
      assert.ok(Math.abs(sum(a=>a.cost)-now.ceiling)<1e-3);
      assert.equal(now.attempts[0].energy,energy);
      assert.deepEqual([now.attempts.at(-1)!.chance,now.attempts.at(-1)!.energy,now.attempts.at(-1)!.done],[100,100,100]);
    }
  }
});

test("시도가 많으면 같은 방식의 이웃 시도만 묶고 빠지는 시도가 없다",()=>{
  for (const from of [0,13,19,24]) {
    const {best,none}=stageAttempts({index:0,from,to:from+1},market,false,initialRefining);
    for (const {attempts} of [best,none]) for (const limit of [14,28]) {
      const rows=attemptRows(attempts,limit);
      assert.ok(rows.length<=limit);
      let next=1;
      for (const r of rows) {
        assert.equal(r.start,next);
        next=r.end+1;
        assert.ok(attempts.slice(r.start-1,r.end).every(a=>a.boosted===r.boosted && a.chance===r.chance));
        assert.equal(r.done,attempts[r.end-1].done);
      }
      assert.equal(next,attempts.length+1);
      assert.ok(Math.abs(rows.reduce((n,r)=>n+r.cost,0)-attempts.reduce((n,a)=>n+a.cost,0))<1e-3);
    }
  }
});

test("시세를 모르는 불씨는 보유해도 자동 투입하지 않는다",()=>{
  const settings={...initialRefining,stock:{[fire]:20}};
  const result=compareStrategies(weapon,normalizeMarket(),true,settings);
  assert.equal(result.always.gold,null);
  assert.equal(result.best.goods[2].amount,0);
  assert.equal(result.best.goods[2].buy,0);
  assert.equal(result.best.value,null);
  assert.equal(result.best.gold, result.none.gold);
  assert.equal(result.best.remaining[fire],20);
  assert.equal(refineCost(weapon,normalizeMarket(),false,settings).gold,null);
});

test("보유분은 투입 순서나 1당 비용이 아닌 추가 지출만 바꾼다",()=>{
  for (const index of [0,1,34,36]) {
    const target={index,from:0,to:25};
    const base=refineCost(target,market,false);
    for(const n of [1,100,10000000]) {
      const stock=Object.fromEntries(supplies.map(k=>[k,n]));
      const updated=refineCost(target,market,false,{...initialRefining,stock});
      assert.deepEqual(updated.steps.map(s=>s.goods.map(g=>g.amount)),base.steps.map(s=>s.goods.map(g=>g.amount)));
      assert.equal(updated.value,base.value);
      assert.ok(updated.gold! < base.gold!);
      for (const g of updated.goods) assert.ok(g.amount-g.buy<=n+1e-6);
    }
  }
  const item=candidates(p).find(r=>r.kind==="refine")!;
  const normal=allTargets(p,market,item,false), owned=allTargets(p,market,item,true);
  assert.deepEqual(normal.map(r=>r.efficiency),owned.map(r=>r.efficiency));
  assert.ok(owned[0].gold!<normal[0].gold!);
});

test("값비싼 바늘을 보유해도 첫 단계에 낭비하지 않고 이후 단계에 사용한다",()=>{
  const settings={...initialRefining,stock:{[needle]:100},prices:{[needle]:400}};
  const cost=refineCost({index:36,from:0,to:15},market,false,settings);
  assert.equal(cost.steps[0].goods[2].amount,0);
  assert.ok(cost.steps.slice(1).some(s=>s.goods[2].amount>0));
});

test("두 부위에 같은 수호석, 융화 재료를 적용하지 않고 예산과 목표 달성을 다시 확인",()=>{
  const settings={...initialRefining,stock:{[blue]:254,[fusion]:2},energy:{1:100,36:100}};
  const opts=candidates(p).filter(r=>r.kind==="refine" && r.index!==0)
    .flatMap(r=>allTargets(p,market,r,false,{},settings));
  const picks=opts.filter(r=>r.to===1);
  const {rows}=allocate(p,market,picks,false,settings);
  const expected=1747*2+254*8+2*183;
  assert.equal(total(p,rows).gold,expected);
  const limited=stockPlan(p,market,opts,[],settings,false,3500,null,true);
  assert.equal(limited.rows.length,1);
  assert.ok(total(p,limited.rows).gold<=3500);
  const inverse=stockPlan(p,market,opts,[],settings,false,Infinity,total(p,rows).power,true);
  assert.equal(total(p,inverse.rows).gold,expected);
  assert.equal(total(p,stockPlan(p,market,opts,picks,settings,false,0,null,false).rows).gold,expected);
});

test("원정대 보석 10레벨 3개, 11레벨 2개 합성 및 기존 1개만 차감",()=>{
  const row={...candidates(p).find(r=>r.kind==="gem")!,to:12};
  const m={...normalizeMarket(),prices:{[gemName(10)]:100,[gemName(11)]:320,[gemName(12)]:700}};
  assert.equal(gemCost(p,m,row,false).gold,600);
  assert.equal(gemCost(p,m,row,true).gold,500);
  assert.equal(gemCost({...p,gems:[{...p.gems[0],tradable:false}]},m,row,true).gold,600);
  m.prices[gemName(12)]=450;
  assert.equal(gemCost(p,m,row,true).consumes,false);
  assert.equal(gemCost(p,normalizeMarket(),row,false).gold,null);
});

test("공식 API 페이지 순회, 중복 요청 합치기, 묶음 단가와 주문서 최저가",async()=>{
  const calls:string[]=[];
  const codes=["성장 재료","각인서","보석","주문서"];
  const groups=[[...supplies,"장신구 마력핵","보구 마력핵"],["유물 원한 각인서"],[gemName(11)],
    ["4등급 목걸이 마력 주입 주문서","4등급 목걸이 마력 주입 주문서"]];
  const reader=createMarketReader(()=>"bearer test",async(url,init)=>{
    assert.equal(new Headers(init?.headers).get("Authorization"),"bearer test");
    assert.ok(String(url).startsWith("https://developer-lostark.game.onstove.com/markets/"));
    calls.push(String(url));
    if (!init?.body) return Response.json({Categories:codes.map((CodeName,Code)=>({CodeName,Code}))});
    const {CategoryCode,PageNo}=JSON.parse(String(init.body));
    const items=groups[CategoryCode];
    return Response.json({Items:[{Name:items[PageNo-1],BundleCount:CategoryCode===0?10:1,CurrentMinPrice:100-PageNo}],
      TotalCount:items.length,PageSize:1});
  });
  const [m,scroll]=await Promise.all([reader.getMarket(),reader.fetchScrolls(),reader.getMarket(false)]);
  assert.equal(m.status,"ready");
  assert.equal(m.prices[red],9.9);
  assert.equal(m.prices[gemName(11)],99);
  assert.equal(scroll.prices["4등급 목걸이 마력 주입 주문서"],98);
  await reader.getMarket();
  assert.equal(calls.length,12);
});

test("공식 API 키 없음 또는 요청 제한 시 외부 시세나 0골드로 대체하지 않는다",async()=>{
  let count=0;
  const noKey=createMarketReader(()=>undefined);
  assert.equal((await noKey.getMarket()).status,"missing-key");
  const limited=createMarketReader(()=>"test",async()=>{count++;return new Response(null,{status:429})});
  assert.equal((await limited.getMarket()).status,"limited");
  assert.deepEqual((await limited.getMarket()).prices,{});
  assert.equal(count,1);
});
