import { useCallback, useEffect, useRef, useState } from "react";
import type { OwnedGem } from "@/lib/growth/grid-layout";
import type { ScanRequest, ScanUpdate } from "@/lib/growth/gem-scan.worker";
import ScanWorker from "@/lib/growth/gem-scan.worker?worker";

type Mode = "idle" | "live" | "pictures";
export type ScanView = { mode:Mode; update?:ScanUpdate; message:string };
type TrackReader = new (init:{track:MediaStreamTrack; maxBufferSize?:number}) => { readable:ReadableStream<VideoFrame> };

const toOwned = (parts:ScanUpdate["parts"]) => parts.map((list,f)=>
  list.flat().map((g,i):OwnedGem=>({...g,id:"s"+f+"-"+i})));
export const canShare = () => typeof navigator!=="undefined" && !!navigator.mediaDevices?.getDisplayMedia;

/** Reads gems from a shared screen or pictures. Nothing leaves the browser. */
export function useGemScan(gems:OwnedGem[], save:(gems:OwnedGem[])=>void) {
  const [view,setView]=useState<ScanView>({mode:"idle",message:""});
  const worker=useRef<Worker>(undefined), stream=useRef<MediaStream>(undefined), video=useRef<HTMLVideoElement>(undefined);
  const latest=useRef<ScanUpdate>(undefined), waiting=useRef(0), missed=useRef(0), partly=useRef(0);
  const current=useRef({gems,save}), written=useRef<OwnedGem[]>(undefined);
  useEffect(()=>{ current.current={gems,save}; });

  const store=useCallback((update?:ScanUpdate)=>{
    if (!update) return false;
    const read=toOwned(update.parts), {gems,save}=current.current;
    if (!read.some(list=>list.length)) return false;
    // A list that was read replaces the older copy of the same list.
    const next=[0,1].flatMap(f=>read[f].length ? read[f] : gems.filter(g=>g.family===f));
    written.current=next;
    save(next);
    return true;
  },[]);

  const close=useCallback(()=>{
    stream.current?.getTracks().forEach(t=>t.stop());
    stream.current=undefined;
    if (video.current) video.current.srcObject=null;
    video.current=undefined;
    worker.current?.postMessage({kind:"stop"} satisfies ScanRequest);
  },[]);
  useEffect(()=>()=>{ close(); worker.current?.terminate(); worker.current=undefined; },[close]);

  const finish=useCallback(()=>{
    if (!stream.current) return;
    close();
    const saved=store(latest.current);
    setView({mode:"idle",update:latest.current,message:saved ? "" : "읽은 젬이 없습니다. 게임에서 아크 그리드의 젬 탭이 보이는지 확인해 주세요."});
  },[close,store]);

  const frame=useCallback(async()=>{
    const source=video.current;
    if (!source || !stream.current) return;
    while (!source.videoWidth) {
      await new Promise(next=>window.setTimeout(next,200));
      if (video.current!==source) return;
    }
    const image=await createImageBitmap(source);
    worker.current?.postMessage({kind:"frame",image} satisfies ScanRequest,[image]);
  },[]);

  const open=useCallback(()=>{
    if (worker.current) return worker.current;
    const made=new ScanWorker();
    made.onmessage=(event:MessageEvent<ScanUpdate>)=>{
      const update=event.data;
      latest.current=update;
      if (update.ready) { void frame(); return; }
      if (!update.still) {
        if (stream.current) setView({mode:"live",update,message:""});
        return;
      }
      if (!update.found) missed.current++;
      partly.current+=update.unsure;
      if (--waiting.current>0) return;
      store(update);
      setView({mode:"idle",update:{...update,unsure:partly.current},message:missed.current ?
        "사진 "+missed.current+"장에서 젬 목록을 찾지 못했습니다. 화면을 자르거나 줄이지 않은 원본 스크린샷을 써 주세요." : ""});
    };
    made.onerror=()=>{
      waiting.current=0;
      worker.current=undefined;
      made.terminate();
      stream.current?.getTracks().forEach(t=>t.stop());
      stream.current=undefined;
      setView({mode:"idle",message:"젬 읽기를 시작하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요."});
    };
    worker.current=made;
    return made;
  },[frame,store]);

  const share=useCallback(async()=>{
    let media:MediaStream;
    try {
      media=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:12}},audio:false,
        selfBrowserSurface:"exclude"} as DisplayMediaStreamOptions);
    } catch (err) {
      const denied=err instanceof DOMException && err.name==="NotAllowedError";
      setView({mode:"idle",message:denied ? "화면 공유를 취소했습니다." : "이 브라우저에서 화면을 공유하지 못했습니다."});
      return;
    }
    const reader=open(), [track]=media.getVideoTracks();
    stream.current=media;
    latest.current=undefined;
    track.addEventListener("ended",finish);
    reader.postMessage({kind:"reset"} satisfies ScanRequest);
    setView({mode:"live",message:""});
    const Reader=(window as {MediaStreamTrackProcessor?:TrackReader}).MediaStreamTrackProcessor;
    if (Reader) {
      // Keeps reading while the game covers this page.
      const {readable}=new Reader({track,maxBufferSize:1});
      reader.postMessage({kind:"stream",stream:readable} satisfies ScanRequest,[readable]);
      return;
    }
    const player=document.createElement("video");
    player.muted=true;
    player.srcObject=media;
    video.current=player;
    await player.play();
    void frame();
  },[finish,frame,open]);

  const pictures=useCallback(async(files:File[])=>{
    const images=(await Promise.allSettled(files.map(f=>createImageBitmap(f))))
      .flatMap(r=>r.status==="fulfilled" ? [r.value] : []);
    if (!images.length) { setView({mode:"idle",message:"열 수 있는 사진이 없습니다."}); return; }
    const reader=open(), {gems}=current.current;
    if (!waiting.current) { missed.current=0; partly.current=0; }
    // Continue from the list on screen, including anything edited by hand.
    if (!waiting.current && gems!==written.current) {
      const part=(f:0|1)=>[gems.filter(g=>g.family===f)].filter(list=>list.length);
      const parts:ScanUpdate["parts"]=[part(0),part(1)];
      reader.postMessage({kind:"reset",parts} satisfies ScanRequest);
    }
    waiting.current+=images.length;
    setView({mode:"pictures",message:""});
    for (const image of images) reader.postMessage({kind:"still",image} satisfies ScanRequest,[image]);
  },[open]);

  return {view,share,finish,pictures};
}
