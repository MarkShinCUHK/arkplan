import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { copyPanel, findPanel, panelScales, prepareInfusion, readInfusion, type Grab, type InfusionReading, type Pixels } from "../lib/growth/infusion-vision";
import type { Effect } from "../lib/growth/infusion";
import { decode } from "./png";

const samples = prepareInfusion(decode(readFileSync(new URL("../public/infusion/infusion-ko.png", import.meta.url))));
type Name = Exclude<keyof typeof samples, "dot">;
const white = [230, 228, 230], lime = [140, 236, 5], blue = [0, 178, 250], purple = [205, 70, 245], orange = [238, 145, 5];
const colours = [white, lime, blue, purple, orange];
type Scene = { lines: Effect[]; left: number; stock: number; phase: number; part: number; saved?: Effect[]; kept?: boolean; support?: boolean };

/** Draws the panel of a 1080 line window with the samples. x and y are the middle of its top left button. */
function panel({ lines, left, stock, phase, part, saved, kept, support }: Scene, x = 620, y = 430): Pixels {
  const width = 1920, height = 1080, data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([24 + i * 7919 % 13, 16 + i * 7919 % 11, 30 + i * 7919 % 13, 255], i * 4);
  const put = (name: Name, left: number, top: number, colour = white) => {
    const t = samples[name], low = Math.min(...t.data);
    for (let j = 0; j < t.height; j++) for (let i = 0; i < t.width; i++) for (let c = 0; c < 3; c++) {
      const at = ((Math.round(top) + j) * width + Math.round(left) + i) * 4 + c, share = (t.data[j * t.width + i] - low) / 255;
      data[at] = name === "button" ? 255 * share : data[at] * (1 - share) + colour[c] * share;
    }
    return left + t.width;
  };
  const write = (text: string, set: "digit" | "small", left: number, top: number, colour: number[]) =>
    [...text].reduce((at, c) => c === " " ? at + 4 : put(c === "/" ? "slash" : (set + c) as Name, at, top, colour) + 1, left);
  // A grade says what it is by its colour alone.
  const value = (grade: number, left: number, top: number) => write("052", "small", left, top, colours[grade]);
  const name = (kind: number) => support && kind < 2 ? kind + 7 : kind;
  lines.forEach(({ kind, grade }, i) => {
    const row = y + 62.9 * i, text = ("line" + name(kind)) as Name;
    put("button", x - 22, row - 22);
    put("button", x + 406.5 - 22, row - 22);
    put(text, x + 168 - samples[text].width, row - 8);
    value(grade, x + 238, row - 7);
  });
  const word = put(("digit" + left) as Name, x + 503, y + 126) + 3;
  put("left", word, y + 125);
  write(stock + " / 1", "small", x + 514, y + 94, lime);
  const number = write(String(phase), "digit", x + 3, y - 117, orange);
  put("phase", number, y - 118, orange);
  put(("slot" + part) as Name, x + 166, y - 218);
  if (saved) {
    put("saved", x + 300, y - 282, orange);
    saved.forEach(({ kind, grade }, i) => value(grade, put(("tip" + name(kind)) as Name, x + 300, y - 282 + 17.7 * (i + 1)) + 4, y - 281 + 17.7 * (i + 1)));
  }
  if (kept !== undefined) put("save", x + 72, y + 452, kept ? [120, 120, 120] : white);
  return { data, width, height };
}

