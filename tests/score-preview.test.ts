import assert from "node:assert/strict";
import test from "node:test";
import { needsPetChoice, previewScore, projectGrid, projectNaesil, scoreModel, hiddenBonuses, usesRoster, withPetChoice, withRosterEvidence } from "../lib/growth/projection";
import { candidates, estimate } from "../lib/growth/power";
import { powerPlanner, suggest, total } from "../lib/growth/plan";
import { evaluate } from "../lib/growth/cost";
import { normalizeMarket } from "../lib/growth/market";
import { infusionPower } from "../lib/growth/effect-power";
import { polishFactor } from "../lib/growth/polish";
import type { Profile } from "../lib/growth/types";
import { checklist } from "../lib/growth/checklist";
import { evaluateBuild } from "../lib/score/experimental";
import { amplification } from "../lib/growth/gear-values";
import { checkRoster } from "../lib/growth/siblings";

// Anonymous pre-change totals. Only the shoulder needs individual base stats.
function support(): Profile {
  const ids=[0,1,2,3,4,5,6,7,8,9,10,26,34,35,36,37];
  const lines:Record<number,number[][]>={
    6:[[0,3],[0,1],[1,0]], 7:[[1,3],[1,2],[1,1]], 8:[[1,3],[1,2],[1,1]],
    9:[[0,3],[0,1],[1,0]], 10:[[0,3],[0,1],[1,0]], 26:[[3,1],[4,2],[6,0]],
    35:[[0,3],[1,3],[1,2]]
  };
  return {
    role:"support",name:"",server:"",portrait:"",job:"도화가",style:"만개",level:1755,power:5003.36,
    evidence:{rosterLevel:356,health:552559,baseHealth:472286,healthPct:9.34,points:[0,14,16,2]},
    gear:ids.map(id=>({
      id,level:1755,grade:"전설",icon:"",polish:1,refine:0,amplification:id===0?4542:0,
      main:id===5?151081:id===1?1499224:0,attack:id===0?428598:0,extraMain:0,
      vitality:id===1?233492:0,phase:[6,9,10].includes(id)?3:id===35?6:lines[id]?1:0,
      effects:lines[id]?.map(([kind,grade])=>({kind,grade}))
    })),
    gems:[9,9,8,9,8,8,9,8,9,9,8].map((level,id)=>({
      level,id,source:"roster",socket:"피해",icon:"",skill:"",tradable:true
    })),
    engravings:["각성","마나의 흐름","분쇄의 주먹","전문의","구슬동자"].map((name,i)=>({
      name,book:[1,4,4,1,4][i],slot:i<2?7:0
    })),
    grid:{levels:{"아군 피해 강화":32,"낙인력":46},cores:[]},
    combat:{
      characterLevel:70,profileBaseAttackPower:536929,profileAttackPower:544177,avatarMainStatPct:4,
      combatStats:{crit:76,specialization:1475,swiftness:1837,prowess:279},
      orbSpec:{season:4,name:"타오르는 태양의 보주",paradisePower:29085569},
      arkGrid:{
        gemEffects:[{category:"ark_grid",name:"공격력",value:1.35}],
        cores:["해","달","별","신념의 강화","낙인의 흔적","무기"].map((name,i)=>({
          name:i<3?"질서의 "+name+" 코어 : 예시":"혼돈의 별 코어 : "+name,
          grade:i===0||i===4?"고대":"유물",point:[17,18,17,18,17,17][i],isActive:true
        }))
      }
    }
  };
}

test("support shoulder gain uses the new build throughout planning",()=>{
  const p=support(), original=structuredClone(p);
  const row=candidates(p).find(r=>r.id==="polish-5")!;
  assert.equal(estimate(p,[row]).gain,6.29);
  assert.deepEqual(previewScore(p,[row]),{baseline:5003.36,gain:6.29,power:5009.65});
  const quote=evaluate(p,normalizeMarket(),row,false);
  assert.equal(quote.gain,6.29);
  assert.equal(total(p,[quote]).power,5009.65);
  assert.equal(needsPetChoice(p),false);
  assert.equal(withPetChoice(p,"off"),p);
  assert.equal(estimate({...p,evidence:undefined},[row]).gain,6.49);
  assert.deepEqual(p,original);
});

