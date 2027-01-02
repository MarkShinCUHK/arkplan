// Tells Naver and Bing which pages are new or changed, so that they need not find out by themselves. Google takes no such message.
// Run after a deploy: node --import tsx scripts/tell-search.mjs [/refine /guide/cuts ...]   Without paths it reports every page of the sitemap.
import { indexNowKey, site } from "../app/site.ts";

const { host } = new URL(site);
const text = async path => {
  const answer = await fetch(site + path);
  if (!answer.ok) throw new Error(path + " answers " + answer.status);
  return answer.text();
};
if ((await text("/" + indexNowKey + ".txt")).trim() !== indexNowKey) throw new Error("The key on the site is another one");
const listed = [...(await text("/sitemap.xml")).matchAll(/<loc>([^<]+)<\/loc>/g)].map(x => x[1]);
const wanted = process.argv.slice(2).map(path => site + path);
const unknown = wanted.filter(x => !listed.includes(x));
if (unknown.length) throw new Error("Not in the sitemap: " + unknown.join(", "));

const body = JSON.stringify({ host, key: indexNowKey, keyLocation: site + "/" + indexNowKey + ".txt", urlList: wanted.length ? wanted : listed });
for (const endpoint of ["https://searchadvisor.naver.com/indexnow", "https://www.bing.com/indexnow"]) {
  const answer = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body });
  console.log(endpoint, answer.status, answer.ok ? "received" : await answer.text());
}
