import { strict as assert } from "node:assert";
import { test } from "node:test";
import { candidates } from "../lib/growth/power";
import { firstPolish, polishFactor, polishGroup, polishOdds, polishPool } from "../lib/growth/polish";
import { transmute, transmutePhase } from "../lib/growth/transmute";
import { infusionCost, infusionTime, optionChance, type Effect } from "../lib/growth/infusion";
import { conditionalGain, effectValue, infusionPower } from "../lib/growth/effect-power";
import type { Profile } from "../lib/growth/types";

const near = (a: number,b: number) => assert.ok(Math.abs(a-b) < 1e-8,a+" vs "+b);
const best = {kind:0,grade:4};
const prev = {kind:1,grade:4};
const blank = {kind:4,grade:0};
const raw = [{kind:0,grade:2},blank,blank];
const p: Profile = {
  name:"검증", role:"dealer", job:"", server:"", style:"", portrait:"", level:1800, power:5000,
  engravings:[{name:"원한",slot:0,book:0}], gems:[],
  gear:[{id:6,grade:"고대",level:1800,attack:100000,main:120000,icon:"",polish:1,refine:0,
    extraMain:0,amplification:0,phase:1,effects:[best,prev,blank],effectValues:[.5,.5,4],
    polished:[{name:"무기공격력",value:.3}]}]
};

test("유물 각인서와 슬롯 비법서는 서로 다른 아이콘",()=>{
  const rows = candidates(p);
  assert.ok(rows.find(r=>r.kind==="book")?.icon.endsWith("use_9_25.png"));
  assert.ok(rows.find(r=>r.kind==="slot")?.icon.endsWith("use_15_86.png"));
});

test("장비·보구·장신구의 일반·특수 효과와 버림 규칙",()=>{
  for (const id of [0,34,1,36,35,37,6,26]) {
    for (const line of [1,2,3,4,5]) {
      const pool = polishPool(id,line,false);
      near(pool.reduce((s,r)=>s+r.chance,0),1);
      assert.equal(pool.length,6);
      assert.equal(pool[0].chance,.05);
      if (line !== 3 && line !== 5) assert.equal(pool[0].name,"무기 공격력");
    }
  }
  assert.equal(polishPool(34,3,true)[0].name,"가호");
  assert.equal(polishPool(37,5,true)[0].name,"성흔");
  assert.equal(polishPool(26,3,false)[0].name,"숙련도");
  assert.equal(polishPool(36,3,false)[0].name,"극대화");
  assert.deepEqual(polishPool(6,3,false)[1].values,[.13,.15,.18,.20,.23,.26]);
  assert.equal(polishGroup(37),"보구");
  assert.equal(polishGroup(36),"방어구");
});

test("번뜩임 전환 후 유지되고 개방 1회에는 변환 수수료가 들지 않는다",()=>{
  const first = polishOdds(.05,0,true,false,true,0);
  near(first.first,.0025);
  near(first.within,.0025);
  near(first.stones,38);
  near(first.success,1);
  const flash = polishOdds(.05,0,true,true,false,3);
  near(flash.within,1-.95**3);
  near(flash.stones,20);
  near(polishOdds(.05,1,true,false,false,0).stones,20);
  near(polishOdds(.05,1,true,false,false,0).within,0);
});

test("번뜩임 잠금으로 다른 효과를 얻지 못하는 경우를 반복 시뮬레이션과 대조",()=>{
  const o = polishOdds(.08,1/6,false,false,false,23);
  let n=1,f=0,success=0,draws=0;
  for(let i=1;i<=1000;i++) {
    draws+=n+f;
    success+=n*(.95/6+.05)*.08 + f*.08;
    f=(f+n*.05)*.87;
    n*=.95*(1-.08/6);
    if (i===23) near(o.within,success);
  }
  near(o.stones,draws);
  near(o.success,success);
  assert.ok(o.success<1);
});

test("연마는 기존 줄을 빼고 새 효과로 교체, 미산정 항목을 0으로 간주하지 않는다",()=>{
  const f = polishFactor(p,p.gear[0].polished![0]);
  near(f({name:"무기 공격력",value:.3})!,0);
  assert.ok(f({name:"극대화",value:15})!>0);
  assert.equal(f({name:"숙련도",value:15}),f({name:"극대화",value:15}));
  assert.equal(f({name:"미확인",value:15}),null);
  assert.equal(polishFactor({...p,role:"support"})({name:"가호",value:15}),null);
  const {coverage,knownGain} = firstPolish(p,polishPool(0,3,false));
  near(coverage,.25);
  for (const name of ["최대 마나","최대 생명력","무력화 피해"]) {
    assert.equal(f({name,value:1}),null);
  }
  assert.ok(knownGain>0);
});

test("위상 증가와 미지정 옵션 확률을 포함한 조건부 전투력",()=>{
  const calc=infusionPower(p,6)!;
  assert.equal(calc({phase:1,effects:[prev,blank,best]}),0);
  assert.ok(calc({phase:2,effects:[best,prev,blank]})>0);
  const targets: Effect[]=[best,{kind:7,grade:3}];
  const dist=conditionalGain(calc,1,targets);
  near(dist.chance,optionChance(targets));
  assert.ok(dist.loss>0 && dist.loss<1);
  assert.ok(Number.isFinite(dist.gain));
  near(effectValue(best,5,false,"dealer"),.8);
  near(effectValue(best,5,true,"dealer"),2.4);
  near(effectValue({kind:1,grade:3},6,true,"support"),.64);
  assert.equal(infusionPower({...p,gear:[{...p.gear[0],effects:undefined}]},6),null);
});

test("목표 위상까지 옵션 획득 확률과 보구 주입비",()=>{
  const t=infusionTime(1,2,9700,.5);
  near(t.byPhase,.027*.5+.973*.75);
  near(infusionCost(t,0,1,null,3000).direct!,t.tries*3010);
  near(infusionTime(1,2,9700,.5,true).byPhase,1);
});

test("등급과 종류 중 한 칸만 변성하며 성공 즉시 소모 중단",()=>{
  const x=transmute(raw,[best],3,3,0,null,false,10000);
  assert.deepEqual(x.move,{line:0,field:"grade"});
  near(x.probability,1-.945**3);
  near(x.used,1+.945+.945**2);
  near(x.bought,0);
  const y=transmute([prev,blank,blank],[best],1,1,0,null,false,10000);
  assert.equal(y.move?.field,"kind");
  near(y.probability,.045);
  const z=transmute([best,blank,blank],[best],3,3,0,null,false,10000);
  near(z.probability,1);
  near(z.used,0);
  near(transmute(raw,[best,best],2,3,0,null,false,10000).probability,0);
});

test("구매량 제한, 재주입보다 비싼 제어기와 보유분 우선",()=>{
  const plan=transmute(raw,[best],3,1,2,5000,false,646717);
  near(plan.bought,.945+.945**2);
  near(plan.cost,plan.bought*35*5000/95);
  near(plan.total!,plan.cost+646717*(1-plan.probability));
  const costly=transmute(raw,[best],3,1,2,950000,false,646717);
  near(costly.probability,.055);
  near(costly.cost,0);
  near(transmute(raw,[best],3,0,1,950,true,100000).cost,1000);
  near(transmute(raw,[best],0,10,3,950,false,100000).used,0);
  near(transmutePhase(1,0,3),1-.9935**3);
  near(transmutePhase(1,9900,3),1);
  near(transmutePhase(11,0,3),0);
});
