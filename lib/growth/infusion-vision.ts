// Reads the in-game infusion panel (마력 주입) from a picture of the screen.
//
// The six round reroll buttons always stand in the same two columns, so they
// give both the place and the size of the panel, even in a cut-out picture.
// Text is compared with small samples drawn in the same free fonts the game
// uses (Nanum Gothic and Nanum Barun Gothic), and the grade of a line is the
// colour of its text. All measures are for a 1080 line game window.

import type { Effect } from "./infusion";
import { choose, find, sample, scoreAt, shrink, toGray, type Gray, type Match, type Rect, type Sample } from "./vision";

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
/** Copies the picture, or one area of it given in scaled pixels, at another size. */
export type Grab = (scale: number, area?: Rect) => Pixels;
/** Where the panel is: the size to copy the picture at, and the middle of the top left button there. */
export type Panel = { scale: number; x: number; y: number };
export type InfusionReading = {
  /** The three lines on the drum. A line that cannot be read is null. */
  lines: (Effect | null)[];
  /** Nothing was drawn on this item yet. */
  empty: boolean;
  /** Rerolls left for these lines. */
  left: number | null;
  /** Controllers owned. */
  stock: number | null;
  phase: number | null;
  /** The kind of item, as numbered in parts. */
  part: number | null;
  /** The lines kept on the item, when their popup is open. */
  saved: Effect[] | null;
  /** The save button is greyed out, so the lines on the drum are the ones kept. Null when it is not in the picture. */
  kept: boolean | null;
};
export const parts = ["목걸이", "귀걸이", "반지", "팔찌", "인장", "성물"] as const;

const sprite = {
  button: [0, 166, 45, 45], save: [45, 166, 30, 17],
  digit0: [119, 138, 9, 14], digit1: [191, 138, 6, 14], digit2: [128, 138, 9, 14], digit3: [137, 138, 9, 14],
  digit4: [108, 138, 11, 14], digit5: [146, 138, 9, 14], digit6: [155, 138, 9, 14], digit7: [164, 138, 9, 14],
  digit8: [173, 138, 9, 14], digit9: [182, 138, 9, 14], left: [78, 40, 47, 17], line0: [60, 92, 59, 16],
  line1: [0, 92, 60, 16], line2: [0, 76, 72, 16], line3: [125, 40, 96, 16], line4: [144, 76, 61, 16],
  line5: [182, 60, 73, 16], line6: [72, 76, 72, 16], line7: [0, 60, 91, 16], line8: [91, 60, 91, 16],
  phase: [119, 92, 29, 16], saved: [148, 92, 89, 15], slash: [100, 138, 8, 15], slot0: [0, 0, 96, 20],
  slot1: [96, 0, 96, 20], slot2: [79, 20, 78, 20], slot3: [0, 20, 79, 20], slot4: [157, 20, 78, 20],
  slot5: [0, 40, 78, 20], small0: [197, 138, 10, 13], small1: [36, 153, 6, 13], small2: [10, 153, 9, 13],
  small3: [28, 153, 8, 13], small4: [207, 138, 10, 13], small5: [217, 138, 10, 13], small6: [227, 138, 10, 13],
  small7: [19, 153, 9, 13], small8: [237, 138, 10, 13], small9: [0, 153, 10, 13], tip0: [0, 138, 50, 15],
  tip1: [50, 138, 50, 15], tip2: [0, 123, 62, 15], tip3: [0, 108, 84, 15], tip4: [186, 123, 52, 15],
  tip5: [62, 123, 62, 15], tip6: [124, 123, 62, 15], tip7: [84, 108, 77, 15], tip8: [161, 108, 77, 15]
} as const satisfies Record<string, readonly [number, number, number, number]>;
type SampleName = keyof typeof sprite;
/** The samples, and the button once more at the size of the quick search. */
export type InfusionSamples = Record<SampleName, Sample> & { dot: Sample };
const small = .3;

export function prepareInfusion(image: Gray): InfusionSamples {
  const all = {} as InfusionSamples;
  for (const name of Object.keys(sprite) as SampleName[]) {
    const [x, y, width, height] = sprite[name];
    all[name] = sample(image, { x, y, width, height });
  }
  all.dot = smaller(all.button, small);
  return all;
}

/** A sample at a smaller size. Every new pixel is the mean of the area it covers. */
function smaller(from: Sample, size: number): Sample {
  const r = Math.floor(from.width / 2 * size - .5), width = 2 * r + 1, data = new Uint8Array(width * width), fine = 8;
  for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) {
      const at = (n: number, part: number) => Math.min(from.width - 1, Math.max(0, Math.floor((n - r - .5 + (part + .5) / fine) / size + from.width / 2)));
      sum += from.data[at(y, j) * from.width + at(x, i)];
    }
    data[y * width + x] = 128 + sum / (fine * fine);
  }
  return sample({ data, width, height: width }, { x: 0, y: 0, width, height: width });
}