test("no preview when evidence, gems or the starting state are unreliable",()=>{
  const p=support();
  assert.equal(previewScore(p,[])?.gain,0);
  assert.equal(previewScore({...p,gemsIncomplete:true},[]),null);
  assert.equal(previewScore({...p,evidence:undefined},[]),null);
  assert.equal(previewScore({...p,power:3000},[]),null);
  p.gems[0].level=13;
  assert.equal(previewScore(p,[]),null);
});

test("지원되는 서포터의 각인, 예산, 역산, 연마와 마력 주입이 같은 엔진을 쓴다",()=>{
  const p=support(), rows=candidates(p);
  const book=rows.find(r=>r.id==="book-3")!;
  assert.ok(book);
  const a=evaluate(p,normalizeMarket(),book,false,123);
  const b=evaluate(p,normalizeMarket(),rows.find(r=>r.id==="phase-6")!,false,456);
  assert.ok(a.gain>0 && b.gain>0);
  assert.deepEqual(suggest(p,[a,b],[],123),[a]);
  const plan=total(p,[a,b]);
  assert.equal(plan.gain,previewScore(p,[a,b])?.gain);
  assert.equal(powerPlanner(p,[a,b],[])?.cheapest(plan.power)?.length,2);
  assert.equal(powerPlanner(p,[a,b],[])?.cheapest(plan.power+.01),null);
  const roll=infusionPower(p,6)!;
  assert.equal(roll({effects:p.gear[6].effects!,phase:b.to}),b.gain);
  assert.equal(roll({effects:p.gear[6].effects!,phase:b.from}),0);
  assert.ok(polishFactor(p)({name:"성흔",value:15})!>0);
  assert.equal(scoreModel(p)?.before.power,5003.36);
});

test("펫 특성이 사라져도 공격력으로 구분되지 않을 때만 묻고, 재선택은 원본과 공식값을 바꾸지 않는다",()=>{
  const seen=support();
  seen.combat!.combatStats!.swiftness!-=160;
  seen.evidence!.health=Math.round(seen.evidence!.baseHealth*(1+seen.evidence!.healthPct/100));
  // 공식 전투력이 두 해석 중 하나와 맞으면 묻지 않는다.
  assert.equal(needsPetChoice(seen),false);
  assert.equal(scoreModel(seen)?.state.statBonus,160);
  // 펫 없이도 같은 값이 나오는 캐릭터는 해제 상태로 읽는다.
  const model=scoreModel(seen)!;
  const bare={...seen,power:evaluateBuild(model.build,{...model.state,statBonus:0}).power};
  assert.equal(needsPetChoice(bare),false);
  assert.equal(scoreModel(bare)?.state.statBonus,0);
  // 둘 다 0.3% 넘게 벗어나면 추측하지 않고 묻는다.
  const p={...seen,power:seen.power-55};
  assert.equal(needsPetChoice(p),true);
  assert.equal(previewScore(p,[]),null);
  const on=withPetChoice(p,"on"), off=withPetChoice(p,"off");
  assert.equal(scoreModel(on)?.before.power,5003.36);
  assert.equal(scoreModel(off)?.state.statBonus,0);
  assert.equal(scoreModel(on)?.state.statBonus,160);
  assert.equal(estimate(off,[]).power,p.power);
  assert.equal(estimate(on,[]).power,p.power);
  const row=candidates(on).find(r=>r.id==="refine-1")!;
  assert.ok(estimate(on,[row]).gain>estimate(off,[row]).gain);
  assert.equal(needsPetChoice(support()),false);
  assert.equal(needsPetChoice({...p,gemsIncomplete:true}),false);
});

test("서포터 아크 그리드와 내실 비교가 같은 기준 장비에서 시작한다",()=>{
  const p=support(), levels=p.grid!.levels;
  assert.equal(projectGrid(p,4,17,levels,1.35,0,0),0);
  assert.ok(projectGrid(p,4,17,{...levels,낙인력:47},1.35,0,0)!>0);
  assert.equal(projectNaesil(p,{})?.gain,0);
  assert.ok(projectNaesil(p,{mainFlatDelta:500})!.gain>0);
  assert.equal(scoreModel(p)?.before.power,p.power);
});

