import { useEffect, useEffectEvent, useState } from "react";
import { X } from "lucide-react";
import c from "./ads.module.css";

/* The places for ads: both sides of a wide screen (larger ones on the first page), under the page on a narrower one, and the whole screen on the return from another tab.
   Smilegate has to approve ads on a site that uses its API, so the live site shows none. The dev server fills the places with made-up ones; ?ad=off hides them. */
const samples = process.env.NODE_ENV !== "production";

export function useAds() {
  const [on, setOn] = useState(samples);
  useEffect(() => {
    if (!samples || new URLSearchParams(window.location.search).get("ad") !== "off") return;
    // The server cannot know the choice, so the page starts with them.
    const frame = requestAnimationFrame(() => setOn(false));
    return () => cancelAnimationFrame(frame);
  }, []);
  return on;
}

// Called only for a sample, so the build leaves the pictures out.
const arts = () => ({
  game: { title: "신작 모험 RPG", line: "사전예약하면 뽑기권 100장", press: "예약하기", art: <svg viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice">
    <circle cx="106" cy="78" r="20" fill="#ffd9a0" /><path d="M0 112 38 78l26 24 26-32 70 54v36H0Z" fill="#3a0f1e" /><path d="M0 118 30 96l34 18 40-24 56 30v40H0Z" fill="#1c0710" />
  </svg> },
  keys: { title: "기계식 키보드", line: "이번 주말만 39% 할인", press: "구매하기", art: <svg viewBox="0 0 160 160" preserveAspectRatio="xMidYMid meet">
    <rect x="8" y="42" width="144" height="76" rx="8" fill="#0c2340" />{Array.from({ length: 24 }, (_, i) =>
      <rect key={i} x={15 + i % 8 * 16.5} y={50 + Math.floor(i / 8) * 21} width="14" height="17" rx="3" fill={i % 7 === 3 ? "#ffb02e" : "#e8f1ff"} />)}
  </svg> }
});

function Ad({ size, art, only }: { size: `${number}x${number}`; art: "game" | "keys"; only?: "wide" | "desk" | "low" | "phone" | "high" | "mid" | "large" | "small" }) {
  const [width, height] = size.split("x").map(Number), x = arts()[art];
  return <div className={c.ad} data-art={art} data-only={only} data-shape={height > width ? "tall" : height < 120 ? "flat" : "box"} style={{ width, height }}>
    <small><span>광고 예시 </span>{width}×{height}</small>
    <i>{x.art}</i>
    <p><b>{x.title}</b><span>{x.line}</span></p>
    <strong>{x.press}</strong>
  </div>;
}

/** Between the header and the page. Shown where the window leaves room on both sides. */
export const AdSides = () => samples && <div className={c.rail}><Ad size="160x600" art="game" /><Ad size="160x600" art="keys" /></div>;

/** After the page, where the window is too narrow for the sides. On a low window only a small one fits without scrolling.
   Google also puts a 728x90 into 970x90 as it is, so the wide one has the advertisers of both. https://support.google.com/adsense/answer/6191405 */
export const AdBottom = () => samples && <div className={c.row}>
  <Ad size="970x90" art="keys" only="wide" /><Ad size="728x90" art="keys" only="desk" /><Ad size="468x60" art="keys" only="low" /><Ad size="320x100" art="keys" only="phone" />
</div>;

/** The first page holds little, which leaves room for larger ones on both sides and a wide one as its last line. All three stand on the same line.
   Above the large one goes the size with the most advertisers. A window too low for it gets a flatter one. */
export const AdHome = () => samples && <div className={c.first}>
  <AdBottom />
  {(["game", "keys"] as const).map((art, i, { [1 - i]: other }) => <div key={art}>
    <Ad size="300x250" art={other} only="high" /><Ad size="300x200" art={other} only="mid" />
    <Ad size="300x600" art={art} only="large" /><Ad size="160x600" art={art} only="small" />
  </div>)}
</div>;

/** What Google leaves between two full-screen ads unless told otherwise. */
const pause = 10 * 60 * 1000;
let last = -Infinity;

/** The whole screen, on the return from another tab, as Google shows it. Google draws the real one: it closes by the button in it or the back button, not by a press
   beside it, and an ad unit inside a popup of ours is against its policies. https://support.google.com/adsense/answer/16531962 `quiet` is for menus that read the game screen, where going back and forth is the work itself. */
export function AdReturn({ quiet }: { quiet: boolean }) {
  const [open, setOpen] = useState(false);
  const back = useEffectEvent(() => {
    if (document.visibilityState !== "visible" || quiet || performance.now() - last < pause) return;
    last = performance.now();
    setOpen(true);
  });
  const close = useEffectEvent((e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); });
  useEffect(() => {
    const onBack = () => back(), onKey = (e: KeyboardEvent) => close(e);
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("visibilitychange", onBack); window.removeEventListener("keydown", onKey); };
  }, []);
  if (!samples || !open) return null;
  return <div className={c.full} role="dialog" aria-modal="true" aria-label="전면 광고 예시">
    <button type="button" autoFocus onClick={() => setOpen(false)}>닫기<X size={18} /></button>
    <Ad size="336x280" art="game" />
  </div>;
}
