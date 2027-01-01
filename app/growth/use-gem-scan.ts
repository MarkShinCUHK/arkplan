import { useCallback, useEffect, useRef, useState } from "react";
import type { OwnedGem } from "@/lib/growth/grid-layout";
import { scanReplacement } from "@/lib/growth/gem-vision";
import type { ScanRequest, ScanUpdate } from "@/lib/growth/gem-scan.worker";
import ScanWorker from "@/lib/growth/gem-scan.worker?worker";

type Mode = "idle" | "opening" | "live" | "pictures" | "review";
export type ScanView = { mode:Mode; update?:ScanUpdate; message:string };
type TrackReader = new (init:{track:MediaStreamTrack; maxBufferSize?:number}) => { readable:ReadableStream<VideoFrame> };

export const canShare = () => typeof navigator!=="undefined" && !!navigator.mediaDevices?.getDisplayMedia;

/** Reads gems from a shared screen or pictures. Nothing leaves the browser. */
export function useGemScan(gems:OwnedGem[], save:(gems:OwnedGem[])=>void) {
  const [view,setView]=useState<ScanView>({mode:"idle",message:""});
  const worker=useRef<Worker>(undefined), stream=useRef<MediaStream>(undefined), video=useRef<HTMLVideoElement>(undefined);
  const latest=useRef<ScanUpdate>(undefined), waiting=useRef(0), missed=useRef(0), partly=useRef(0);
  const timeout=useRef<number>(undefined), session=useRef(0), busy=useRef(false);
  const current=useRef({gems,save}), written=useRef<OwnedGem[]>(undefined);
  useEffect(()=>{ current.current={gems,save}; });

  const store=useCallback((update?:ScanUpdate)=>{
    if (!update) return false;
    const {gems,save}=current.current;
    const next=scanReplacement(gems,update.parts);
    if (!next) return false;
    written.current=next;
    save(next);
    return true;
  },[]);

  const close=useCallback(()=>{
    session.current++;
    window.clearTimeout(timeout.current);
    busy.current=false;
    waiting.current=0;
    stream.current?.getTracks().forEach(t=>t.stop());
    stream.current=undefined;
    if (video.current) video.current.srcObject=null;
    video.current=undefined;
    worker.current?.terminate();
    worker.current=undefined;
    written.current=undefined;
  },[]);
  useEffect(()=>close,[close]);

  const fail=useCallback(()=>{
    close();
    setView({mode:"idle",message:"젬 화면을 읽지 못했습니다. 기존 목록은 그대로입니다. 다시 공유하거나 스크린샷을 올려 주세요."});
  },[close]);

  const finish=useCallback(()=>{
    if (!stream.current) return;
    close();
    const update=latest.current;
    if (update?.parts.some(list=>list.some(part=>part.length))) {
      setView({mode:"review",update,message:""});
    } else setView({mode:"idle",message:"읽은 젬이 없습니다. 게임에서 아크 그리드의 젬 탭이 보이는지 확인해 주세요."});
  },[close]);

  function review(accept:boolean) {
    if (view.mode!=="review") return;
    if (accept) store(view.update);
    // The next picture must start from the confirmed list in a new worker.
    written.current=undefined;
    setView({mode:"idle",message:""});
  }

  const frame=useCallback(async()=>{
    const source=video.current;
    if (!source || !stream.current) return;
    while (!source.videoWidth) {
      await new Promise(next=>window.setTimeout(next,200));
      if (video.current!==source) return;
    }
    try {
      const image=await createImageBitmap(source);
      if (video.current!==source) { image.close(); return; }
      worker.current?.postMessage({kind:"frame",image} satisfies ScanRequest,[image]);
    } catch { if (video.current===source) fail(); }
  },[fail]);

  const open=useCallback(()=>{
    if (worker.current) return worker.current;
    const made=new ScanWorker();
    made.onmessage=(event:MessageEvent<ScanUpdate>)=>{
      if (made!==worker.current) return;
      const update=event.data;
      if (update.failed) { fail(); return; }
      window.clearTimeout(timeout.current);
      if (update.ready) { void frame(); return; }
      latest.current=update;
      if (!update.still) {
        if (stream.current) setView({mode:"live",update,message:""});
        return;
      }
      if (!update.found) missed.current++;
      partly.current+=update.unsure;
      if (--waiting.current>0) return;
      busy.current=false;
      store(update);
      setView({mode:"idle",update:{...update,unsure:partly.current},message:missed.current ?
        "사진 "+missed.current+"장에서 젬 목록을 찾지 못했습니다. 화면을 자르거나 줄이지 않은 원본 스크린샷을 써 주세요." : ""});
    };
    made.onerror=made.onmessageerror=()=>{ if (worker.current===made) fail(); };
    worker.current=made;
    return made;
  },[frame,store,fail]);

  const share=useCallback(async()=>{
    if (busy.current || view.mode!=="idle") return;
    close();
    const id=session.current;
    busy.current=true;
    setView({mode:"opening",message:"공유할 게임 화면을 선택해 주세요."});
    let media:MediaStream;
    try {
      media=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:12}},audio:false,
        selfBrowserSurface:"exclude"} as DisplayMediaStreamOptions);
    } catch (err) {
      if (session.current!==id) return;
      busy.current=false;
      const denied=err instanceof DOMException && err.name==="NotAllowedError";
      setView({mode:"idle",message:denied ? "화면 공유를 취소했습니다." : "이 브라우저에서 화면을 공유하지 못했습니다."});
      return;
    }
    if (session.current!==id) { media.getTracks().forEach(t=>t.stop()); return; }
    stream.current=media;
    latest.current=undefined;
    try {
      const reader=open(), [track]=media.getVideoTracks();
      track.addEventListener("ended",()=>{ if (stream.current===media) finish(); },{once:true});
      timeout.current=window.setTimeout(()=>{ if (stream.current===media) fail(); },15000);
      setView({mode:"live",message:""});
      const Reader=(window as {MediaStreamTrackProcessor?:TrackReader}).MediaStreamTrackProcessor;
      if (Reader) {
        try {
          const {readable}=new Reader({track,maxBufferSize:1});
          reader.postMessage({kind:"stream",stream:readable} satisfies ScanRequest,[readable]);
          return;
        } catch { /* Some browsers expose the processor but cannot transfer streams. */ }
      }
      const player=document.createElement("video");
      player.muted=true;
      player.srcObject=media;
      video.current=player;
      await player.play();
      if (stream.current===media) void frame();
    } catch { if (session.current===id) fail(); }
  },[close,fail,finish,frame,open,view.mode]);

  const pictures=useCallback(async(files:File[])=>{
    if (busy.current || view.mode!=="idle") return;
    const id=session.current;
    busy.current=true;
    setView({mode:"pictures",message:""});
    const images=(await Promise.allSettled(files.map(f=>createImageBitmap(f))))
      .flatMap(r=>r.status==="fulfilled" ? [r.value] : []);
    if (session.current!==id) { images.forEach(image=>image.close()); return; }
    if (!images.length) { busy.current=false; setView({mode:"idle",message:"열 수 있는 사진이 없습니다."}); return; }
    try {
      const reader=open(), {gems}=current.current;
      missed.current=partly.current=0;
      // Continue from the list on screen, including anything edited by hand.
      if (gems!==written.current) {
        const part=(f:0|1)=>[gems.filter(g=>g.family===f)].filter(list=>list.length);
        const parts:ScanUpdate["parts"]=[part(0),part(1)];
        reader.postMessage({kind:"reset",parts} satisfies ScanRequest);
      }
      waiting.current=images.length;
      for (const image of images) reader.postMessage({kind:"still",image} satisfies ScanRequest,[image]);
    } catch { fail(); }
  },[open,fail,view.mode]);

  return {view,share,finish,pictures,review};
}
