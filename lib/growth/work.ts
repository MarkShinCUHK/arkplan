/** A calculation in parts. After each part it reports how much of the whole is done, from 0 to 1. */
export type Work<T> = Generator<number, T>;

/** Does all of it at once. */
export function finish<T>(work: Work<T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** Counts one calculation as a share of a longer one. */
export function* share<T>(work: Work<T>, from: number, to: number): Work<T> {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
    yield from + (to - from) * step.value;
  }
}

const same = (a: unknown, b: unknown) => Object.is(a, b) ||
  (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i])));

/** Remembers the newest answer, so one that was made ahead in parts is not made again when the screen asks for it. */
export function keepLast<A extends unknown[], T>(work: (...args: A) => Work<T>) {
  let last: { args: A; value: T } | undefined;
  function* inParts(...args: A): Work<T> {
    if (last && args.every((x, i) => same(x, last!.args[i]))) return last.value;
    const value = yield* work(...args);
    last = { args, value };
    return value;
  }
  return { inParts, now: (...args: A) => finish(inParts(...args)) };
}

/** Works between frames so the page keeps answering. The percentage never runs ahead of what is done,
 *  and takes at least `least` ms to reach 100 so it can be read. Gives nothing when it was stopped. */
export async function follow(work: Work<unknown>, show: (percent: number) => void, stopped: () => boolean, least = 400) {
  const start = performance.now();
  let done = 0;
  for (;;) {
    const until = performance.now() + 12;
    while (done < 1 && performance.now() < until) {
      const step = work.next();
      done = step.done ? 1 : Math.min(.99, step.value);
    }
    const percent = Math.floor(100 * Math.min(done, least ? (performance.now() - start) / least : 1));
    show(Math.max(1, percent));
    await new Promise(next => setTimeout(next, 16));
    if (stopped()) return false;
    if (percent >= 100) return true;
  }
}