/** Copies an area at another size, like a canvas does. */
function grabFrom(from: Pixels): Grab {
  return (scale, area = { x: 0, y: 0, width: Math.round(from.width * scale), height: Math.round(from.height * scale) }) => {
    const data = new Uint8ClampedArray(area.width * area.height * 4), fine = scale < 1 ? 3 : 1;
    for (let y = 0; y < area.height; y++) for (let x = 0; x < area.width; x++) for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) {
      const fx = (area.x + x + (i + .5) / fine) / scale - .5, fy = (area.y + y + (j + .5) / fine) / scale - .5, x0 = Math.floor(fx), y0 = Math.floor(fy);
      for (const [px, py, share] of [[x0, y0, (1 - fx + x0) * (1 - fy + y0)], [x0 + 1, y0, (fx - x0) * (1 - fy + y0)], [x0, y0 + 1, (1 - fx + x0) * (fy - y0)], [x0 + 1, y0 + 1, (fx - x0) * (fy - y0)]]) {
        if (px < 0 || py < 0 || px >= from.width || py >= from.height) continue;
        for (let c = 0; c < 4; c++) data[(y * area.width + x) * 4 + c] += from.data[(py * from.width + px) * 4 + c] * share / fine / fine;
      }
    }
    return { data, width: area.width, height: area.height };
  };
}
function read(picture: Pixels): InfusionReading | null {
  const found = findPanel(grabFrom(picture), samples, panelScales(picture.height));
  return found && readInfusion(found, samples);
}

const e = (kind: number, grade: number): Effect => ({ kind, grade });
const scene: Scene = { lines: [e(6, 0), e(2, 4), e(0, 1)], left: 3, stock: 12, phase: 2, part: 3, saved: [e(2, 2), e(5, 0), e(6, 2)], kept: false };
const expected = ({ lines, left, stock, phase, part, saved, kept }: Scene): InfusionReading => ({ lines, empty: false, left, stock, phase, part, saved: saved ?? null, kept: kept ?? null });

test("마력 주입 화면의 세 줄·남은 횟수·제어기·위상·부위·저장된 옵션을 모두 읽음", () => {
  assert.deepEqual(read(panel(scene)), expected(scene));
  const all: Scene[] = [
    { lines: [e(0, 4), e(1, 3), e(3, 2)], left: 2, stock: 3, phase: 10, part: 0, kept: true },
    { lines: [e(4, 1), e(5, 2), e(1, 0)], left: 1, stock: 47, phase: 7, part: 4, saved: [e(0, 3), e(1, 4), e(3, 1)] },
    { lines: [e(0, 2), e(1, 2), e(4, 3)], left: 0, stock: 6, phase: 11, part: 2, support: true }
  ];
  for (const s of all) assert.deepEqual(read(panel(s, 500, 400)), expected(s));
});

test("창 크기가 다르거나 잘라 낸 사진에서도 옵션을 읽음", () => {
  const full = panel(scene), cut = grabFrom(full)(1, { x: 540, y: 90, width: 674, height: 548 });
  for (const size of [1, 4 / 3, 2 / 3, .8]) assert.deepEqual(read(grabFrom(full)(size))?.lines, scene.lines, "창 " + size);
  for (const size of [1, .85, 1.25]) {
    const got = read(grabFrom(cut)(size));
    assert.deepEqual([got?.lines, got?.left, got?.kept], [scene.lines, 3, null], "사진 " + size);
  }
});

test("마력 주입 화면이 없으면 읽지 않고, 가려진 줄은 짐작하지 않음", () => {
  const empty: Pixels = { data: new Uint8ClampedArray(960 * 540 * 4).fill(30), width: 960, height: 540 };
  assert.equal(read(empty), null);
  const picture = panel(scene);
  // A window covers the name in the second line.
  for (let y = 480; y < 508; y++) picture.data.fill(25, (y * 1920 + 660) * 4, (y * 1920 + 800) * 4);
  assert.deepEqual(read(picture)?.lines, [e(6, 0), null, e(0, 1)]);
});

test("한 번 찾은 자리는 다시 찾지 않고, 화면이 바뀌면 놓아줌", () => {
  const picture = panel(scene), found = findPanel(grabFrom(picture), samples, [1])!;
  const again = copyPanel(grabFrom(picture), samples, found.panel)!;
  assert.deepEqual(readInfusion(again, samples).lines, scene.lines);
  assert.equal(copyPanel(grabFrom(panel(scene, 900, 500)), samples, found.panel), null);
});