/** Between the two columns and between the rows of buttons. */
const gap = { x: 406.5, y: 62.9 };
type Six = { x: number; y: number; /** Real size compared with the one asked for. */ fit: number; score: number };
/** Places in a small copy of the picture that may hold the six buttons, likeliest first. They are measured at full size afterwards. */
function findSix(image: Gray, t: Sample): Six[] {
  const r = (t.width - 1) / 2, dx = gap.x * small, dy = gap.y * small;
  const width = image.width - t.width + 1, height = image.height - t.height + 1;
  if (width <= dx || height <= 2 * dy) return [];
  const map = new Float32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) map[y * width + x] = scoreAt(image, t, x, y);
  function peak(cx: number, cy: number, wide: number, high: number): Match {
    let best: Match = { x: cx, y: cy, score: -1 };
    for (let y = Math.max(0, Math.round(cy - high)); y <= Math.min(height - 1, Math.round(cy + high)); y++)
      for (let x = Math.max(0, Math.round(cx - wide)); x <= Math.min(width - 1, Math.round(cx + wide)); x++)
        if (map[y * width + x] > best.score) best = { x, y, score: map[y * width + x] };
    return best;
  }
  const found: Six[] = [];
  for (let y = 0; y + 2 * dy < height; y++) for (let x = 0; x + dx < width; x++) {
    const first = map[y * width + x];
    if (first < .4) continue;
    const right = peak(x + dx, y, 6, 1);
    if (right.score < .4) continue;
    const rest = [peak(x, y + dy, 1, 2), peak(right.x, y + dy, 1, 2), peak(x, y + 2 * dy, 1, 3), peak(right.x, y + 2 * dy, 1, 3)];
    const score = (first + right.score + rest.reduce((n, m) => n + m.score, 0)) / 6;
    if (score < .5 || rest.some(m => m.score < .3)) continue;
    const six = { x: x + r, y: y + r, fit: (right.x - x) / dx, score }, near = found.find(f => Math.abs(f.x - six.x) < 5 && Math.abs(f.y - six.y) < 5);
    if (!near) found.push(six);
    else if (score > near.score) Object.assign(near, six);
  }
  return found.sort((a, b) => b.score - a.score).slice(0, 4);
}

/** Measures the six buttons at full size, near where they are expected. */
function measureSix(image: Gray, t: Sample, x: number, y: number, give: number): Six | null {
  const r = (t.width - 1) / 2;
  const at = (cx: number, cy: number) => find(image, t, { x: cx - r - give, y: cy - r - give, width: t.width + 2 * give, height: t.height + 2 * give });
  const left = [0, 1, 2].map(i => at(x, y + i * gap.y)), right = [0, 1, 2].map(i => at(x + gap.x, y + i * gap.y));
  const mean = (all: Match[], key: "x" | "y" | "score") => all.reduce((n, m) => n + m[key], 0) / all.length;
  const score = mean([...left, ...right], "score");
  return score < .6 ? null : { x: mean(left, "x") + r, y: mean([...left, ...right], "y") + r - gap.y, fit: (mean(right, "x") - mean(left, "x")) / gap.x, score };
}

/** The part of the screen that is read, around the top left button. */
const view = { left: 40, top: 350, width: 780, height: 840 };
const viewOf = ({ x, y }: Panel): Rect => ({ x: Math.round(x) - view.left, y: Math.round(y) - view.top, width: view.width, height: view.height });

/** Copies the area around a known panel and checks that the buttons are still there. */
export function copyPanel(grab: Grab, samples: InfusionSamples, panel: Panel, give = 3) {
  let at = panel;
  for (let turn = 0; turn < 3; turn++) {
    const area = viewOf(at), pixels = grab(at.scale, area), image = toGray(pixels.data, pixels.width, pixels.height);
    const six = measureSix(image, samples.button, at.x - area.x, at.y - area.y, turn ? 3 : give);
    if (!six) return null;
    at = { scale: at.scale, x: area.x + six.x, y: area.y + six.y };
    if (Math.abs(six.fit - 1) < .004) return { panel: at, pixels, image, x: six.x, y: six.y };
    at = { scale: at.scale / six.fit, x: at.x / six.fit, y: at.y / six.fit };
  }
  return null;
}

