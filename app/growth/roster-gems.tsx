import { useEffect, useMemo, useRef, useState } from "react";
import { LoaderCircle, Users } from "lucide-react";
import { sharedUpgrades } from "@/lib/growth/roster";
import type { Profile, Market } from "@/lib/growth/types";
import { num, power } from "./shared";
import { money } from "./refine-controls";
import f from "./refine.module.css";

export function RosterGems({profile,market,reuse,deepCraft}:{
  profile:Profile;market:Market;reuse:boolean;deepCraft?:boolean;
}) {
  const [members,setMembers]=useState<Profile[]>([]);
  const [progress,setProgress]=useState("");
  const [message,setMessage]=useState("");
  const [count,setCount]=useState<number>();
  const [all,setAll]=useState(false);
  const request=useRef<AbortController | null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  const {profiles,rows}=useMemo(()=>sharedUpgrades(profile,members,market,reuse,deepCraft),
    [profile,members,market,reuse,deepCraft]);
  async function lookup(){
    if (request.current) return;
    const controller=new AbortController();
    request.current=controller;
    const {signal}=controller;
    setMessage(""); setCount(undefined); setProgress("원정대 확인 중");
    try {
      const response=await fetch("/api/growth/roster?name="+encodeURIComponent(profile.name),{signal});
      if (!response.ok) throw new Error();
      const {names}=await response.json() as {names:string[]};
      const found:Profile[]=[];
      // Limit simultaneous armory requests and retain partial results.
      for(let i=0; i<names.length; i+=2) {
        setProgress("장착 정보 확인 "+i+"/"+names.length);
        await Promise.all(names.slice(i,i+2).map(async name=>{
          try {
            const res=await fetch("/api/growth?name="+encodeURIComponent(name)+"&profileOnly=1",{signal});
            if (res.ok) found.push((await res.json() as {profile:Profile}).profile);
          } catch { /* Count unsuccessful lookups separately below. */ }
        }));
        if(signal.aborted) return;
      }
      setMembers(found);setCount(names.length+1);
    } catch {
      if(!signal.aborted) setMessage("원정대 조회에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      if(!signal.aborted) setProgress("");
      request.current=null;
    }
  }
  const visible=rows.filter((r,i)=>all || rows.findIndex(a=>a.index===r.index)===i);
  return <div className={f.roster}>
    <button type="button" onClick={lookup} disabled={!!progress}>
      {progress ? <LoaderCircle size={16}/> : <Users size={16}/>}{progress || (count ? "원정대 다시 조회" : "원정대 합산 효율 비교")}
    </button>
    {message && <p role="alert">{message}</p>}
    {count!==undefined && <>
      <p>{profile.server} · 1700 이상 {count}명 중 {profiles.length}명 반영
        {count>profiles.length && " · 조회 실패 또는 장착 정보 불일치 "+(count-profiles.length)+"명 제외"}</p>
      <p>원정대 슬롯 하나를 바꿀 때의 전투력 상승 합계입니다. 해당 슬롯을 쓰지 않는 캐릭터와 귀속 보석은 제외합니다.</p>
      <label><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/>모든 목표 레벨</label>
      {visible.length===0 ? <p>성장 가능한 공유 보석이 없습니다.</p> : <div className={f.rosterList}>
        <div><b>공유 슬롯</b><b>합산 상승</b><b>한 번 지출</b><b>1당 골드</b></div>
        {visible.map(r=><details key={r.index+":"+r.to}>
          <summary><span>#{r.index+1} · {r.from} → {r.to}</span><b>+{power(r.gain)}</b>
            <span>{money(r.cost.gold)}</span><span>{Number.isFinite(r.efficiency)?num(r.efficiency):"-"}</span></summary>
          <p>{r.cost.detail}</p>
          <p>{r.users.map(u=>u.name+" +"+power(u.gain)).join(" · ")}</p>
        </details>)}
      </div>}
    </>}
  </div>;
}
