// Draws the pictures a messenger shows beside a link: the name of the page and, beside it, a piece of the page itself.
// Run with the dev server up, after a name in app/growth/tools.ts or the look of a result has changed:
//   CHARACTER=<a name> node --import tsx scripts/share-cards.mjs [home refine ...]
// The first page and the ark grid show the results of CHARACTER. Its name is never in a picture.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { toolPages } from "../app/growth/tools.ts";

const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const server = process.env.SITE ?? "http://localhost:4320", character = process.env.CHARACTER;
const out = fileURLToPath(new URL("../public/share/", import.meta.url));
const wait = ms => new Promise(done => setTimeout(done, ms));

// These run inside the page. `part` finds an element by its class in the style sheets, `press` a button by its words.
const inPage = `
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const part = (name, all) => [...document.querySelectorAll('[class*="_' + name + '_"]')].filter(x => x.offsetWidth)[all ?? 0];
  const until = async (ready, what) => { for (let i = 0; i < 300; i++) { const x = ready(); if (x) return x; await wait(100); } throw new Error("Never there: " + what); };
  const button = words => [...document.querySelectorAll("button")].find(x => x.offsetWidth && x.textContent.includes(words));
  const press = async words => { (await until(() => button(words), words)).click(); await wait(300); };
  const choose = async (select, value) => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, value); select.dispatchEvent(new Event("change", { bubbles: true })); await wait(200); };
  // Leaves out everything in a box that stands after an element, so that the box still closes.
  const last = (box, element) => { for (let x = element; x !== box; x = x.parentElement) for (let y = x.nextElementSibling; y; y = y.nextElementSibling) hide(y); };
  const hide = (...all) => { for (const x of all) x.style.display = "none"; };`;

// What to do on the page, and then what to show of it: one element, or from the first of two to the second. Several steps stand one under the other.
const shots = {
  home: { named: true, steps: [
    [`const power = await until(() => [...document.querySelectorAll('[aria-label="캐릭터 전투력"] strong')].find(x => /^[\\d,.]+$/.test(x.textContent)), "power");`, `[power, power.nextElementSibling]`],
    [`await press("가장 싼 조합 찾기"); await press("계획 상세");
      const list = await until(() => document.querySelector('section[aria-label="올리는 순서"]:has(li)'), "order");
      part("sheet").querySelector("[role=switch], input[type=checkbox]").click(); await wait(500);`, `[list.querySelector("li"), list.querySelectorAll("li")[2]]`]] },
  refine: { steps: [[`await until(() => /\\d G/.test(part("sum")?.textContent), "price");`, `[part("sum")]`]] },
  gems: { steps: [[`await until(() => /\\d G/.test(part("results")?.textContent), "price");`, `[part("results")]`]] },
  grid: { named: true, tool: true, steps: [[`await until(() => part("cards") && !part("cards").textContent.includes("계산 중"), "grid");`, `[part("cards")]`]] },
  infuse: { steps: [[`await press("위상만"); await press("저장 전 변성 비용 비교"); await until(() => /\\d G/.test(part("comparison")?.textContent), "price"); last(part("results"), part("comparison"));`, `[part("results")]`]] },
  polish: { steps: [[`const box = await until(() => part("results"), "result"), rows = box.querySelector("dl"); last(box, rows); hide(rows.children[1], rows.children[2]);`, `[box]`]] },
  craft: { steps: [[`const box = await until(() => /\\d G/.test(part("result")?.textContent) && part("table"), "price"); hide(box.previousElementSibling, ...box.querySelectorAll("small"));`, `[part("result"), box]`]] },
  transmute: { steps: [[`const box = await until(() => document.querySelector('[role=group][aria-label="새 옵션"]'), "lines");
      for (const [i, value] of [1, 3, 2, 1, 5, 2].entries()) await choose(box.querySelectorAll("select")[i], value);
      await wait(1500);`, `[part("verdict")]`]] }
};

// How wide the page is inside its margins, and how wide it stands on the card.
const phone = 312, beside = 560;
const page = ({ name, about }, pictures) => `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Asta+Sans:wght@300..800&display=block">
<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; padding: 0 56px 0 72px; background: #17191e; color: #f6f7fa; font-family: "Asta Sans", sans-serif; display: grid; grid-template-columns: minmax(0, 1fr) ${beside}px; gap: 48px; align-items: center; word-break: keep-all; }
  h1 { font-size: 76px; line-height: 92px; font-weight: 800; letter-spacing: -.035em; text-wrap: balance; }
  p { margin-top: 20px; font-size: 38px; line-height: 50px; font-weight: 600; color: #b9bfcb; letter-spacing: -.02em; text-wrap: balance; }
  b { display: block; margin-bottom: 32px; font-size: 38px; line-height: 46px; font-weight: 750; color: #ff974f; }
  img { display: block; }
  img + img { margin-top: 14px; }
</style>
<div><b>로테크</b><h1>${name.replace(/ (계산기|추천)$/, "<br>$1")}</h1><p>${about}</p></div><div>${pictures.map(x => `<img style="width: ${x.width * beside / phone}px" src="data:image/png;base64,${x.data}">`).join("")}</div>`;

