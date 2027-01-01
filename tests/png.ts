import { strict as assert } from "node:assert";
import { inflateSync } from "node:zlib";
import type { Gray } from "../lib/growth/vision";
import { toGray } from "../lib/growth/vision";

/** A plain 8-bit PNG, grey or RGBA. Enough for the sample sheets. */
export function decode(file:Buffer):Gray {
  const width=file.readUInt32BE(16), height=file.readUInt32BE(20), chunks:Buffer[]=[], bytes=file[25]===6?4:1;
  assert.ok(file[24]===8 && (file[25]===6 || file[25]===0) && file[28]===0);
  for (let at=8;at<file.length;) {
    const size=file.readUInt32BE(at);
    if (file.toString("latin1",at+4,at+8)==="IDAT") chunks.push(file.subarray(at+8,at+8+size));
    at+=size+12;
  }
  const raw=inflateSync(Buffer.concat(chunks)), line=width*bytes, out=new Uint8ClampedArray(line*height);
  for (let y=0;y<height;y++) {
    const filter=raw[y*(line+1)];
    for (let x=0;x<line;x++) {
      const a=x<bytes?0:out[y*line+x-bytes], b=y?out[(y-1)*line+x]:0, c=x<bytes||!y?0:out[(y-1)*line+x-bytes];
      const p=a+b-c, [pa,pb,pc]=[Math.abs(p-a),Math.abs(p-b),Math.abs(p-c)];
      const add=[0,a,b,(a+b)>>1,pa<=pb&&pa<=pc?a:pb<=pc?b:c][filter];
      out[y*line+x]=(raw[y*(line+1)+1+x]+add)&255;
    }
  }
  return bytes===4 ? toGray(out,width,height) : {data:new Uint8Array(out),width,height};
}