test("펫 선택은 함께 누락된 카드 도감 특성을 지우지 않는다",()=>{
  const p=support();
  p.combat!.combatStats={crit:32,specialization:1432,swiftness:1632,prowess:228};
  p.evidence!.health=Math.round(p.evidence!.baseHealth*(1+p.evidence!.healthPct/100));
  const resolved=structuredClone(p);
  resolved.gear[1].vitality!+=335;
  assert.equal(needsPetChoice(resolved),false);
  assert.equal(scoreModel(resolved)?.state.statBonus,335);
  assert.equal(needsPetChoice(p),false);
  assert.equal(scoreModel(p)?.state.statBonus,335);
  const unsure={...p,power:p.power-55};
  assert.equal(needsPetChoice(unsure),true);
  assert.equal(scoreModel(withPetChoice(unsure,"off"))?.state.statBonus,175);
  assert.equal(scoreModel(withPetChoice(unsure,"on"))?.state.statBonus,335);
  assert.equal(withRosterEvidence(p,[p,{...p,name:"other",server:"other"}]),p);
});

test("원정대원의 공격력이 한 명으로 정하지 못한 주스탯을 정한다",()=>{
  const member=(name:string,main:number,basic:number,attack:number,power:number)=>{
    const p=support();
    p.name=name; p.gear[1].main!+=main; p.power=power;
    p.combat!.profileBaseAttackPower=basic; p.combat!.profileAttackPower=attack;
    return p;
  };
  const withPower=(p:ReturnType<typeof support>,power:number)=>({...p,power});
  const p=member("하나",16208,539553,546837,5027.15), other=member("둘",90000,551344,558787,5134.02);
  assert.equal(usesRoster(p),true);
  // One display leaves 2493 and 2494 open. The official power picks the one that gives its last digit.
  assert.equal(scoreModel(p)?.state.main,2494);
  assert.equal(scoreModel(p)?.before.power,p.power);
  // Without that figure the sibling is needed.
  const elsewhere=withPower(p,5031), joint=withRosterEvidence(elsewhere,[other]);
  assert.equal(scoreModel(elsewhere)?.state.main,2493);
  assert.equal(scoreModel(joint)?.state.main,2494);
  assert.equal(scoreModel(joint)?.before.power,5027.15);
  // Nothing new to learn keeps the same object, so the page does not recompute.
  assert.equal(withRosterEvidence(joint,[other]),joint);
  // A sibling that logged in after the roster went up a level still belongs to it.
  const later={...other,evidence:{...other.evidence!,rosterLevel:other.evidence!.rosterLevel+1}};
  assert.deepEqual(scoreModel(withRosterEvidence(p,[later]))?.state,scoreModel(joint)?.state);
  assert.equal(withRosterEvidence(p,[]),p);
  // The page itself settles this pet, so knowing that nobody else exists changes nothing.
  assert.equal(withRosterEvidence(p,[],{whole:true}),p);
  assert.equal(usesRoster({...p,gemsIncomplete:true}),false);
  assert.equal(usesRoster({...p,evidence:undefined}),false);
});

test("형제가 없어도 수집품 개수로 숨은 주스탯을 바로잡는다",()=>{
  // Few collections and little vitality: a lower main stat with more attack % gives almost the same display.
  const p=support(), truth={main:2140,baseBp:44,mainPct:1,statBonus:0};
  p.gear[1].vitality!+=185;
  const shown=evaluateBuild(scoreModel(support())!.build,truth);
  p.combat!.profileBaseAttackPower=Math.floor(shown.basic);
  p.combat!.profileAttackPower=Math.floor(shown.basic*1.0135);
  p.power=shown.power;
  // The official power already tells them apart. Without it, only the collections do.
  const found=scoreModel(p)!;
  assert.equal(found.before.power,p.power);
  assert.deepEqual([found.state.baseBp,found.state.mainPct],[44,1]);
  const read=withRosterEvidence(p,[],{whole:true,collectibles:{"이그네아의 징표":3,"기억의 오르골":2,"위대한 미술품":40}});
  const {state,before}=scoreModel(read)!;
  assert.ok(Math.abs(before.power-p.power)<.02);
  assert.deepEqual([state.baseBp,state.mainPct],[44,1]);
  assert.ok(Math.abs(state.main-truth.main)<=5);
});

test("위상만 있고 옵션이 없는 장비는 계산하고, 옵션을 읽지 못한 장비는 계산하지 않는다",()=>{
  const [bare,unread]=[support(),support()];
  for (const p of [bare,unread]) p.gear.find(g=>g.id===37)!.phase=2;
  bare.gear.find(g=>g.id===37)!.bare=true;
  assert.ok(scoreModel(bare));
  assert.equal(scoreModel(unread),null);
});

