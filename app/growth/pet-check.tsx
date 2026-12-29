import { useEffect, useMemo, useState } from "react";
import { Check, LoaderCircle, PawPrint } from "lucide-react";
import { needsPetChoice, usesRoster, withPetChoice, withRosterEvidence, type PetChoice } from "@/lib/growth/projection";
import type { Collected, Profile } from "@/lib/growth/types";
import s from "./planner.module.css";

type CheckResult = { source:Profile; resolved:Profile; choice?:PetChoice; collection?:Collected[] };

// One display rounds away the split between main stat and attack %, so siblings are always read.
// Three were as good as the whole roster in every validation sample.
const siblingLimit=3;

async function checkRoster(p:Profile, signal:AbortSignal): Promise<Omit<CheckResult,"source">> {
  const res=await fetch("/api/growth/roster?name="+encodeURIComponent(p.name),{signal});
  if (!res.ok) return {resolved:p};
  const {names,collection}=await res.json() as {names:string[]; collection?:Collected[]};
  const collectibles=collection && Object.fromEntries(collection.map(c=>[c.name,c.count]));
  const results=await Promise.allSettled(names.slice(0,siblingLimit).map(async name=>{
    const response=await fetch("/api/growth?name="+encodeURIComponent(name)+"&profileOnly=1",{signal});
    if (!response.ok) return null;
    return ((await response.json()) as {profile:Profile}).profile;
  }));
  // After a timeout, whichever siblings did arrive still count.
  const siblings=results.flatMap(r=>r.status==="fulfilled" && r.value ? [r.value] : []);
  return {resolved:withRosterEvidence(p,siblings,{whole:siblings.length===names.length,collectibles}),collection};
}

export function usePetCheck(source?:Profile) {
  const [result,setResult]=useState<CheckResult>();
  const check=!!source && usesRoster(source);
  const active=result?.source===source ? result : undefined;
  useEffect(()=>{
    if (!check || !source) return;
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),4500);
    let cancelled=false;
    checkRoster(source,controller.signal).catch(()=>({resolved:source})).then(found=>{
      window.clearTimeout(timeout);
      if (!cancelled) setResult({source,...found});
    });
    return ()=>{ cancelled=true; window.clearTimeout(timeout); controller.abort(); };
  },[check,source]);
  const profile=useMemo(()=>active?.choice ? withPetChoice(active.resolved,active.choice) :
    active?.resolved??source,[source,active]);
  const checking=check && !active;
  const pending=checking && needsPetChoice(source);
  const ask=active && needsPetChoice(active.resolved);
  const prompt=pending ? <div className={s.petCheck} role="status">
    <LoaderCircle size={18} />원정대 정보로 펫 소환 여부를 확인하고 있어요.
  </div> : ask && active ? (
    <section className={s.petCheck} aria-label="펫 소환 확인">
      <PawPrint size={19} aria-hidden="true"/>
      <div>
        <strong>조회할 때 펫을 소환하고 있었나요?</strong>
        <p aria-live="polite">{active.choice==="on" ? "펫 특성 +160을 가정해 계산합니다." :
          active.choice==="off" ? "펫 특성 보너스 없이 계산합니다." :
          "전투정보실에서 구분되지 않아요. 선택 전에는 기존 추정치를 표시합니다."}</p>
      </div>
      <div className={s.segment} role="group" aria-label="조회 당시 펫 상태">
        {(["on","off"] as const).map(choice=>
          <button key={choice} type="button" aria-pressed={active.choice===choice}
            onClick={()=>setResult({...active,choice})}>
            {active.choice===choice && <Check size={15} aria-hidden="true" />}
            {choice==="on" ? "소환 중" : "소환 해제"}
          </button>)}
      </div>
    </section>
  ) : null;
  return {profile,prompt,checking,collection:active?.collection};
}
