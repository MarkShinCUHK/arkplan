// Reads the in-game Ark Grid gem list from a picture of the screen.
//
// The panel is fixed artwork, so each field is compared with a small sample of
// the game's own text (normalized cross-correlation) instead of general OCR.
// Text samples and panel offsets: airplaner/lostark-arkgrid-gem-locator-v2
// (public/arkgrid/LICENSE.txt). Offsets assume a 1080 line game window.

import { gemKinds } from "./grid-roll";
import { validGem, type OwnedGem } from "./grid-layout";

export type Gray = { data:Uint8Array; width:number; height:number };
type Sample = { data:Float32Array; width:number; height:number; norm:number };
type Rect = { x:number; y:number; width:number; height:number };
type Match = { x:number; y:number; score:number };
export type GemRow = Omit<OwnedGem,"id">;
/** `empty` has no gem icon. `unsure` shows one but some field is unreadable. */
export type RowReading = GemRow | "empty" | "unsure";
export type Reading = { family:0|1; rows:RowReading[] };

const sprite = {
  "will1":[166,106,8,15],"will2":[166,27,10,15],"will3":[166,76,10,13],"will4":[107,56,12,13],"will5":[166,44,10,14],
  "will6":[123,74,11,14],"will7":[150,109,11,15],"will8":[137,38,11,15],"will9":[94,56,11,15],
  "anchor":[0,0,148,36],
  "lv1":[166,138,7,13],"lv2":[166,123,9,13],"lv3":[166,60,10,14],"lv4":[121,56,11,13],"lv5":[166,91,10,13],
  "공격력":[0,92,42,18],"낙인력":[94,38,41,16],"보스 피해":[0,74,60,16],"추가 피해":[62,74,59,16],
  "아군 공격 강화":[0,38,92,16],"아군 피해 강화":[0,56,92,16],
  "질서":[44,92,32,18],"혼돈":[0,112,33,19],
  "안정":[150,27,12,26],"견고":[150,0,14,25],"불변":[150,81,11,26],"침식":[150,55,13,24],"왜곡":[0,133,15,23],"붕괴":[166,0,10,25]
} as const satisfies Record<string,readonly [number,number,number,number]>;
type SampleName = keyof typeof sprite;

export function toGray(rgba:Uint8ClampedArray, width:number, height:number):Gray {
  const data=new Uint8Array(width*height);
  for (let i=0,j=0;i<data.length;i++,j+=4) data[i]=(rgba[j]*4899+rgba[j+1]*9617+rgba[j+2]*1868+8192)>>14;
  return {data,width,height};
}

function sample(image:Gray, {x,y,width,height}:Rect):Sample {
  const data=new Float32Array(width*height);
  let sum=0;
  for (let j=0;j<height;j++) for (let i=0;i<width;i++) sum+=data[j*width+i]=image.data[(y+j)*image.width+x+i];
  const mean=sum/data.length;
  let norm=0;
  for (let i=0;i<data.length;i++) { data[i]-=mean; norm+=data[i]*data[i]; }
  return {data,width,height,norm};
}

function shrink(image:Gray, by:number):Gray {
  const width=Math.floor(image.width/by), height=Math.floor(image.height/by);
  const data=new Uint8Array(width*height);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    let sum=0;
    for (let j=0;j<by;j++) for (let i=0;i<by;i++) sum+=image.data[(y*by+j)*image.width+x*by+i];
    data[y*width+x]=Math.round(sum/(by*by));
  }
  return {data,width,height};
}

function scoreAt(image:Gray, t:Sample, x:number, y:number) {
  let sum=0, square=0, cross=0;
  for (let j=0,k=0;j<t.height;j++) {
    const row=(y+j)*image.width+x;
    for (let i=0;i<t.width;i++,k++) {
      const v=image.data[row+i];
      sum+=v; square+=v*v; cross+=v*t.data[k];
    }
  }
  const spread=square-sum*sum/t.data.length;
  return spread<1 ? 0 : cross/Math.sqrt(spread*t.norm);
}

function clip(image:Gray, r:Rect):Rect {
  const x=Math.max(0,Math.round(r.x)), y=Math.max(0,Math.round(r.y));
  return {x,y,width:Math.min(image.width,Math.round(r.x+r.width))-x,height:Math.min(image.height,Math.round(r.y+r.height))-y};
}

function find(image:Gray, t:Sample, area:Rect):Match {
  const r=clip(image,area);
  let best:Match={x:r.x,y:r.y,score:-1};
  for (let y=r.y;y<=r.y+r.height-t.height;y++) for (let x=r.x;x<=r.x+r.width-t.width;x++) {
    const score=scoreAt(image,t,x,y);
    if (score>best.score) best={x,y,score};
  }
  return best;
}