test("보석을 바꾸기 전 기록으로 확인되면 지금 보석으로 계산하고 공식 기록은 따로 남긴다",()=>{
  const p={...support(),name:"나"}, mate={...support(),name:"형제"};
  const model=scoreModel(p)!, then=model.build.gems.map((g,i)=>i<2 ? {level:g.level+1,basePct:g.basePct+.2} : g);
  const official=evaluateBuild({...model.build,gems:then},model.state).power;
  const read=withRosterEvidence({...p,power:official},[mate]);
  assert.deepEqual(read.recorded,{power:official,changed:["보석"]});
  assert.equal(read.power,model.before.power);
  assert.equal(scoreModel(read)?.before.power,read.power);
  // An unexplained gap is never replaced.
  const odd=withRosterEvidence({...p,power:Math.round(official*1.0013*100)/100},[mate]);
  assert.equal(odd.recorded,undefined);
  // Alone, one record is too little to say which gems were worn.
  assert.equal(withRosterEvidence({...p,power:official},[],{whole:true}).recorded,undefined);
});

test("원정대가 같은 보석을 함께 올린 뒤에는 형제 기록으로 오늘의 동료 보너스를 바로잡는다",()=>{
  // Everyone was recorded with one gem a level lower, and shows AP of that time beside the gems of today.
  const {build,state}=scoreModel(support())!, today={...state,baseBp:state.baseBp+20};
  const before=(b:typeof build)=>({...b,gems:b.gems.map((g,i)=>i===0 ? {level:8,basePct:.8} : g)});
  const drawn=(name:string,weapon=0)=>{
    const p={...support(),name};
    p.gear=p.gear.map(g=>g.id===0 ? {...g,attack:g.attack+weapon} : g);
    const shown=evaluateBuild(before({...build,weapon:build.weapon+weapon}),today);
    p.combat!.profileBaseAttackPower=Math.floor(shown.basic);
    p.combat!.profileAttackPower=Math.floor(shown.basic*1.0135);
    p.power=shown.power;
    return p;
  };
  const p=drawn("나"), read=withRosterEvidence(p,[drawn("둘",9000),drawn("셋",18000)],{whole:true});
  assert.deepEqual(read.recorded,{power:p.power,changed:["보석"]});
  assert.equal(scoreModel(read)?.state.baseBp,today.baseBp);
  assert.equal(read.power,evaluateBuild(build,today).power);
});

test("동료가 없던 때의 기록은 지금 상태로 계산하고, 더 많던 때의 기록은 공식값을 그대로 둔다",()=>{
  const {build,state,before}=scoreModel(support())!, mates=["둘","셋"].map(name=>({...support(),name}));
  const cp=(baseBp:number)=>evaluateBuild(build,{...state,baseBp}).power;
  const read=(power:number)=>withRosterEvidence({...support(),name:"나",power},mates,{whole:true});
  // Basic attack of the companions is 0.44% today. The pet book gives the other 1%.
  assert.equal(state.baseBp,44);
  const older=read(cp(0));
  assert.deepEqual([older.power,older.recorded],[before.power,{power:cp(0),changed:["동료 · 펫"]}]);
  // Companions never leave, so a record with more of them is not an earlier one.
  const more=read(cp(96));
  assert.deepEqual([more.power,more.recorded],[cp(96),undefined]);
});

test("형제와 다른 날 기록된 캐릭터는 공식 전투력까지 맞으면 자기 기록으로 읽는다",()=>{
  const {build,state:now}=scoreModel(support())!, then={...now,main:now.main-90,baseBp:-66,mainPct:0};
  const draw=(name:string,state:typeof now)=>{
    const p={...support(),name}, shown=evaluateBuild(build,state);
    p.combat!.profileBaseAttackPower=Math.floor(shown.basic);
    p.combat!.profileAttackPower=Math.floor(shown.basic*1.0135);
    p.power=shown.power;
    return p;
  };
  const own=draw("나",then), read=withRosterEvidence(own,["둘","셋","넷"].map(name=>draw(name,now)),{whole:true});
  const {state,before}=scoreModel(read)!;
  assert.equal(before.power,own.power);
  assert.deepEqual([state.baseBp,state.mainPct],[-66,0]);
  assert.equal(read.recorded,undefined);
});