/** Finds the panel in a picture that may have been copied at any of these sizes. */
export function findPanel(grab: Grab, samples: InfusionSamples, scales: number[]) {
  for (const scale of scales) {
    const pixels = grab(scale * small);
    for (const six of findSix(toGray(pixels.data, pixels.width, pixels.height), samples.dot)) {
      const copy = copyPanel(grab, samples, { scale: scale / six.fit, x: six.x / small / six.fit, y: six.y / small / six.fit }, 8);
      if (copy) return copy;
    }
  }
  return null;
}

/** Sizes to try, likeliest first: the whole window, then a window or a cut-out of any size. */
export function panelScales(height: number) {
  const all = [1080 / height, 1080 / Math.max(1, height - 31), 1, .75, .5];
  for (let size = 1.05; size < 2.2; size *= 1.05) all.push(1 / size, size);
  return [...new Set(all.map(n => Math.round(n * 1000) / 1000))].filter(n => n >= .4 && n <= 2.2);
}

/** The grade that the colour of the text in an area says. The background is always darker. */
export function gradeIn({ data, width, height }: Pixels, area: Rect): number | null {
  const votes = [0, 0, 0, 0, 0], left = Math.max(0, Math.round(area.x)), right = Math.min(width, Math.round(area.x + area.width));
  const first = Math.max(0, Math.round(area.y)), last = Math.min(height, Math.round(area.y + area.height));
  let brightest = 0;
  for (let y = first; y < last; y++) for (let i = (y * width + left) * 4; i < (y * width + right) * 4; i += 4) brightest = Math.max(brightest, data[i], data[i + 1], data[i + 2]);
  // Thin letters of an enlarged picture are not as bright as they were.
  const least = Math.max(120, .7 * brightest);
  for (let y = first; y < last; y++)
    for (let x = left; x < right; x++) {
      const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2], top = Math.max(r, g, b), low = Math.min(r, g, b);
      if (top < least) continue;
      const wide = top - low;
      if (wide < .25 * top) { votes[0]++; continue; }
      if (wide < .45 * top) continue;
      const hue = 60 * (top === r ? ((g - b) / wide + 6) % 6 : top === g ? (b - r) / wide + 2 : (r - g) / wide + 4);
      const grade = hue < 15 ? -1 : hue < 60 ? 4 : hue < 150 ? 1 : hue < 180 ? -1 : hue < 245 ? 2 : hue < 330 ? 3 : -1;
      if (grade > 0) votes[grade]++;
    }
  const order = [0, 1, 2, 3, 4].sort((a, b) => votes[b] - votes[a]), [best, next] = order;
  return votes[best] >= 16 && votes[best] >= 2 * votes[next] ? best : null;
}

function brightest(image: Gray, { x, y }: Match, { width, height }: Sample) {
  let most = 0;
  for (let j = y; j < y + height; j++) for (let i = x; i < x + width; i++) most = Math.max(most, image.data[j * image.width + i]);
  return most;
}

/** The names of support lines end in 지원 and count as the same kinds. */
const kindOf = (n: number) => n > 6 ? n - 7 : n;
const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const named = <K extends number>(samples: InfusionSamples, name: string, list: readonly K[]) =>
  list.map((n): [K, Sample] => [n, samples[(name + n) as SampleName]]);

/** Text of one line of digits. Stops at the slash of "12 / 1". */
function readStock({ data, width }: Pixels, samples: InfusionSamples, area: Rect): number | null {
  // Green or red, so the brightest channel is clearer than grey.
  const w = Math.round(area.width), h = Math.round(area.height), left = Math.round(area.x), top = Math.round(area.y);
  const image: Gray = { data: new Uint8Array(w * h), width: w, height: h }, dark: number[] = [];
  for (let x = 0; x < w; x++) {
    let most = 0;
    for (let y = 0; y < h; y++) {
      const i = ((top + y) * width + left + x) * 4, v = Math.max(data[i], data[i + 1], data[i + 2]);
      image.data[y * w + x] = v;
      most = Math.max(most, v);
    }
    dark.push(most);
  }
  const options: [number, Sample][] = [...named(samples, "small", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), [-1, samples.slash]];
  let text = "";
  for (let x = 0; x < w; x++) {
    if (dark[x] < 110) continue;
    let end = x;
    while (end < w && dark[end] >= 110) end++;
    // Every sample has its own width, so each is laid over the middle of the mark.
    const mid = (x + end) / 2;
    let best = { key: -2, score: .6 }, second = 0;
    for (const [key, t] of options) {
      const { score } = find(image, t, { x: mid - t.width / 2 - 2, y: 0, width: t.width + 4, height: h });
      if (score > best.score) { second = best.score; best = { key, score }; }
      else if (score > second) second = score;
    }
    if (best.key === -1) return text ? Number(text) : null;
    if (best.key < 0 || best.score - second < .05 || text.length > 4) return null;
    text += best.key;
    x = end;
  }
  return null;
}