type Named<K> = Match & { key:K; lead:number };
/** With `at`, look only within a few pixels of where the last picture had this field. */
function choose<K>(image:Gray, options:[K,Sample][], area:Rect, at?:{x:number;y:number}):Named<K> {
  let best:Named<K> | null=null, second=-1;
  for (const [key,t] of options) {
    const m=find(image,t,at ? {x:at.x-3,y:at.y-3,width:t.width+6,height:t.height+6} : area);
    if (!best || m.score>best.score) { second=best?.score??-1; best={...m,key,lead:0}; }
    else if (m.score>second) second=m.score;
  }
  return {...best!,lead:best!.score-second};
}

const coarse=4;
export type Samples = { all:Record<SampleName,Sample>; anchor:Sample };
export function prepareSamples(image:Gray):Samples {
  const all={} as Record<SampleName,Sample>;
  for (const name of Object.keys(sprite) as SampleName[]) {
    const [x,y,width,height]=sprite[name];
    all[name]=sample(image,{x,y,width,height});
  }
  const [x,y,width,height]=sprite.anchor;
  const cut:Gray={data:new Uint8Array(width*height),width,height};
  for (let j=0;j<height;j++) for (let i=0;i<width;i++) cut.data[j*width+i]=image.data[(y+j)*image.width+x+i];
  const small=shrink(cut,coarse);
  return {all,anchor:sample(small,{x:0,y:0,width:small.width,height:small.height})};
}

/** Scan a quarter-size copy, then confirm the likeliest places at full size. Best first. */
export function findAnchors(image:Gray, samples:Samples, least:number):Match[] {
  const small=shrink(image,coarse), t=samples.anchor;
  const places:Match[]=[];
  for (let y=0;y<=small.height-t.height;y++) for (let x=0;x<=small.width-t.width;x++) {
    const score=scoreAt(small,t,x,y);
    if (score<.45) continue;
    const near=places.find(p=>Math.abs(p.x-x)<4 && Math.abs(p.y-y)<4);
    if (!near) places.push({x,y,score});
    else if (score>near.score) Object.assign(near,{x,y,score});
  }
  const full=samples.all.anchor;
  return places.sort((a,b)=>b.score-a.score).slice(0,12)
    .map(p=>find(image,full,{x:p.x*coarse-5,y:p.y*coarse-5,width:full.width+10,height:full.height+10}))
    .filter(m=>m.score>=least).sort((a,b)=>b.score-a.score);
}

/** Scales worth trying, likeliest first: full window, then a window inside a larger shared screen. */
export function scalesFor(height:number, still=false) {
  const list=[height>=2160 ? .5 : height>=1440 ? .75 : height>=1080 ? 1 : 1080/height,1,.75,.5];
  // Smaller pictures were shrunk, perhaps together with the window's title bar.
  if (height<1080) {
    list.splice(1,0,1080/Math.max(1,height-27),1080/Math.max(1,height-32));
    if (still) list.push(1107/height,1112/height);
  }
  // Capturing the full display does not mean the game UI fills its height.
  if (height>=1080) list.push(1080/height, .8, 2/3);
  return [...new Set(list.map(n=>Math.round(n*10000)/10000))];
}

/** Live scans can only accept a contiguous run of complete rows. A title alone
 * is not sufficient evidence to keep trying the same zoom level. */
export function readablePanel(reading:Reading | null) {
  if (!reading || typeof reading.rows[0]!=="object") return false;
  for (const row of reading.rows) {
    if (row==="empty") break;
    if (row==="unsure") return false;
  }
  return true;
}

