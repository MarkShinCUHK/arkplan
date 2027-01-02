// Draws the pictures a messenger shows beside a link, one for the first page and one for every calculator.
// Run after a name in app/growth/tools.ts has changed: node --import tsx scripts/share-cards.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { toolPages } from "../app/growth/tools.ts";

const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const out = fileURLToPath(new URL("../public/share/", import.meta.url));
const cards = [{ id: "home", name: "로아 스펙업", about: "효율 좋은 순서대로" }, ...toolPages];

const logo = '<svg viewBox="0 0 330 327"><path fill="#f6f7fa" d="M0 0h70v264h50v-54h63v-55h147v63h-77v55h-63v54H0z"/><circle cx="256" cy="77" r="74" fill="#ff812f"/><circle cx="256" cy="77" r="46" fill="none" stroke="#17191e" stroke-width="13"/></svg>';
const page = ({ name, about }) => `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Asta+Sans:wght@300..800&display=block">
<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; padding: 92px 88px; background: #17191e; color: #f6f7fa; font-family: "Asta Sans", sans-serif; display: flex; justify-content: space-between; align-items: center; word-break: keep-all; }
  h1 { font-size: 92px; line-height: 112px; font-weight: 800; letter-spacing: -.035em; text-wrap: balance; }
  p { margin-top: 22px; font-size: 44px; line-height: 58px; font-weight: 600; color: #b9bfcb; letter-spacing: -.02em; }
  b { display: block; margin-bottom: 40px; font-size: 40px; line-height: 48px; font-weight: 750; color: #ff974f; }
  svg { width: 300px; flex: none; margin-left: 60px; }
</style>
<div><b>로테크</b><h1>${name}</h1><p>${about}</p></div>${logo}`;

const room = mkdtempSync(join(tmpdir(), "share-"));
try {
  for (const card of cards) {
    const file = join(room, card.id + ".html");
    writeFileSync(file, page(card));
    execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--virtual-time-budget=6000",
      "--user-data-dir=" + join(room, "profile"), "--window-size=1200,630", "--screenshot=" + join(out, card.id + ".png"), "file://" + file], { stdio: "ignore" });
    console.log(card.id);
  }
} finally {
  rmSync(room, { recursive: true, force: true });
}
