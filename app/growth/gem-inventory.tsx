import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Check, CircleHelp, ImageUp, MonitorUp, Plus, Trash2, X } from "lucide-react";
import { gemIcon, ownedName, validGem, type OwnedGem } from "@/lib/growth/grid-layout";
import { gemKinds, useful } from "@/lib/growth/grid-roll";
import type { Role } from "@/lib/growth/types";
import { canShare, useGemScan } from "./use-gem-scan";
import s from "./planner.module.css";
import t from "./grid-tab.module.css";

const families = ["질서", "혼돈"] as const;

export function GemFace({gem,size=30}:{gem:Pick<OwnedGem,"family"|"type">;size?:number}) {
  return <Image unoptimized className={t.gemIcon} src={gemIcon(gem)} width={size} height={size} alt=""/>;
}

type Draft = Omit<OwnedGem,"id">;
const fresh = (family:0|1, type:number):Draft => ({family,type,will:gemKinds[type].base-4,points:4,
  effects:gemKinds[type].pool.slice(0,2).map(name=>({name,level:3}))});

function GemForm({add,close,start}:{add:(g:Draft)=>void; close:()=>void; start?:OwnedGem}) {
  const [gem,setGem]=useState<Draft>(start??fresh(0,0));
  const {base,pool}=gemKinds[gem.type];
  function effect(i:number, change:Partial<Draft["effects"][number]>) {
    const effects=gem.effects.map((e,n)=>n===i ? {...e,...change} : e);
    // Choosing the other line's effect swaps the two.
    if (change.name && effects[1-i].name===change.name) effects[1-i]={...effects[1-i],name:gem.effects[i].name};
    setGem({...gem,effects});
  }
  return <form className={t.form} aria-label={start?"젬 수정":"젬 직접 추가"} onSubmit={e=>{e.preventDefault();if (validGem(gem)) add(gem);}}>
    <div className={t.kinds} role="group" aria-label="젬 종류">{families.flatMap((name,f)=>gemKinds.map((k,type)=>
      <button key={name+type} type="button" aria-pressed={gem.family===f && gem.type===type}
        onClick={()=>setGem(type===gem.type ? {...gem,family:f as 0|1} : fresh(f as 0|1,type))}>
        <GemFace gem={{family:f as 0|1,type}} size={24}/>{name} {k.names[f]}</button>))}</div>
    <div className={t.fields}>
      <label>의지력<select value={gem.will} onChange={e=>setGem({...gem,will:+e.target.value})}>
        {[5,4,3,2,1].map(n=><option key={n} value={base-n}>{base-n}</option>)}</select></label>
      <label>포인트<select value={gem.points} onChange={e=>setGem({...gem,points:+e.target.value})}>
        {[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>
      {gem.effects.map((line,i)=><label key={i} className={t.effectField}>효과 {i+1}<span>
        <select aria-label={"효과 "+(i+1)} value={line.name} onChange={e=>effect(i,{name:e.target.value})}>
          {pool.map(name=><option key={name}>{name}</option>)}</select>
        <select aria-label={"효과 "+(i+1)+" 레벨"} value={line.level} onChange={e=>effect(i,{level:+e.target.value})}>
          {[1,2,3,4,5].map(n=><option key={n} value={n}>Lv.{n}</option>)}</select></span></label>)}
    </div>
    <div className={t.formEnd}><button type="button" onClick={close}>닫기</button>
      <button className={s.primary} type="submit"><Check size={15}/>{start?"수정":"목록에 추가"}</button></div>
  </form>;
}

type Props = {
  role:Role; worn:number; gems:OwnedGem[]; save:(gems:OwnedGem[])=>void; active:boolean;
  held:[boolean,boolean];
};
export function GemInventory({role,worn,gems,save,active,held}:Props) {
  const {view,share,finish,pictures,review}=useGemScan(gems,save);
  const [form,setForm]=useState<OwnedGem | "new">();
  const input=useRef<HTMLInputElement>(null);
  const live=view.mode==="live", update=view.update;
  const pending=view.mode==="review", idle=view.mode==="idle";
  const count=(f:number)=>gems.filter(g=>g.family===f).length;
  const reading=update?.parts.map(list=>list.flat().length)??[0,0];
  const broken=families.filter((_,f)=>(update?.parts[f].length??0)>1);

  useEffect(()=>{
    if (!active || !idle || form) return;
    function paste(event:ClipboardEvent) {
      const files=[...(event.clipboardData?.files??[])].filter(f=>f.type.startsWith("image/"));
      if (files.length) { event.preventDefault(); void pictures(files); }
    }
    window.addEventListener("paste",paste);
    return ()=>window.removeEventListener("paste",paste);
  },[active,pictures,idle,form]);

  useEffect(()=>{
    if (!active && live) finish();
  },[active,live,finish]);

  function put(gem:Draft) {
    const old=typeof form==="object" ? form : undefined;
    save(old ? gems.map(g=>g.id===old.id ? {...gem,id:old.id} : g) : [...gems,{...gem,id:"m"+crypto.randomUUID()}]);
    if (old) setForm(undefined);
  }

  return <section className={t.inventory} aria-label="보유 젬">
    <div className={t.head}>
      <div><h3>보유 젬</h3>
        <p>{worn ? "장착 중인 젬 "+worn+"개는 이미 불러왔습니다. 가방에 있는 젬만 더하면 됩니다." : "장착 중인 젬이 없습니다. 가방에 있는 젬을 더해 주세요."}</p></div>
      {idle && !form && <div className={t.actions}>
        {canShare() && <button className={s.primary} onClick={()=>void share()}><MonitorUp size={16}/>화면 공유로 읽기</button>}
        <button className={t.outline} onClick={()=>input.current?.click()}><ImageUp size={16}/>스크린샷</button>
        <button className={t.outline} onClick={()=>setForm("new")}><Plus size={16}/>직접 추가</button>
        <input ref={input} type="file" accept="image/*" multiple hidden aria-label="젬 스크린샷" onChange={e=>{
          const files=[...(e.target.files??[])];
          e.target.value="";
          if (files.length) void pictures(files);
        }}/>
      </div>}
    </div>

    {live && <div className={t.live} role="status">
      <div className={t.liveCount}>{families.map((name,f)=><span key={name}>{name}<b>{reading[f]}</b></span>)}</div>
      <p><b>{!update?.found ? "젬 목록을 찾는 중" : update.unsure ? update.unsure+"줄이 가려져 있음" : broken.length ? broken.join("·")+" 목록 중간이 끊김" : "읽는 중"}</b>
        {!update?.found ? "게임에서 아크 그리드를 열고 오른쪽 위 젬 탭을 눌러 주세요."
          : update.unsure ? "마우스와 안내창을 젬 목록 밖으로 옮겨 주세요."
          : broken.length ? "맨 위로 올린 뒤 몇 줄씩 천천히 내려 주세요."
          : "질서와 혼돈 목록을 각각 맨 아래까지 천천히 내린 뒤 읽기 종료를 누르세요."}</p>
      <button className={s.primary} onClick={finish}><Check size={16}/>읽기 종료</button>
    </div>}
    {view.mode==="pictures" && <p role="status">스크린샷에서 젬을 읽고 있습니다.</p>}
    {pending && <div className={t.live}>
      <p role="status"><b>읽은 목록으로 교체할까요?</b>
        {families.map((name,f)=><span key={name}>{name} {count(f)}개 {reading[f] ? "→ "+reading[f]+"개" : "유지"}{f===0 && " · "}</span>)}
      </p>
      <div className={t.actions}>
        <button className={t.outline} onClick={()=>review(false)}>기존 목록 유지</button>
        <button className={s.primary} onClick={()=>review(true)}><Check size={16}/>새 목록 저장</button>
      </div>
    </div>}
    {!live && view.message && <p className={s.over} role="alert">{view.message}</p>}
    {!live && !!broken.length && <p className={s.over} role="alert">{broken.join("·")} 목록이 중간에 끊겨 일부가 빠지거나 겹칠 수 있습니다. {pending ? "기존 목록을 유지하고 다시 읽어 주세요." : "겹치는 부분의 스크린샷을 추가해 주세요."}</p>}
    {!live && !!update?.unsure && <p className={s.over} role="alert">{update.unsure}줄은 글자가 가려져 읽지 못했습니다. 직접 추가해 주세요.</p>}

    {form && <GemForm key={typeof form==="object" ? form.id : "new"} start={typeof form==="object" ? form : undefined}
      add={put} close={()=>setForm(undefined)}/>}

    {!gems.length ? idle && !form && <ol className={t.steps}>
      <li><b>게임에서 젬 탭 열기</b>아크 그리드의 코어를 눌러 젬 목록을 띄웁니다. 장착을 풀 필요는 없습니다.</li>
      <li><b>게임 창 공유</b>화면 공유를 누르고 로스트아크 창을 고릅니다. 전체 화면이면 테두리 없는 창 모드로 바꿔 주세요.</li>
      <li><b>끝까지 스크롤</b>질서와 혼돈 목록을 천천히 내린 뒤 읽기를 종료하고 수량을 확인해 저장합니다.</li>
    </ol> : <details className={t.owned}>
      <summary>읽은 젬 <b>{gems.length}개</b> <span>질서 {count(0)} · 혼돈 {count(1)}</span></summary>
      <p>게임의 젬 보유 수량과 개수가 다르면 다시 읽어 주세요. 젬을 누르면 고칠 수 있습니다.</p>
      <div className={t.ownedList} inert={!idle}>{gems.map(g=><div key={g.id}>
        <button onClick={()=>setForm(g)} title="수정" aria-label={ownedName(g)+" "+g.points+"P 수정"}><GemFace gem={g} size={26}/>
          <span><b>의지력 {g.will} · {g.points}P</b><small>{g.effects.map(e=><i key={e.name} data-good={useful(role,e.name)}>{e.name} {e.level}</i>)}</small></span></button>
        <button aria-label={ownedName(g)+" "+g.points+"P 삭제"} title="삭제" onClick={()=>save(gems.filter(x=>x!==g))}><X size={14}/></button>
      </div>)}</div>
      <button className={t.quiet} disabled={!idle} onClick={()=>{save([]);setForm(undefined);}}><Trash2 size={14}/>목록 비우기</button>
    </details>}
    {held.some(Boolean) && <p className={t.hint}>{families.filter((_,f)=>held[f]).join("·")} 목록에 장착 중인 젬도 들어 있어 두 번 세지 않았습니다.</p>}
    <details className={t.hintBox}><summary><CircleHelp size={14}/>어떻게 읽나요?</summary>
      <p>화면과 사진은 이 브라우저 안에서만 읽고 서버로 보내지 않습니다. 읽은 목록은 이 기기에만 저장됩니다.</p>
      <p>한국어 게임 화면을 기준으로 하며 1920×1080 이상을 권장합니다. 스크린샷은 붙여넣기로도 올릴 수 있고, 여러 장이면 목록이 4줄 이상 겹치게 찍어 주세요.</p>
    </details>
  </section>;
}
