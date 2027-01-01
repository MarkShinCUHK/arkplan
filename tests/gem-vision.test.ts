import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { test } from "node:test";
import { addReading, newScan, prepareSamples, readablePanel, readFrame, scalesFor, scanned, scanReplacement, toGray, type GemRow, type Gray, type Reading } from "../lib/growth/gem-vision";
import { gemKinds } from "../lib/growth/grid-roll";

/** Plain 8-bit RGBA PNG, enough for the sample sheet. */
function decode(file:Buffer) {
  const width=file.readUInt32BE(16), height=file.readUInt32BE(20), chunks:Buffer[]=[];
  assert.deepEqual([file[24],file[25],file[28]],[8,6,0]);
  for (let at=8;at<file.length;) {
    const size=file.readUInt32BE(at);
    if (file.toString("latin1",at+4,at+8)==="IDAT") chunks.push(file.subarray(at+8,at+8+size));
    at+=size+12;
  }
  const raw=inflateSync(Buffer.concat(chunks)), line=width*4, out=new Uint8ClampedArray(line*height);
  for (let y=0;y<height;y++) {
    const filter=raw[y*(line+1)];
    for (let x=0;x<line;x++) {
      const a=x<4?0:out[y*line+x-4], b=y?out[(y-1)*line+x]:0, c=x<4||!y?0:out[(y-1)*line+x-4];
      const p=a+b-c, [pa,pb,pc]=[Math.abs(p-a),Math.abs(p-b),Math.abs(p-c)];
      const add=[0,a,b,(a+b)>>1,pa<=pb&&pa<=pc?a:pb<=pc?b:c][filter];
      out[y*line+x]=(raw[y*(line+1)+1+x]+add)&255;
    }
  }
  return toGray(out,width,height);
}
const sheet=decode(readFileSync(new URL("../public/arkgrid/gem-text-ko.png",import.meta.url)));
const samples=prepareSamples(sheet);

const gem=(type:number,will:number,points:number,a:number,la:number,b:number,lb:number,family:0|1=0):GemRow=>({
  family,type,will,points,effects:[{name:gemKinds[type].pool[a],level:la},{name:gemKinds[type].pool[b],level:lb}]});

/** Draw the panel with the same text samples the game uses. */
function panel(rows:GemRow[], family:0|1, ax=1500, ay=140):Gray {
  const width=1920, height=1080, data=new Uint8Array(width*height).map((_,i)=>18+(i*7919)%13);
  const put=(name:keyof typeof samples.all,x:number,y:number)=>{
    const t=samples.all[name], mean=60;
    for (let j=0;j<t.height;j++) for (let i=0;i<t.width;i++)
      data[(y+j)*width+x+i]=Math.max(0,Math.min(255,t.data[j*t.width+i]+mean));
    return t.width;
  };
  put("anchor",ax,ay);
  put(family?"혼돈":"질서",ax-100,ay+98);
  rows.forEach((g,i)=>{
    const x=ax-287, y=ay+213+63*i;
    put(gemKinds[g.type].names[family] as "안정",x+17,y+17);
    put(("will"+g.will) as "will3",x+69,y+8);
    put(("will"+g.points) as "will3",x+69,y+38);
    g.effects.forEach((e,j)=>{
      const w=put(e.name as "공격력",x+135,y+7+30*j);
      put(("lv"+e.level) as "lv1",x+135+w+30,y+8+30*j);
    });
  });
  return {data,width,height};
}

test("젬 목록 한 화면의 종류·의지력·포인트·효과를 모두 읽음",()=>{
  const rows=[gem(0,3,5,0,5,1,4),gem(0,4,4,2,1,3,2),gem(1,5,3,1,3,3,5),gem(2,6,2,0,2,1,1),gem(1,8,1,2,4,0,3),gem(0,7,5,1,5,0,1)];
  const reading=readFrame(panel(rows,0),samples,{});
  assert.equal(reading?.family,0);
  assert.deepEqual(reading.rows,[...rows,"empty","empty","empty"]);
  const chaos=rows.map(g=>({...g,family:1 as const}));
  assert.deepEqual(readFrame(panel(chaos,1,1300,90),samples,{})?.rows.slice(0,6),chaos);
});

