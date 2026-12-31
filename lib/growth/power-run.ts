import { allCuts } from "./thresholds";

/** The last score there is. The run ends here. */
export const lastCut = allCuts[allCuts.length - 1].cut;

/** Where the run stands, from 0 to 1 of its time. Slow over the crowded low scores, and still at full speed when it hits the end. */
export const runAt = (t: number) => t ** 1.9;
/** Quick away, then easing into the place where the character stands. */
export const landAt = (t: number) => 1 - (1 - t) ** 3.2;
/** Back to the start. */
export const rewindAt = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;

/** How long the run to a combat power takes. A longer way takes longer, within limits. */
export const landTime = (way: number) => Math.min(2400, Math.max(1300, 1000 + way * .22));

/** Pixels the picture is thrown by the hit after t seconds, dying down. Squared, so it starts hard and ends soft. */
export function shakeAt(t: number, length: number) {
  const left = Math.max(0, 1 - t / length) ** 2;
  return { x: 20 * left * Math.sin(t * 82), y: 8 * left * Math.sin(t * 107 + 1), back: 34 * left * Math.abs(Math.sin(t * 13)) };
}

/** How far the view has moved along the line. It keeps the runner in place and stops at both ends of the line. */
export function viewAt(runner: number, view: number, line: number, anchor: number) {
  return Math.min(Math.max(0, line - view), Math.max(0, runner - view * anchor));
}