/** Where the fields were in the last picture, relative to its row. */
export type Tracker = { anchor?:Match; names?:{x:number;y:number}[] };
const limits={anchor:.95,text:.8};
/** Reads one frame already scaled to 1080 lines. `soft` relaxes the limits for resized pictures. */
export function readFrame(image:Gray, samples:Samples, tracker:Tracker, soft=0):Reading | null {
  const {all}=samples, least=limits.text-soft, size=all.anchor;
  const title=(anchor:Match)=>choose(image,[[0,all["질서"]],[1,all["혼돈"]]] as [0|1,Sample][],
    {x:anchor.x-186,y:anchor.y+91,width:224,height:32});
  const known=tracker.anchor && find(image,size,{x:tracker.anchor.x-2,y:tracker.anchor.y-2,width:size.width+4,height:size.height+4});
  const places=known && known.score>=limits.anchor-soft ? [known] : findAnchors(image,samples,limits.anchor-soft);
  // Ornate background can resemble the tab, so the list title below it must agree.
  const anchor=places.find(m=>title(m).score>=least);
  tracker.anchor=anchor;
  if (!anchor) { tracker.names=undefined; return null; }
  const family=title(anchor).key, seen=tracker.names??=[];

  const rows=Array.from({length:9},(_,i):RowReading=>{
    const x=anchor.x-287, y=anchor.y+213+63*i;
    const kind=choose(image,gemKinds.map((k,n)=>[n,all[k.names[family] as SampleName]]),{x:x+9,y:y+14,width:30,height:30});
    if (kind.score<.55) return "empty";
    if (kind.score<least) return "unsure";
    const {base,pool}=gemKinds[kind.key];
    const digit=(from:number,to:number,top:number)=>choose(image,
      Array.from({length:to-from+1},(_,n):[number,Sample]=>[from+n,all["will"+(from+n) as SampleName]]),{x:x+65,y:y+top,width:18,height:30});
    const will=digit(base-5,base-1,0), points=digit(1,5,30);
    if ([will,points].some(m=>m.score<least || m.lead<.02)) return "unsure";
    const effects:GemRow["effects"]=[];
    for (const [line,top] of [0,30].entries()) {
      const names=pool.filter(n=>n!==effects[0]?.name).map((n):[string,Sample]=>[n,all[n as SampleName]]);
      const area={x:x+125,y:y+top,width:200,height:30}, at=seen[line];
      let name=choose(image,names,area,at && {x:x+at.x,y:y+at.y});
      if (at && name.score<least) name=choose(image,names,area);
      if (name.score<least) return "unsure";
      seen[line]={x:name.x-x,y:name.y-y};
      const width=all[name.key as SampleName].width;
      const level=choose(image,[1,2,3,4,5].map((n):[number,Sample]=>[n,all["lv"+n as SampleName]]),
        {x:name.x+width+16,y:y+top,width:48,height:30});
      if (level.score<least || level.lead<.02) return "unsure";
      effects.push({name:name.key,level:level.key});
    }
    const gem={family,type:kind.key,will:will.key,points:points.key,effects};
    return validGem(gem) ? gem : "unsure";
  });
  return {family,rows};
}

const code=(g:GemRow)=>[g.type,g.will,g.points,...g.effects.map(e=>e.name+e.level)].join("|");
/** The overlap must identify a place in the list, not just repeat one common gem. */
const telling=(rows:GemRow[],n:number)=>n>=6 || (n>=4 && new Set(rows.map(code)).size>1);
const equal=(a:GemRow[],b:GemRow[])=>a.length===b.length && a.every((g,i)=>code(g)===code(b[i]));
const contains=(list:GemRow[],part:GemRow[])=>list.some((_,i)=>i+part.length<=list.length && equal(list.slice(i,i+part.length),part));

function join(a:GemRow[], b:GemRow[]):GemRow[] | null {
  if (contains(a,b)) return a;
  if (contains(b,a)) return b;
  for (let n=Math.min(a.length,b.length)-1;n>=4;n--) {
    if (equal(a.slice(-n),b.slice(0,n)) && telling(b.slice(0,n),n)) return [...a,...b.slice(n)];
    if (equal(b.slice(-n),a.slice(0,n)) && telling(a.slice(0,n),n)) return [...b,...a.slice(n)];
  }
  return null;
}

export type Scan = {
  /** Connected stretches of each list. More than one means part of the list was skipped. */
  parts:[GemRow[][],GemRow[][]]; last:string; unsure:number;
};
export const newScan = ():Scan => ({parts:[[],[]],last:"",unsure:0});

/** Prepare a replacement without changing the saved list. No readings for
 * a family means we have no evidence that its inventory changed. */
export function scanReplacement(gems:OwnedGem[], parts:Scan["parts"]) {
  const read=parts.map(list=>list.flat());
  if (!read.some(list=>list.length)) return;
  return read.flatMap((rows,f)=>rows.length
    ? rows.map((row,i):OwnedGem=>({...row,id:"s"+f+"-"+i}))
    : gems.filter(g=>g.family===f));
}

/** Stitches overlapping views of the scrolling list. `still` accepts a single picture at once. */
export function addReading(scan:Scan, reading:Reading, still=false):Scan {
  const end=reading.rows.indexOf("empty");
  const shown=end<0 ? reading.rows : reading.rows.slice(0,end);
  const unsure=shown.filter(r=>r==="unsure").length;
  const rows=shown.filter((r):r is GemRow=>typeof r!=="string");
  const last=reading.family+":"+rows.map(code).join("/")+":"+unsure;
  // A list caught mid-scroll never looks the same twice.
  if (!still && last!==scan.last) return {...scan,last,unsure:0};
  if (!rows.length || (!still && unsure)) return {...scan,last,unsure};
  const {family}=reading;
  let grown=rows;
  const others:GemRow[][]=[];
  for (const part of scan.parts[family]) {
    const both=join(part,grown);
    if (both) grown=both;
    else others.push(part);
  }
  if (others.length===scan.parts[family].length-1 && scan.parts[family].includes(grown)) return {...scan,last,unsure};
  const parts:Scan["parts"]=[...scan.parts];
  parts[family]=[...others,grown];
  return {parts,last,unsure};
}
export const scanned = (scan:Scan):GemRow[] => scan.parts.flatMap(list=>list.flat());