test("카드 대표 효과는 공식 전투력이 정확히 맞을 때만 읽고, 낮은 원정대는 그 값으로 계산한다",()=>{
  const p={...support(),name:"나"}, mate={...support(),name:"형제"}, {build,state,before}=scoreModel(p)!;
  const item=(q:Profile)=>checklist(q).find(c=>c.id==="card-effect")!;
  assert.equal(hiddenBonuses(p)?.cards,15);
  assert.equal(item(p).status,"done");
  // The whole roster has the smaller effect.
  const {power}=evaluateBuild(build,{...state,cards:8});
  const read=withRosterEvidence({...p,power},[{...mate,power}]);
  assert.equal(scoreModel(read)?.before.power,power);
  assert.equal(hiddenBonuses(read)?.cards,8);
  assert.equal(read.recorded,undefined);
  assert.equal(item(read).status,"todo");
  assert.match(item(read).left!,/6\.48%/);
  // One sibling at the full effect settles it for everybody.
  assert.notEqual(hiddenBonuses(withRosterEvidence({...p,power},[mate]))?.cards,8);
  // A figure that is only close says nothing about cards.
  const near={...p,power:Math.round(before.power*1.001*100)/100};
  assert.equal(hiddenBonuses(near)?.cards,null);
  assert.equal(item(near).status,"unknown");
});

test("에스더 무기는 엘라 부여 단계별 배율로 계산하고 모르는 단계는 계산하지 않는다",()=>{
  const wear=(ella?:number)=>{
    const p=support();
    p.gear[0]={...p.gear[0],grade:"에스더",ella};
    p.power=Math.round(p.power*({2:1.04,3:1.06,4:1.08}[ella ?? 0] ?? 1)*100)/100;
    return p;
  };
  const factor=(p:Profile)=>scoreModel(p)?.before.factor;
  const plain=factor(support())!;
  for (const [ella,value] of [[2,1.04],[3,1.06],[4,1.08]]) assert.ok(Math.abs(factor(wear(ella))!/plain-value)<1e-9);
  assert.equal(scoreModel(wear(1)),null);
  assert.equal(scoreModel(wear()),null);
});

test("각인이나 아바타를 바꾸기 전 기록은 지금 장비로 다시 계산하고 무엇이 달랐는지 남긴다",()=>{
  const p={...support(),name:"나"}, mate={...support(),name:"형제"}, {build,state,before}=scoreModel(p)!;
  const read=(then:Partial<typeof build>)=>withRosterEvidence({...p,power:evaluateBuild({...build,...then},state).power},[mate]);
  const bare=read({books:[]});
  assert.deepEqual(bare.recorded?.changed,["각인"]);
  assert.equal(bare.power,before.power);
  const dressed=read({avatarPct:build.avatarPct ? 0 : 8});
  assert.deepEqual(dressed.recorded?.changed,["아바타"]);
  assert.equal(scoreModel(dressed)?.before.power,before.power);
});

test("재련하기 전 기록은 재련한 지금 장비로 다시 계산한다",()=>{
  // The fixture keeps every amplification on the weapon. Give it a real weapon at +20 and the rest to the chest.
  const weapon=amplification.weapon[20], worn=(name:string)=>{
    const p={...support(),name}, sum=p.gear[0].amplification;
    p.gear[0]={...p.gear[0],refine:20,amplification:weapon};
    p.gear[2]={...p.gear[2],amplification:sum-weapon};
    return p;
  };
  const p=worn("나"), {build,state,before}=scoreModel(p)!;
  const cp=evaluateBuild({...build,amplification:build.amplification-weapon+amplification.weapon[18]},state).power;
  const read=withRosterEvidence({...p,power:cp},[worn("형제")]);
  assert.deepEqual(read.recorded,{power:cp,changed:["재련"]});
  assert.equal(read.power,before.power);
  // Three refines back is no longer guessed.
  const far=evaluateBuild({...build,amplification:build.amplification-weapon+amplification.weapon[17]},state).power;
  assert.equal(withRosterEvidence({...p,power:far},[worn("형제")]).recorded,undefined);
});

