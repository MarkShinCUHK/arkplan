import { useEffect, useMemo, useRef, useState } from "react";
import { LoaderCircle, Users } from "lucide-react";
import { groupShared, sharedBooks, sharedUpgrades } from "@/lib/growth/roster";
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
  const books=useMemo(()=>sharedBooks(profile,members,market),[profile,members,market]);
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
  const lines=groupShared(rows.filter((r,i)=>all || rows.findIndex(a=>a.index===r.index)===i));
  const reads=books.filter((r,i)=>all || books.findIndex(a=>a.name===r.name)===i);
  return <div className={f.roster}>
    <button type="button" onClick={lookup} disabled={!!progress}>
      {progress ? <LoaderCircle size={16}/> : <Users size={16}/>}{progress || (count ? "원정대 다시 조회" : "원정대 보석·각인서 효율")}
    </button>
    {message && <p role="alert">{message}</p>}
    {count!==undefined && <>
      <p>{profile.server} · 1700 이상 {count}명 중 {profiles.length}명 반영
        {count>profiles.length && " · 조회 실패·보석 정보 불일치 "+(count-profiles.length)+"명 제외"}</p>
      <p>원정대 보석 하나를 올릴 때의 전투력 상승 합계입니다. 그 보석을 안 쓰는 캐릭터와 귀속 보석은 제외합니다.</p>
      <label><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/>모든 목표 레벨</label>
      {lines.length===0 ? <p>올릴 수 있는 공유 보석이 없습니다.</p> : <div className={f.rosterList}>
        <div><b>원정대 보석</b><b>합산 상승</b><b>필요 골드</b><b>1당 골드</b></div>
        {lines.map(r=><details key={r.index+":"+r.to}>
          <summary><span>{r.from} → {r.to}레벨{r.slots>1 && " · "+r.slots+"개"}<small>{r.users.length}명 사용</small></span><b>+{power(r.gain)}</b>
            <span>{money(r.cost.gold)}</span><span>{Number.isFinite(r.efficiency)?num(r.efficiency):"-"}</span></summary>
          <p>{r.cost.detail}</p>
          <p>{r.users.map(u=>u.name+" +"+power(u.gain)).join(" · ")}</p>
        </details>)}
      </div>}
      {reads.length>0 && <>
        <p>유물 각인서는 원정대 전체가 함께 읽은 것으로 적용됩니다. 그 각인을 낀 캐릭터의 상승을 모두 더했습니다.</p>
        <div className={f.rosterList}>
          <div><b>원정대 각인서</b><b>합산 상승</b><b>필요 골드</b><b>1당 골드</b></div>
          {reads.map(r=><details key={r.name+":"+r.to}>
            <summary><span>{r.name} {r.from} → {r.to}단계<small>{r.users.length}명 사용</small></span><b>+{power(r.gain)}</b>
              <span>{money(r.cost.gold)}</span><span>{Number.isFinite(r.efficiency)?num(r.efficiency):"-"}</span></summary>
            <p>{r.cost.detail}</p>
            <p>{r.users.map(u=>u.name+" +"+power(u.gain)).join(" · ")}</p>
          </details>)}
        </div>
      </>}
    </>}
  </div>;
}
