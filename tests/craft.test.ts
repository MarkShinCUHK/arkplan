import { test } from "node:test";
import { strict as assert } from "node:assert";
import { craftOptions, recipes } from "../lib/growth/craft";
import { createMarketReader } from "../lib/growth/official-market";
import { report, fit, groupedFolds, validate } from "../scripts/power-fit.mjs";

const order={item:recipes[0],wanted:10,price:180,stock:0,bundle:900,fee:520};
test("결정 구매는 묶음 단위로, 보유와 무관하게 경제적 가치가 작은 방식을 선택",()=>{
  const a=craftOptions(order),b=craftOptions({...order,stock:120});
  assert.equal(a.best?.value,1600);
  assert.equal(a.best?.cash,2320);
  assert.equal(a.best?.unused,80);
  assert.equal(b.best?.value,1600);
  assert.equal(b.best?.cash,520);
  assert.equal(craftOptions({...order,stock:500,price:160}).best?.runs,0);
  assert.equal(craftOptions({...order,stock:500,bundle:0}).best,null);
});
test("제작 한도와 남는 수량을 포함해 전체 시도 열거와 동일한 방식 선택",()=>{
  for(const item of recipes)for(const wanted of [1,9,11,25,99,123])for(const maxRuns of [0,2,200]){
    const v={...order,item,wanted,price:1190,fee:item.fee,maxRuns};
    const {best}=craftOptions(v);
    const cost=Array.from({length:Math.min(maxRuns,Math.ceil(wanted/10))+1},(_,i)=>
      i*(item.fee+item.crystals*9)+Math.max(0,wanted-i*10)*1190);
    assert.equal(best?.value,Math.min(...cost));
  }
});
test("공식 생활 카테고리의 공백 붙은 품목명과 100개 묶음을 반영",async()=>{
  const reader=createMarketReader(()=>"test",async(_,init)=>{
    if(!init?.body)return Response.json({Categories:[{CodeName:"생활",Code:90000},{CodeName:"성장 재료",Code:50000}]});
    const body=JSON.parse(String(init.body));
    const life=body.CategoryCode===90000;
    if(life)assert.equal(body.ItemName,"생명의 결정");
    return Response.json({PageSize:10,TotalCount:1,Items:[
      {Name:life?"생명의 결정 ":"루멘테르 융화 재료",CurrentMinPrice:life?899:181,BundleCount:life?100:1}
    ]});
  });
  const result=await reader.getCraftMarket();
  assert.equal(result.prices["생명의 결정"],8.99);
  assert.equal(result.prices["루멘테르 융화 재료"],181);
});
test("전투력 검증용 예측에 실측 전투력을 넣지 않는다",()=>{
  const x={amp:0,engraving:0,gems:0,gridGem:0,skill:0,core:0,ancient:0,boost:0,item:Math.log(10)};
  const model=fit([{x,y:100}],"gear");
  const holdout=[{x:{...x,item:Math.log(15)},y:151}];
  assert.equal(model.predict(holdout[0].x),150);
  assert.equal(report(holdout,model).exact,0);
});

test("원정대를 쪼개지 않고 두 역할 모두 한 번씩 미사용 검증군으로 배정",()=>{
  const x={amp:0,engraving:0,gems:0,gridGem:0,skill:0,core:0,ancient:0,boost:0,item:Math.log(10)};
  const rows=Array.from({length:20},(_,group)=>["dealer","dealer","support"].map(role=>({x,y:100,role,group}))).flat();
  const folds=groupedFolds(rows);
  assert.equal(folds.length,5);
  for(const fold of folds) assert.equal(fold.filter((r:{role:string})=>r.role==="support").length,4);
  for(const r of rows) assert.equal(folds.filter(f=>f.some((v:{group:number})=>v.group===r.group)).length,1);
  assert.equal(validate(folds,"dealer","gear",()=>true).test.n,40);
  assert.equal(validate(folds,"support","gear",()=>true).test.exact,20);
});