test("새 보주로 막 바꾼 캐릭터의 높은 공식 값은 이전 보주의 기록으로 추정한다",()=>{
  const low={season:4,name:"확산하는 안개의 보주",paradisePower:100000}, base=support();
  const p={...base,name:"나",combat:{...base.combat!,orbSpec:low}} as typeof base, {build,state,before}=scoreModel(p)!;
  const cp=(fixed:number)=>evaluateBuild({...build,fixed},state).power;
  const read=withRosterEvidence({...p,power:cp(140)},[{...p,name:"형제",power:before.power}]);
  assert.deepEqual(read.recorded,{power:cp(140),changed:["보주"],fitted:true});
  assert.equal(read.power,before.power);
  // More than any orb gives is something else, and stays the official figure.
  assert.equal(withRosterEvidence({...p,power:cp(260)},[{...p,name:"형제",power:before.power}]).recorded,undefined);
});

test("특성 표시가 아크 패시브 포인트와 어긋난 화면은 형제의 특성으로 읽고, 공식 전투력이 맞을 때만 쓴다",()=>{
  const mate={...support(),name:"형제"}, stale=(power:number)=>{
    // The stats of another passive setup: 14 points moved from specialization to crit.
    const p={...support(),name:"나",power};
    p.combat!.combatStats={crit:1476,specialization:75,swiftness:1837,prowess:279};
    return p;
  };
  const truth=scoreModel(support())!, p=stale(truth.before.power);
  assert.equal(scoreModel(p),null);
  assert.ok(usesRoster(p));
  const read=withRosterEvidence(p,[mate]);
  assert.equal(scoreModel(read)?.before.power,p.power);
  assert.deepEqual(read.combat?.combatStats,support().combat?.combatStats);
  assert.equal(estimate(read,candidates(read).filter(r=>r.id==="polish-5")).gain,estimate(support(),candidates(support()).filter(r=>r.id==="polish-5")).gain);
  // Anything else on such a page can be old as well.
  const off=stale(truth.before.power*1.02);
  assert.equal(withRosterEvidence(off,[mate]),off);
});

test("화면에 펫 특성이 없으면 160보다 작은 펫도 공식 전투력과 끝자리까지 맞을 때 인정한다",()=>{
  const hidden=()=>{ const p=support(); p.combat!.combatStats={crit:76,specialization:1475,swiftness:1677,prowess:279}; return p; };
  const {build,state}=scoreModel(support())!, stats=build.stats-160;
  const cp=(pet:number)=>evaluateBuild({...build,stats},{...state,statBonus:pet}).power;
  for (const pet of [160,130,70]) {
    const read=withRosterEvidence({...hidden(),name:"나",power:cp(pet)},[{...support(),name:"형제"}]);
    assert.equal(scoreModel(read)?.before.power,cp(pet));
    assert.equal(scoreModel(read)?.state.statBonus,pet);
  }
});

test("공식 전투력과 맞으면 형제를 3명만 읽고, 맞지 않을 때만 1700 미만까지 2명 더 읽는다",async t=>{
  const read:string[]=[], names=["가","나","다","라"], lower=["마","바"];
  t.mock.method(globalThis,"fetch",async (url:string)=>{
    const name=new URL(url,"http://localhost").searchParams.get("name")!;
    if (url.includes("/roster")) return Response.json({names,lower});
    read.push(name);
    return Response.json({profile:{...support(),name}});
  });
  const look=async (p:Profile)=>{ read.length=0; return checkRoster(p,new AbortController().signal); };
  const exact={...support(),name:"나야",power:scoreModel(support())!.before.power};
  await look(exact);
  assert.deepEqual(read,["가","나","다"]);
  const {resolved}=await look({...exact,power:exact.power*1.037});
  assert.deepEqual(read,["가","나","다","라","마"]);
  assert.ok(scoreModel(resolved));
});

test("더 읽은 형제가 실패해도 먼저 읽은 형제로 계산한다",async t=>{
  const failed:string[]=[];
  t.mock.method(globalThis,"fetch",async (url:string)=>{
    const name=new URL(url,"http://localhost").searchParams.get("name")!;
    if (url.includes("/roster")) return Response.json({names:["가","나","다","라"]});
    if (name==="라") { failed.push(name); throw new Error("offline"); }
    return Response.json({profile:{...support(),name}});
  });
  const p={...support(),name:"나야"}, power=scoreModel(p)!.before.power*1.037;
  const {resolved}=await checkRoster({...p,power},new AbortController().signal);
  assert.deepEqual(failed,["라"]);
  assert.ok(scoreModel(resolved));
});