/** Reads a copy of the panel. x and y are the middle of the top left button in it. */
export function readInfusion({ pixels, image, x, y }: { pixels: Pixels; image: Gray; x: number; y: number }, samples: InfusionSamples): InfusionReading {
  const rows = [0, 1, 2].map(i => {
    // The names end on one line, the values start on one.
    const top = y + i * gap.y, edge = x + 168;
    const scores = nine.map(n => {
      const t = samples[("line" + n) as SampleName];
      return { n, score: find(image, t, { x: edge - t.width - 5, y: top - t.height / 2 - 4, width: t.width + 10, height: t.height + 8 }).score };
    }).sort((a, b) => b.score - a.score);
    const next = scores.find(s => kindOf(s.n) !== kindOf(scores[0].n))!;
    const grade = gradeIn(pixels, { x: x + 234, y: top - 9, width: 112, height: 18 });
    return { blank: scores[0].score < .5 && grade === null,
      line: scores[0].score >= .6 && scores[0].score - next.score >= .06 && grade !== null ? { kind: kindOf(scores[0].n), grade } : null };
  });

  const word = find(image, samples.left, { x: x + 495, y: y + 120, width: 72, height: 28 });
  const tries = word.score < .6 ? null : choose(image, named(samples, "digit", [0, 1, 2, 3]), { x: word.x - 13, y: word.y - 3, width: 15, height: 23 });

  const phase = find(image, samples.phase, { x: x - 2, y: y - 123, width: 56, height: 28 });
  let level: number | null = null;
  if (phase.score >= .6) {
    const ten = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const, area = (end: number): Rect => ({ x: end - 13, y: phase.y - 3, width: 15, height: 22 });
    const last = choose(image, named(samples, "digit", ten), area(phase.x));
    if (last.score >= .6) {
      level = last.key;
      const before = last.key < 2 ? find(image, samples.digit1, area(last.x)) : null;
      if (before && before.score >= .7) level += 10;
    }
  }

  const name = choose(image, named(samples, "slot", [0, 1, 2, 3, 4, 5]), { x: x + 140, y: y - 226, width: 130, height: 34 });
  const save = find(image, samples.save, { x: x + 56, y: y + 440, width: 62, height: 38 });
  return {
    lines: rows.map(r => r.line), empty: rows.every(r => r.blank),
    left: tries && tries.score >= .55 && tries.lead >= .04 ? tries.key : null,
    stock: readStock(pixels, samples, { x: x + 486, y: y + 90, width: 90, height: 23 }),
    phase: level && level <= 11 ? level : null,
    part: name.score >= .5 && name.lead >= .05 ? name.key : null,
    saved: readSaved(pixels, image, samples, x, y),
    kept: save.score < .6 ? null : brightest(image, save, samples.save) < 185
  };
}

/** The popup with the lines kept on the item follows the mouse, so its title is looked for in the whole upper right. */
function readSaved(pixels: Pixels, image: Gray, samples: InfusionSamples, x: number, y: number): Effect[] | null {
  const half = shrink(image, 2), t = samples.saved;
  const title = shrink({ data: Uint8Array.from(t.data, v => v + 128), width: t.width, height: t.height }, 2);
  const rough = sample(title, { x: 0, y: 0, width: title.width, height: title.height });
  // Half size is quick but not sure, so the best few places are looked at again at full size.
  const places: Match[] = [];
  for (let top = 0; top <= (y - 120) / 2 - rough.height; top++) for (let left = Math.round((x + 120) / 2); left <= half.width - rough.width; left++) {
    const score = scoreAt(half, rough, left, top);
    if (score < .25) continue;
    const near = places.find(m => Math.abs(m.x - left) < 4 && Math.abs(m.y - top) < 4);
    if (!near) places.push({ x: left, y: top, score });
    else if (score > near.score) Object.assign(near, { x: left, y: top, score });
  }
  const head = places.sort((a, b) => b.score - a.score).slice(0, 12)
    .map(m => find(image, t, { x: m.x * 2 - 3, y: m.y * 2 - 3, width: t.width + 6, height: t.height + 6 })).find(m => m.score >= .6);
  if (!head) return null;
  const lines = [1, 2, 3].map((i): Effect | null => {
    const top = head.y + 17.7 * i - 3, name = choose(image, named(samples, "tip", nine), { x: head.x - 3, y: top, width: 92, height: 22 });
    if (name.score < .6 || name.lead < .05 && name.key < 7) return null;
    const grade = gradeIn(pixels, { x: name.x + samples[("tip" + name.key) as SampleName].width + 1, y: name.y, width: 84, height: 15 });
    return grade === null ? null : { kind: kindOf(name.key), grade };
  });
  return lines.every(l => l !== null) ? lines : null;
}
