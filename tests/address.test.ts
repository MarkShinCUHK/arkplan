import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { movedTo } from "../app/address";
import { toolPages } from "../app/growth/tools";
import { topics } from "../app/guide/topics";
import { indexNowKey, site } from "../app/site";

test("old calculator addresses lead to the new ones in one step", () => {
  for (const { id } of toolPages) {
    assert.equal(movedTo(site + "/?tool=" + id), site + "/" + id);
    assert.equal(movedTo("https://www.loatech.net/?tool=" + id), site + "/" + id);
    assert.equal(movedTo(site + "/" + id), undefined);
  }
  assert.equal(movedTo("http://localhost:4320/?tool=refine&look=e&utm_source=inven"), "http://localhost:4320/refine?utm_source=inven");
});

test("addresses in use stay where they are", () => {
  for (const path of ["/", "/?name=%EA%B0%80", "/?name=%EA%B0%80&tool=gems", "/?tool=nope", "/guide", "/guide?tool=refine", "/ads.txt"])
    assert.equal(movedTo(site + path), undefined, path);
});

test("www leads to the one address, except for the data of a page that is still open there", () => {
  assert.equal(movedTo("https://www.loatech.net/"), site + "/");
  assert.equal(movedTo("https://www.loatech.net/guide/refine?a=1"), site + "/guide/refine?a=1");
  assert.equal(movedTo("https://www.loatech.net/?name=%EA%B0%80&tool=gems"), site + "/?name=%EA%B0%80&tool=gems");
  assert.equal(movedTo("https://www.loatech.net/api/growth/market"), undefined);
});

test("no search title or description is too long, doubled or says one word twice", () => {
  const pages = [...toolPages.map(x => ({ title: x.name + ": " + x.about, text: x.text })), ...topics.map(x => ({ title: x.search, text: x.desc }))];
  for (const key of ["title", "text"] as const) assert.equal(new Set(pages.map(x => x[key])).size, pages.length);
  for (const { title, text } of pages) {
    assert.ok((title + " | 로테크").length <= 40, title);
    assert.ok(text.length <= 80, text + " " + text.length);
    const words = title.split(/[\s:,]+/);
    assert.equal(new Set(words).size, words.length, title);
  }
});

test("the key that lets us report new pages stands on the site", () => {
  assert.equal(readFileSync(new URL("../public/" + indexNowKey + ".txt", import.meta.url), "utf8"), indexNowKey);
});
