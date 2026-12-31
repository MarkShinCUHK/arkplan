import { allCuts } from "./thresholds";

/** The last score there is. The run catches on it, but the line goes on. */
export const lastCut = allCuts[allCuts.length - 1].cut;

/** Faster and faster until the turn, then braking to a stop. Both halves meet at the same speed. */
const gather = (turn: number, force: number) => (t: number) =>
  t < turn ? turn * (t / turn) ** force : 1 - (1 - turn) * ((1 - t) / (1 - turn)) ** force;

/** Where the run stands, from 0 to 1 of its time. It rolls off, gathers speed all the way and is fastest when it catches. */
export const runAt = (t: number) => .1 * t + .9 * t ** 3.4;
/** Gathers speed too, and brakes late into the place where the character stands. */
export const landAt = gather(.6, 2.6);
/** Back to the start. */
export const rewindAt = gather(.5, 3);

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
