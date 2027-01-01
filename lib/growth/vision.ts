// Finds small samples in a picture of the screen (normalized cross-correlation).

export type Gray = { data:Uint8Array; width:number; height:number };
export type Sample = { data:Float32Array; width:number; height:number; norm:number };
export type Rect = { x:number; y:number; width:number; height:number };
export type Match = { x:number; y:number; score:number };
export function toGray(rgba:Uint8ClampedArray, width:number, height:number):Gray {
  const data=new Uint8Array(width*height);
  for (let i=0,j=0;i<data.length;i++,j+=4) data[i]=(rgba[j]*4899+rgba[j+1]*9617+rgba[j+2]*1868+8192)>>14;
  return {data,width,height};
}

export function sample(image:Gray, {x,y,width,height}:Rect):Sample {
  const data=new Float32Array(width*height);
  let sum=0;
  for (let j=0;j<height;j++) for (let i=0;i<width;i++) sum+=data[j*width+i]=image.data[(y+j)*image.width+x+i];
  const mean=sum/data.length;
  let norm=0;
  for (let i=0;i<data.length;i++) { data[i]-=mean; norm+=data[i]*data[i]; }
  return {data,width,height,norm};
}

export function shrink(image:Gray, by:number):Gray {
  const width=Math.floor(image.width/by), height=Math.floor(image.height/by);
  const data=new Uint8Array(width*height);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    let sum=0;
    for (let j=0;j<by;j++) for (let i=0;i<by;i++) sum+=image.data[(y*by+j)*image.width+x*by+i];
    data[y*width+x]=Math.round(sum/(by*by));
  }
  return {data,width,height};
}

export function scoreAt(image:Gray, t:Sample, x:number, y:number) {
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

export function clip(image:Gray, r:Rect):Rect {
  const x=Math.max(0,Math.round(r.x)), y=Math.max(0,Math.round(r.y));
  return {x,y,width:Math.min(image.width,Math.round(r.x+r.width))-x,height:Math.min(image.height,Math.round(r.y+r.height))-y};
}

export function find(image:Gray, t:Sample, area:Rect):Match {
  const r=clip(image,area);
  let best:Match={x:r.x,y:r.y,score:-1};
  for (let y=r.y;y<=r.y+r.height-t.height;y++) for (let x=r.x;x<=r.x+r.width-t.width;x++) {
    const score=scoreAt(image,t,x,y);
    if (score>best.score) best={x,y,score};
  }
  return best;
}

export type Named<K> = Match & { key:K; lead:number };
/** With `at`, look only within a few pixels of where the last picture had this field. */
export function choose<K>(image:Gray, options:[K,Sample][], area:Rect, at?:{x:number;y:number}):Named<K> {
  let best:Named<K> | null=null, second=-1;
  for (const [key,t] of options) {
    const m=find(image,t,at ? {x:at.x-3,y:at.y-3,width:t.width+6,height:t.height+6} : area);
    if (!best || m.score>best.score) { second=best?.score??-1; best={...m,key,lead:0}; }
    else if (m.score>second) second=m.score;
  }
  return {...best!,lead:best!.score-second};
}
