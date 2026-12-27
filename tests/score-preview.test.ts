import assert from "node:assert/strict";
import test from "node:test";
import { previewScore } from "../lib/growth/projection";
import { candidates, estimate } from "../lib/growth/power";
import type { Profile } from "../lib/growth/types";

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

test("support shoulder preview is isolated from recommendations",()=>{
  const p=support(), original=structuredClone(p);
  const row=candidates(p).find(r=>r.id==="polish-5")!;
  assert.equal(estimate(p,[row]).gain,6.49);
  assert.deepEqual(previewScore(p,[row]),{baseline:5003.36,gain:6.29,power:5009.65});
  assert.equal(estimate(p,[row]).gain,6.49);
  assert.deepEqual(p,original);
});

test("no preview when evidence, gems or the starting state are unreliable",()=>{
  const p=support();
  assert.equal(previewScore(p,[])?.gain,0);
  assert.equal(previewScore({...p,gemsIncomplete:true},[]),null);
  assert.equal(previewScore({...p,evidence:undefined},[]),null);
  assert.equal(previewScore({...p,power:3000},[]),null);
  p.gems[0].level=6;
  assert.equal(previewScore(p,[]),null);
});