test("젬 목록이 없는 화면은 읽지 않고, 가려진 줄은 짐작하지 않음",()=>{
  assert.equal(readFrame({data:new Uint8Array(1920*1080).fill(20),width:1920,height:1080},samples,{}),null);
  const image=panel([gem(0,3,5,0,5,1,4),gem(0,4,4,2,1,3,2)],0);
  // Cover the points of the second row.
  for (let y=446;y<476;y++) image.data.fill(20,y*1920+1276,y*1920+1300);
  assert.deepEqual(readFrame(image,samples,{})?.rows.slice(0,3),[gem(0,3,5,0,5,1,4),"unsure","empty"]);
});

test("겹치는 화면을 이어 붙이고 똑같은 젬의 개수를 지킴",()=>{
  const twin=gem(0,4,5,0,3,1,3);
  const list=[gem(0,3,5,0,1,1,1),gem(0,3,4,0,2,1,1),twin,twin,twin,twin,gem(0,4,4,2,1,3,1),gem(0,4,3,2,2,3,1),gem(1,5,5,0,1,1,1),
    gem(1,5,4,0,2,1,1),gem(1,5,3,0,3,1,1),gem(2,6,5,0,1,1,1),gem(2,6,4,0,2,1,1),gem(2,6,3,0,3,1,1),gem(2,6,2,0,4,1,1)];
  const show=(at:number):Reading=>({family:0,rows:list.slice(at,at+9)});
  let scan=newScan();
  // One glance is not enough: the list may be moving.
  scan=addReading(scan,show(0));
  assert.equal(scanned(scan).length,0);
  for (const at of [0,3,3,6,6,2,2,0,0]) scan=addReading(scan,show(at));
  assert.deepEqual(scanned(scan),list);
  assert.equal(scan.parts[0].length,1);
  // Skipping past the overlap leaves two stretches, and reading the middle joins them.
  let gap=addReading(addReading(newScan(),show(0),true),{family:0,rows:list.slice(9)},true);
  assert.equal(gap.parts[0].length,2);
  gap=addReading(gap,show(5),true);
  assert.deepEqual([gap.parts[0].length,scanned(gap)],[1,list]);
});

test("창 크기별로 알맞은 배율부터 시도",()=>{
  assert.deepEqual([1080,1440,2160,1106,1471].map(h=>scalesFor(h)[0]),[1,.75,.5,1,.75]);
  assert.ok(scalesFor(900)[0]===1.2 && scalesFor(720,true).includes(Math.round(1112/720*10000)/10000));
  assert.ok(scalesFor(1350).includes(.8) && scalesFor(1620).includes(.6667));
});

test("계열만 찾았거나 읽을 수 없는 줄이 있으면 공유 배율을 고정하지 않는다",()=>{
  const item=gem(0,4,5,0,3,1,3);
  assert.equal(readablePanel(null),false);
  assert.equal(readablePanel({family:0,rows:["empty",item]}),false);
  assert.equal(readablePanel({family:0,rows:[item,"unsure"]}),false);
  assert.equal(readablePanel({family:0,rows:[item,"empty"]}),true);
});

test("공유 종료 후 교체안은 원본을 바꾸지 않고 읽지 못한 계열은 유지",()=>{
  const item=gem(0,4,5,0,3,1,3), chaos={...item,id:"keep",family:1 as const};
  const old=[...Array.from({length:30},(_,i)=>({...item,id:String(i)})),chaos];
  const before=structuredClone(old);
  assert.equal(scanReplacement(old,[[],[]]),undefined);
  const next=scanReplacement(old,[[[item,item]],[]]);
  assert.deepEqual(next?.map(g=>g.id),["s0-0","s0-1","keep"]);
  assert.deepEqual(next?.at(-1),chaos);
  assert.deepEqual(old,before);
});
