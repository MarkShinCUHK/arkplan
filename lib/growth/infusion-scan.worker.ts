// Follows the infusion panel on a shared screen, or reads it from one picture.

import { copyPanel, findPanel, panelScales, prepareInfusion, readInfusion, type Grab, type InfusionReading, type InfusionSamples, type Panel } from "./infusion-vision";
import { toGray } from "./vision";

export type InfusionScanRequest = { kind: "stream"; stream: ReadableStream<VideoFrame> } | { kind: "frame" | "still"; image: ImageBitmap };
export type InfusionScanUpdate = {
  /** The panel is on the screen. */
  found: boolean;
  /** Sent once it has been read the same way twice, or from a picture. */
  reading?: InfusionReading;
  /** Lines that something covers, from 0. */
  hidden?: number[];
  still?: boolean; ready?: boolean; failed?: boolean;
};

const canvas = new OffscreenCanvas(1, 1);
const context = canvas.getContext("2d", { willReadFrequently: true })!;
let samples: Promise<InfusionSamples> | undefined;
const post = (update: InfusionScanUpdate) => self.postMessage(update);

const copyFrom = (image: CanvasImageSource, width: number, height: number): Grab =>
  (scale, area = { x: 0, y: 0, width: Math.round(width * scale), height: Math.round(height * scale) }) => {
    canvas.width = area.width; canvas.height = area.height;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, area.x / scale, area.y / scale, area.width / scale, area.height / scale, 0, 0, area.width, area.height);
    return context.getImageData(0, 0, area.width, area.height);
  };

function load() {
  return samples ??= (async () => {
    const res = await fetch(new URL("/infusion/infusion-ko.png", self.location.origin));
    if (!res.ok) throw new Error("infusion samples " + res.status);
    const image = await createImageBitmap(await res.blob()), pixels = copyFrom(image, image.width, image.height)(1);
    return prepareInfusion(toGray(pixels.data, pixels.width, pixels.height));
  })();
}

const fresh = { width: 0, height: 0, panel: undefined as Panel | undefined, turn: 0, misses: 0, last: "", sent: "", found: false };
let track = { ...fresh };

async function readVideo(image: CanvasImageSource, width: number, height: number) {
  const set = await load(), grab = copyFrom(image, width, height);
  if (width !== track.width || height !== track.height) track = { ...fresh, width, height };
  let copy = track.panel ? copyPanel(grab, set, track.panel) : null;
  if (!copy) {
    // The size of the whole window first, then one of the others in turn, so the game keeps its time.
    const scales = panelScales(height), [first, ...rest] = scales;
    copy = findPanel(grab, set, [first, rest[track.turn++ % rest.length]]);
  }
  track.panel = copy?.panel;
  if (!copy) {
    // A flash of the infusion covers the panel for a moment.
    if (++track.misses > 4 && track.found) { track.found = false; track.last = track.sent = ""; post({ found: false }); }
    return;
  }
  track.misses = 0;
  const reading = readInfusion(copy, set), text = JSON.stringify(reading), steady = text === track.last;
  track.last = text;
  if (!track.found) { track.found = true; post({ found: true }); }
  if (!steady || text === track.sent) return;
  track.sent = text;
  const hidden = reading.lines.flatMap((line, i) => line ? [] : [i]);
  post(hidden.length ? { found: true, hidden } : { found: true, reading });
}

async function readStill(image: ImageBitmap) {
  const set = await load(), copy = findPanel(copyFrom(image, image.width, image.height), set, panelScales(image.height));
  const reading = copy ? readInfusion(copy, set) : undefined;
  image.close();
  post({ still: true, found: !!copy, reading, hidden: reading?.lines.flatMap((line, i) => line ? [] : [i]) });
}

async function follow(stream: ReadableStream<VideoFrame>) {
  const reader = stream.getReader();
  let last: VideoFrame | undefined, next: ReturnType<typeof reader.read> | undefined;
  for (;;) {
    next ??= reader.read();
    // A still screen sends no new frames, so look at the newest one again.
    const result = await Promise.race([next, new Promise<undefined>(done => setTimeout(done, 200))]);
    if (result) {
      next = undefined;
      if (result.done) break;
      last?.close();
      last = result.value;
    }
    if (last) await readVideo(last, last.displayWidth, last.displayHeight);
    await new Promise(done => setTimeout(done, track.panel ? 90 : 200));
  }
  last?.close();
}

let queue = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<InfusionScanRequest>) => {
  if (data.kind === "stream") queue = queue.then(() => { void follow(data.stream).catch(() => post({ found: false, failed: true })); });
  else if (data.kind === "still") queue = queue.then(() => readStill(data.image));
  else queue = queue.then(async () => {
    await readVideo(data.image, data.image.width, data.image.height);
    data.image.close();
    await new Promise(next => setTimeout(next, track.panel ? 90 : 200));
    post({ found: track.found, ready: true });
  });
  queue = queue.catch(() => post({ found: false, failed: true }));
};
