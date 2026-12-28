import { strict as assert } from "node:assert";
import { test } from "node:test";
import { scoreGrid, solveGrid, type SolverGem, type SolverInput, type SolverPick, type SolverSlot } from "../lib/growth/grid-solve";

function random(seed:number) {
  return ()=>{ seed=(seed*1103515245+12345)&0x7fffffff; return seed/0x7fffffff; };
}
const stage=(point:number,log:number,attack=0)=>({point,log,add:[attack,0,0] as [number,number,number]});
const option=(supply:number,scale:number)=>({supply,stages:[10,14,17,18,19,20].filter(p=>supply>9 || p===10)
  .map((p,i)=>stage(p,scale*(i+1)/100,i>2?20*i:0))});
const axes=[65,97,130].map(num=>({num,den:12,round:false})) as SolverInput["axes"];

/** Every way to split the gems over the slots, within the will supply. */
function best(input:SolverInput) {
  let top=-Infinity;
  const picks:SolverPick[][]=[[],[]];
  function family(f:number) {
    if (f===2) { top=Math.max(top,scoreGrid(input,picks)); return; }
    const {gems,slots}=input.families[f];
    function slot(i:number,left:number[]) {
      if (i===slots.length) { family(f+1); return; }
      for (let mask=0;mask<1<<left.length;mask++) {
        const chosen=left.filter((_,n)=>mask>>n&1);
        if (chosen.length>4) continue;
        const will=chosen.reduce((n,g)=>n+gems[g].will,0), points=chosen.reduce((n,g)=>n+gems[g].points,0);
        slots[i].options.forEach((o,option)=>{
          const reached=o.stages.reduce((n,s)=>s.point<=points?s.point:n,0);
          if (will>o.supply || reached<slots[i].min) return;
          picks[f][i]={option,gems:chosen};
          slot(i+1,left.filter(n=>!chosen.includes(n)));
        });
      }
    }
    slot(0,gems.map((_,n)=>n));
  }
  family(0);
  return top;
}

test("모든 배치를 나열한 최댓값과 일치하고 의지력·중복·최소 포인트를 지킴",()=>{
  const next=random(41), int=(a:number,b:number)=>a+Math.floor(next()*(b-a+1));
  for (let round=0;round<8;round++) {
    const gems=():SolverGem[]=>Array.from({length:5},()=>({will:int(3,5),points:int(3,5),levels:[int(0,5),int(0,5),int(0,5)]}));
    const slots=(min:number):SolverSlot[]=>[{min,options:[option(12,3),option(17,4)]},{min:0,options:[option(15,3)]}];
    const input:SolverInput={axes,families:[{gems:gems(),slots:slots(round%3 ? 0 : 10)},{gems:gems().slice(0,4),slots:slots(0).slice(1)}]};
    const expected=best(input), result=solveGrid(input);
    if (expected===-Infinity) { assert.equal(result,null); continue; }
    assert.ok(result && result.exact);
    assert.ok(Math.abs(result.value-expected)<1e-9,round+": "+result.value+" / "+expected);
    assert.ok(Math.abs(scoreGrid(input,result.picks)-result.value)<1e-9);
    result.picks.forEach((family,f)=>{
      const used=family.flatMap(p=>p.gems);
      assert.equal(new Set(used).size,used.length);
      family.forEach((p,i)=>{
        const slot=input.families[f].slots[i], will=p.gems.reduce((n,g)=>n+input.families[f].gems[g].will,0);
        assert.ok(p.gems.length<=4 && will<=slot.options[p.option].supply);
      });
    });
  }
});

test("같은 전투력이면 지금 장착한 젬을 그대로 둠",()=>{
  const gem:SolverGem={will:4,points:5,levels:[3,0,0]};
  const input:SolverInput={axes,families:[{gems:[gem,gem,gem,gem],slots:[
    {min:0,options:[option(15,3)],current:{option:0,gems:[2,3]}},
    {min:0,options:[option(15,3)],current:{option:0,gems:[0,1]}}]},{gems:[],slots:[]}]};
  const [first,second]=solveGrid(input)!.picks[0];
  assert.deepEqual([[...first.gems].sort(),[...second.gems].sort()],[[2,3],[0,1]]);
});

test("최소 포인트를 채울 수 없으면 결과 없음",()=>{
  const input:SolverInput={axes,families:[{gems:[{will:3,points:5,levels:[0,0,0]}],slots:[{min:10,options:[option(17,3)]}]},{gems:[],slots:[]}]};
  assert.equal(solveGrid(input),null);
});
