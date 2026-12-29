// Import only the reviewed formula sources and numeric gear tables from Git, never fixtures or research notes.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const [repo, revision] = process.argv.slice(2);
if (!repo || !revision || !/^[a-f0-9]{7,40}$/.test(revision)) throw Error("Usage: node scripts/sync-score.mjs <checkout> <commit>");
const git = (...args) => execFileSync("git", ["-C",repo,...args],{encoding:"utf8"}).trim();
const sha = git("rev-parse","--verify",revision+"^{commit}");
const read = path => git("show",sha+":"+path);
const dir = fileURLToPath(new URL("../lib/score/",import.meta.url));
const coefficients = JSON.parse(read("coeffs/part2-2026-12-23.json"));
const gear = JSON.parse(read("coeffs/part2-gear-stats-"+coefficients.patchDate+".json"));
if (coefficients.patchDate!==gear.patchDate || coefficients.gems.poolMode!=="additive") throw Error("Review planner assumptions");
coefficients.validationMeta.unresolvedNotes = "";
const files = {};
for(const name of ["types","calculator","index","buildRules","build","roster","record","experimental"]) {
  files[name+".ts"] = read("packages/formula-js/src/"+name+".ts").replaceAll(/from '(\.\/\w+)\.js'/g,"from '$1'");
}
files["defaultCoeffs.ts"] = "import type { CoefficientTable } from './types';\nexport const DEFAULT_COEFFICIENTS: CoefficientTable = "+JSON.stringify(coefficients,null,2)+";";
const lookup = {};
for(const r of gear.rows) {
  const key = [r.slotType,r.grade,r.itemLevel].join(":");
  const stats = [r.mainStat,r.weaponPower];
  if(lookup[key] && lookup[key].toString() !== stats.toString()) throw Error("Conflicting equipment "+key);
  lookup[key] = stats;
}
files["gear.ts"] = "export const statsByItem: Record<string, [number, number]> = {\n"+
  Object.entries(lookup).map(([key,stat])=>"  "+JSON.stringify(key)+": "+JSON.stringify(stat)).join(",\n")+"\n};";
mkdirSync(dir,{recursive:true});
for(const [name,body] of Object.entries(files)) {
  writeFileSync(dir+name,"// Generated from lostark-score "+sha+" by scripts/sync-score.mjs\n"+body+"\n");
}
console.log(sha,coefficients.formulaVersion,gear.rows.length,Object.keys(lookup).length);
