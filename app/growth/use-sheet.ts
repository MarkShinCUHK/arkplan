import { useEffect, useRef, useState, type PointerEvent as Press } from "react";
import { flushSync } from "react-dom";

/** Past an end the sheet still gives a little, less and less the further it is pulled. */
const give = (past: number) => Math.sign(past) * Math.abs(past) ** .7;

/** A sheet with two stops: only its bar at the bottom of the screen, or pulled up. It follows the pointer and lands where it is thrown.
 * The sheet and the veil behind it are moved directly, so nothing renders during a drag. */
export function useSheet() {
  const [open, setOpen] = useState(false);
  const sheet = useRef<HTMLElement>(null), veil = useRef<HTMLDivElement>(null);
  const letGo = useRef<(() => void) | null>(null);
  useEffect(() => () => letGo.current?.(), []);

  useEffect(() => {
    if (!open) return;
    // A dialog above the sheet closes first.
    const close = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  function hold(press: Press<HTMLElement>) {
    const panel = sheet.current, target = press.target as Element, bar = press.currentTarget;
    // A second finger does not take the sheet over from the first.
    if (!panel || letGo.current || press.button || target.closest("input")) return;
    const box = panel.getBoundingClientRect(), start = press.clientY, id = press.pointerId;
    const from = box.bottom - window.innerHeight, travel = box.height - parseFloat(getComputedStyle(panel).getPropertyValue("--peek"));
    let last = { y: start, time: press.timeStamp, speed: 0 }, moved = false;

    function move(e: PointerEvent) {
      if (e.pointerId !== id) return;
      if (!moved) {
        if (Math.abs(e.clientY - start) < 5) return;
        moved = true;
        // From here the bar owns the pointer, so a button under it is not pressed at the end.
        bar.setPointerCapture(id);
        panel!.dataset.held = "true";
      }
      last = { y: e.clientY, time: e.timeStamp, speed: (e.clientY - last.y) / Math.max(e.timeStamp - last.time, 8) };
      const y = from + e.clientY - start, kept = y < 0 ? give(y) : y > travel ? travel + give(y - travel) : y;
      panel!.style.transform = `translateY(${kept}px)`;
      if (veil.current) veil.current.style.opacity = String(Math.min(1, Math.max(0, 1 - kept / travel)));
    }
    function land(next: boolean) {
      // The new stop has to be in the page before the hold ends, or the sheet would first go back.
      flushSync(() => setOpen(next));
      delete panel!.dataset.held;
      panel!.style.transform = "";
      if (veil.current) veil.current.style.opacity = "";
    }
    function up(e: PointerEvent) {
      if (e.pointerId !== id) return;
      letGo.current?.();
      // The empty parts of the bar work like its button.
      if (!moved) return target.closest("button, label") ? undefined : setOpen(!open);
      const speed = e.timeStamp - last.time < 50 ? last.speed : 0;
      land(Math.abs(speed) > .11 ? speed < 0 : from + e.clientY - start < travel / 2);
    }
    function cancel(e: PointerEvent) {
      if (e.pointerId !== id) return;
      letGo.current?.();
      if (moved) land(open);
    }
    // On the window, because a quick throw has left the bar before its first move is reported.
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    letGo.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      letGo.current = null;
    };
  }
  return { open, setOpen, sheet, veil, hold };
}