const room = mkdtempSync(join(tmpdir(), "share-"));
const browser = spawn(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--user-data-dir=" + room, "about:blank"], { stdio: "ignore" });

async function connect(address) {
  const socket = new WebSocket(address), waiting = new Map();
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  socket.onmessage = e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
  let last = 0;
  const ask = (method, params = {}) => new Promise((done, fail) => {
    waiting.set(++last, m => m.error ? fail(new Error(method + ": " + m.error.message)) : done(m.result));
    socket.send(JSON.stringify({ id: last, method, params }));
  });
  return { ask, close: () => socket.close() };
}

/** A window of its own, because the browser stops drawing a tab that stands behind another. `run` evaluates a piece of script in it. */
async function open(port, width, height, scale) {
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const whole = await connect(webSocketDebuggerUrl);
  const { targetId } = await whole.ask("Target.createTarget", { url: "about:blank", newWindow: true });
  whole.close();
  const { ask, close } = await connect(`ws://127.0.0.1:${port}/devtools/page/${targetId}`);
  const run = async expression => {
    const { result, exceptionDetails } = await ask("Runtime.evaluate", { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  await ask("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: width < 500 });
  return { ask, run, picture: async clip => (await ask("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 1 } })).data, close };
}

async function draw(port, card) {
  const shot = shots[card.id], who = encodeURIComponent(character ?? "");
  const path = shot.named ? "/?ad=off&name=" + who + (shot.tool ? "&tool=" + card.id : "") : "/" + card.id + "?ad=off";
  // As on a narrow phone, where the letters are large beside the numbers.
  const site = await open(port, 340, 2600, 2);
  await site.ask("Network.setCookie", { name: "arkplan-theme", value: "dark", url: server });
  await site.ask("Page.navigate", { url: server + path });
  await wait(2500);
  const pictures = [];
  for (const [act, piece] of shot.steps) {
    const clip = await site.run(`${inPage}
      ${act}
      document.head.insertAdjacentHTML("beforeend", "<style>*{transition:none!important;animation:none!important}[class*=_sheet_] *{background-color:transparent!important}[class*=_sheet_]{background-color:#17191e!important}[class*=_sheet_] li>button:last-child{display:none!important}</style>");
      await wait(300);
      const piece = ${piece}, name = ${JSON.stringify(character ?? "")};
      if (piece.some(x => !x?.offsetWidth)) throw new Error("Nothing to show");
      if (name && piece.some(x => x.innerText.includes(name))) throw new Error("The name is in the picture");
      const p = piece[0].getBoundingClientRect(), q = piece.at(-1).getBoundingClientRect();
      return { x: p.left + scrollX, y: p.top + scrollY, width: Math.max(p.width, q.width), height: q.bottom - p.top };`);
    pictures.push({ data: await site.picture(clip), width: clip.width, height: clip.height });
  }
  site.close();
  const sheet = await open(port, 1200, 630, 1), file = join(room, card.id + ".html");
  writeFileSync(file, page(card, pictures));
  await sheet.ask("Page.navigate", { url: "file://" + file });
  await wait(300);
  await sheet.run("await document.fonts.ready; await Promise.all([...document.images].map(x => x.decode())); await new Promise(done => setTimeout(done, 500));");
  writeFileSync(join(out, card.id + ".png"), Buffer.from(await sheet.picture({ x: 0, y: 0, width: 1200, height: 630 }), "base64"));
  sheet.close();
  return card.id + " " + pictures.map(x => Math.round(x.width) + "x" + Math.round(x.height)).join(" + ");
}

try {
  const wanted = process.argv.slice(2);
  const cards = [{ id: "home", name: "로아 스펙업", about: "효율 좋은 순서대로" }, ...toolPages].filter(x => !wanted.length || wanted.includes(x.id));
  if (!character && cards.some(x => shots[x.id].named)) throw new Error("CHARACTER is missing: the first page and the ark grid show the results of a character");
  const note = join(room, "DevToolsActivePort");
  while (!existsSync(note) || !readFileSync(note, "utf8").includes("\n")) await wait(50);
  const port = readFileSync(note, "utf8").split("\n")[0];
  const limit = () => wait(45_000).then(() => { throw new Error("took longer than 45 seconds"); });
  const done = await Promise.allSettled(cards.map(x => Promise.race([draw(port, x), limit()])));
  done.forEach((x, i) => console.log(x.status === "fulfilled" ? x.value : cards[i].id + " failed: " + x.reason.message));
  process.exitCode = done.some(x => x.status === "rejected") ? 1 : 0;
} finally {
  browser.kill();
  await wait(300);
  rmSync(room, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
// The time limits still running would hold the process.
process.exit();