test("형제의 보주가 기록 뒤에 자란 것이 확인되면 내 기록도 작은 보주로 찾는다",()=>{
  // The fixture's power is of a bigger orb. Its state still holds with a new one.
  const power=400_000, {build,state}=scoreModel(support())!, now={...build,fixed:10.8+power*.00000432};
  const cp=(then:Partial<typeof now>={})=>evaluateBuild({...now,...then},state).power;
  const worn=(name:string, recorded:number)=>{
    const p={...support(),name,power:recorded};
    p.combat!.orbSpec={...p.combat!.orbSpec!,paradisePower:power};
    return p;
  };
  const today=worn("나",cp({books:[],fixed:now.fixed-1.4}));
  const read=withRosterEvidence(today,[worn("형제",cp({fixed:now.fixed-.8}))]);
  assert.deepEqual(read.recorded,{power:today.power,changed:["각인","보주"]});
  assert.equal(read.power,cp());
  // A sibling whose record is of today's orb gives no such hint.
  assert.equal(withRosterEvidence(today,[worn("형제",cp())]).recorded,undefined);
});

test("공격력이 표시되지 않은 화면은 형제의 상태로 계산하고, 공식 전투력이 맞을 때만 쓴다",()=>{
  const mate={...support(),name:"형제"}, truth=scoreModel(support())!;
  const blank=(power:number)=>{
    const p={...support(),name:"나",power};
    Object.assign(p.combat!,{profileAttackPower:null,profileBaseAttackPower:null,combatStats:{crit:0,specialization:0,swiftness:0,prowess:0}});
    p.evidence={...p.evidence!,healthPct:0};
    return p;
  };
  const p=blank(truth.before.power);
  assert.equal(scoreModel(p),null);
  assert.ok(usesRoster(p));
  const read=withRosterEvidence(p,[mate]);
  assert.equal(scoreModel(read)?.before.power,p.power);
  assert.equal(estimate(read,candidates(read).filter(r=>r.id==="polish-5")).gain,estimate(support(),candidates(support()).filter(r=>r.id==="polish-5")).gain);
  const off=blank(truth.before.power*1.02);
  assert.equal(withRosterEvidence(off,[mate]),off);
  assert.equal(withRosterEvidence(p,[]),p);
});

test("여러 가지가 바뀌어 옛 기록을 알아볼 수 없어도 형제 둘이 맞으면 지금 장비로 계산한다",()=>{
  const p={...support(),name:"나"}, {before}=scoreModel(p)!, mate=(name:string)=>({...support(),name});
  const old=Math.round(before.power*.8*100)/100, two=[mate("형제"),mate("자매")];
  const read=withRosterEvidence({...p,power:old},two);
  assert.deepEqual([read.power,read.recorded],[before.power,{power:old,changed:["장비"],fitted:true}]);
  assert.equal(scoreModel(read)?.before.power,before.power);
  // One sibling is not enough to settle the bonuses, nor are two whose own figures do not fit.
  assert.equal(withRosterEvidence({...p,power:old},two.slice(1)).recorded,undefined);
  assert.equal(withRosterEvidence({...p,power:old},two.map(m=>({...m,power:old}))).recorded,undefined);
  // Gear that is worth less than the record can be with a sibling for the moment.
  assert.equal(withRosterEvidence({...p,power:Math.round(before.power*1.3*100)/100},two).recorded,undefined);
});

test("형제가 없고 주스탯 펫 책만 산 원정대는 펫이 숨은 화면에서도 공식 전투력으로 상태를 찾는다",()=>{
  // The page lost the pet, its book and the permanent health. AP alone reads as a roster without books.
  const p=support(), {build}=scoreModel(support())!, owned={main:2490,baseBp:-50,mainPct:.4,statBonus:160};
  p.combat!.combatStats!.swiftness!-=160;
  p.evidence!.health=Math.round(p.evidence!.baseHealth*(1+p.evidence!.healthPct/100));
  const bare={...build,stats:build.stats-160}, shown=evaluateBuild(bare,{...owned,mainPct:0,statBonus:0});
  p.combat!.profileBaseAttackPower=Math.floor(shown.basic);
  p.combat!.profileAttackPower=Math.floor(shown.basic*1.0135);
  p.power=evaluateBuild(bare,owned).power;
  const {state,before}=scoreModel(p)!;
  assert.deepEqual([before.power,state.baseBp,state.mainPct,state.statBonus],[p.power,-50,.4,160]);
  // A sibling that is read as well has the last word.
  assert.notEqual(scoreModel(withRosterEvidence(p,[{...support(),name:"형제"}]))?.state.mainPct,.4);
});
