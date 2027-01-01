import { addReading, newScan, prepareSamples, readablePanel, readFrame, scalesFor, toGray, type Reading, type Samples, type Scan, type Tracker } from "./gem-vision";

export type ScanRequest =
  /** Start over, or continue from the list the user already has. */
  | { kind:"reset"; parts?:Scan["parts"] }
  | { kind:"stop" }
  | { kind:"stream"; stream:ReadableStream<VideoFrame> }
  | { kind:"frame"; image:ImageBitmap }
  | { kind:"still"; image:ImageBitmap };
export type ScanUpdate = {
  parts:Scan["parts"]; unsure:number;
  /** The gem list is visible in the newest picture. */
  found:boolean;
  /** Set once per uploaded picture. */
  still?:boolean;
  /** Ready for the next video frame. */
  ready?:boolean;
  failed?:boolean;
};

const pause=60;
const canvas=new OffscreenCanvas(1,1);
const context=canvas.getContext("2d",{willReadFrequently:true})!;
let samples:Promise<Samples> | undefined;
let scan=newScan(), tracker:Tracker={}, running=0;
type Area={x:number;y:number;width:number;height:number};
let frame:{width:number;height:number;scale:number;misses:number;panel?:Area}={width:0,height:0,scale:0,misses:0};

const post=(update:ScanUpdate)=>self.postMessage(update);
const send=(found:boolean, extra:Partial<ScanUpdate>={})=>post({parts:scan.parts,unsure:scan.unsure,found,...extra});

/** Copies one area, given in scaled pixels, of a picture. */
function pixels(image:CanvasImageSource, scale:number, {x,y,width,height}:Area) {
  canvas.width=width; canvas.height=height;
  context.imageSmoothingQuality="high";
  context.drawImage(image,x/scale,y/scale,width/scale,height/scale,0,0,width,height);
  return toGray(context.getImageData(0,0,width,height).data,width,height);
}

function load() {
  return samples??=(async()=>{
    const res=await fetch(new URL("/arkgrid/gem-text-ko.png",self.location.origin));
    if (!res.ok) throw new Error("gem samples "+res.status);
    const image=await createImageBitmap(await res.blob());
    return prepareSamples(pixels(image,1,{x:0,y:0,width:image.width,height:image.height}));
  })();
}

async function readVideo(image:CanvasImageSource, width:number, height:number) {
  const set=await load();
  if (width!==frame.width || height!==frame.height) {
    frame={width,height,scale:0,misses:0};
    tracker={};
  }
  const scales=scalesFor(height), scale=scales[frame.scale], soft=scale===1 ? 0 : .1;
  const full={x:0,y:0,width:Math.round(width*scale),height:Math.round(height*scale)};
  // Once found, copying and reading only the panel leaves the game more time.
  let reading=frame.panel ? readFrame(pixels(image,scale,frame.panel),set,tracker,soft) : null;
  if (!reading) {
    frame.panel=undefined;
    tracker={};
    reading=readFrame(pixels(image,scale,full),set,tracker,soft);
    if (reading && tracker.anchor) {
      const {x,y,score}=tracker.anchor, left=Math.max(0,x-300), top=Math.max(0,y-10);
      frame.panel={x:left,y:top,width:Math.min(full.width-left,480),height:Math.min(full.height-top,810)};
      tracker.anchor={x:x-left,y:y-top,score};
    }
  }
  if (reading) scan=addReading(scan,reading);
  if (readablePanel(reading)) {
    frame.misses=0;
  } else if (++frame.misses>2) {
    frame={width,height,misses:0,scale:(frame.scale+1)%scales.length};
    tracker={};
    scan.last="";
  }
  send(!!reading);
}

// One picture gets every scale, because a shared picture may have been resized.
async function readStill(image:ImageBitmap) {
  const set=await load(), {width,height}=image;
  let best:Reading | undefined, most=0;
  for (const scale of scalesFor(height,true)) {
    const reading=readFrame(pixels(image,scale,{x:0,y:0,width:Math.round(width*scale),height:Math.round(height*scale)}),set,{},.1);
    const count=reading?.rows.filter(r=>typeof r!=="string").length??0;
    if (count>most) { best=reading!; most=count; }
    if (best && !best.rows.includes("unsure")) break;
  }
  image.close();
  if (best) scan=addReading(scan,best,true);
  send(!!best,{still:true,unsure:best ? scan.unsure : 0});
}

async function follow(stream:ReadableStream<VideoFrame>) {
  const turn=++running, reader=stream.getReader();
  let last:VideoFrame | undefined, next:ReturnType<typeof reader.read> | undefined;
  while (turn===running) {
    next??=reader.read();
    // A still screen sends no new frames, so look at the newest one again.
    const result=await Promise.race([next,new Promise<undefined>(done=>setTimeout(done,150))]);
    if (turn!==running) break;
    if (result) {
      next=undefined;
      if (result.done) break;
      last?.close();
      last=result.value;
    }
    if (last) await readVideo(last,last.displayWidth,last.displayHeight);
    await new Promise(done=>setTimeout(done,pause));
  }
  last?.close();
  // Frames that arrive while stopping still have to be released.
  void next?.then(({value})=>value?.close(),()=>{});
  await reader.cancel().catch(()=>{});
}

let queue=Promise.resolve();
self.onmessage = (event:MessageEvent<ScanRequest>) => {
  const message=event.data;
  if (message.kind==="stop") running++;
  else if (message.kind==="reset") queue=queue.then(()=>{ running++; scan={...newScan(),...(message.parts && {parts:message.parts})}; tracker={}; });
  else if (message.kind==="stream") queue=queue.then(()=>{ void follow(message.stream).catch(()=>send(false,{failed:true})); });
  else if (message.kind==="still") queue=queue.then(()=>readStill(message.image));
  else queue=queue.then(async()=>{
    await readVideo(message.image,message.image.width,message.image.height);
    message.image.close();
    await new Promise(next=>setTimeout(next,pause));
    post({parts:scan.parts,unsure:scan.unsure,found:!!tracker.anchor,ready:true});
  });
  queue=queue.catch(()=>send(false,{failed:true}));
};
