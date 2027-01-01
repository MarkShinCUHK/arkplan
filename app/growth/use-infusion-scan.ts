import { useCallback, useEffect, useRef, useState } from "react";
import type { InfusionReading } from "@/lib/growth/infusion-vision";
import type { InfusionScanRequest, InfusionScanUpdate } from "@/lib/growth/infusion-scan.worker";
import ScanWorker from "@/lib/growth/infusion-scan.worker?worker";

export type InfusionScan = {
  mode: "idle" | "opening" | "live" | "picture";
  /** The panel is on the shared screen. */
  found?: boolean;
  /** Lines that something covers. */
  hidden?: number[];
  message?: string;
};
type TrackReader = new (init: { track: MediaStreamTrack; maxBufferSize?: number }) => { readable: ReadableStream<VideoFrame> };

/** Reads the infusion panel from a shared screen or a picture. Nothing leaves the browser. */
export function useInfusionScan(onReading: (reading: InfusionReading, live: boolean) => void) {
  const [scan, setScan] = useState<InfusionScan>({ mode: "idle" });
  const worker = useRef<Worker>(undefined), stream = useRef<MediaStream>(undefined), video = useRef<HTMLVideoElement>(undefined);
  const session = useRef(0), busy = useRef(false), report = useRef(onReading);
  useEffect(() => { report.current = onReading; });

  const close = useCallback(() => {
    session.current++;
    busy.current = false;
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = undefined;
    if (video.current) video.current.srcObject = null;
    video.current = undefined;
    worker.current?.terminate();
    worker.current = undefined;
  }, []);
  useEffect(() => close, [close]);
  const stop = useCallback((message?: string) => { close(); setScan({ mode: "idle", message }); }, [close]);

  /** For browsers that cannot hand the stream itself to the worker. */
  const frame = useCallback(async () => {
    const source = video.current;
    while (source && !source.videoWidth) {
      await new Promise(next => window.setTimeout(next, 200));
      if (video.current !== source) return;
    }
    if (!source) return;
    const image = await createImageBitmap(source);
    if (video.current !== source) { image.close(); return; }
    worker.current?.postMessage({ kind: "frame", image } satisfies InfusionScanRequest, [image]);
  }, []);

  const open = useCallback(() => {
    const made = new ScanWorker(), failed = () => { if (made === worker.current) stop("화면을 읽지 못했어요. 다시 공유하거나 스크린샷을 올려 주세요."); };
    made.onmessage = ({ data }: MessageEvent<InfusionScanUpdate>) => {
      if (made !== worker.current) return;
      if (data.failed) { failed(); return; }
      if (data.ready) { void frame().catch(failed); return; }
      if (data.still) {
        const lost = !data.found ? "사진에서 마력 주입 화면을 찾지 못했어요. 옵션 세 줄과 양옆 동그란 버튼이 모두 보이게 찍어 주세요."
          : data.hidden?.length ? data.hidden.map(i => i + 1).join("·") + "번째 줄을 읽지 못했어요. 직접 골라 주세요." : undefined;
        if (data.reading) report.current(data.reading, false);
        stop(lost);
        return;
      }
      setScan({ mode: "live", found: data.found, hidden: data.hidden });
      if (data.reading) report.current(data.reading, true);
    };
    made.onerror = made.onmessageerror = failed;
    return worker.current = made;
  }, [frame, stop]);

  const share = useCallback(async () => {
    if (busy.current) return;
    close();
    const id = session.current;
    busy.current = true;
    setScan({ mode: "opening" });
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 10 } }, audio: false, selfBrowserSurface: "exclude" } as DisplayMediaStreamOptions);
    } catch (err) {
      if (session.current === id) stop(err instanceof DOMException && err.name === "NotAllowedError" ? "화면 공유를 취소했어요." : "이 브라우저에서는 화면을 공유할 수 없어요.");
      return;
    }
    if (session.current !== id) { media.getTracks().forEach(t => t.stop()); return; }
    stream.current = media;
    try {
      const reader = open(), [track] = media.getVideoTracks();
      track.addEventListener("ended", () => { if (stream.current === media) stop(); }, { once: true });
      setScan({ mode: "live" });
      const Reader = (window as { MediaStreamTrackProcessor?: TrackReader }).MediaStreamTrackProcessor;
      if (Reader) {
        try {
          const { readable } = new Reader({ track, maxBufferSize: 1 });
          reader.postMessage({ kind: "stream", stream: readable } satisfies InfusionScanRequest, [readable]);
          return;
        } catch { /* Some browsers expose the processor but cannot transfer streams. */ }
      }
      const player = document.createElement("video");
      player.muted = true;
      player.srcObject = media;
      video.current = player;
      await player.play();
      if (stream.current === media) await frame();
    } catch { if (session.current === id) stop("화면을 읽지 못했어요. 다시 공유하거나 스크린샷을 올려 주세요."); }
  }, [close, frame, open, stop]);

  const picture = useCallback(async (file: File) => {
    if (busy.current) return;
    const id = session.current;
    busy.current = true;
    setScan({ mode: "picture" });
    try {
      const image = await createImageBitmap(file);
      if (session.current !== id) { image.close(); return; }
      open().postMessage({ kind: "still", image } satisfies InfusionScanRequest, [image]);
    } catch { if (session.current === id) stop("열 수 없는 사진이에요."); }
  }, [open, stop]);

  return { scan, share, stop, picture };
}
