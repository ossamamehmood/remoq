// Compare the captured pixels, never the lossy decoded copy. Include a small
// border so that text edges don't land on a chroma subsampling boundary.
export function damage(a: Uint32Array, b: Uint32Array, width: number) {
  const height = a.length / width;
  let left = width, right = -1, top = height, bottom = -1;
  for (let y = 0, row = 0; y < height; y++, row += width) {
    let x = 0;
    while (x < width && a[row+x] === b[row+x]) x++;
    if (x === width) continue;
    left = Math.min(left, x);
    top = Math.min(top, y);
    bottom = y;
    let end = width - 1;
    while (end > x && a[row+end] === b[row+end]) end--;
    right = Math.max(right, end);
  }
  if (right < 0) return;
  const x = Math.max(0, (left - 2) & ~1);
  const y = Math.max(0, (top - 2) & ~1);
  return {x, y, w: Math.min(width, right+3)-x, h: Math.min(height, bottom+3)-y};
}

// Tiny opaque changes (carets, highlights, simple pointers) are cheaper as
// exact RGB rectangles than an image codec. Fall back for complex content.
type Rect = {x:number; y:number; w:number; h:number};
export function fills(before:Uint32Array, pixels:Uint32Array, width:number, box:Rect) {
  // A focus change may repaint only window borders, with a large
  // bounding box. Limit each wire rectangle, not its enclosing box.
  const runs:(Rect & {color:number})[]=[];
  for (let y=box.y; y<box.y+box.h; y++) {
    const row=y*width;
    for (let x=box.x; x<box.x+box.w;) {
      const color=pixels[row+x];
      if (before[row+x]===color) { x++; continue; }
      const start=x++;
      while (x<box.x+box.w && pixels[row+x]===color && before[row+x]!==color) x++;
      let merged=false;
      for (let i=runs.length-1;i>=0;i--) {
        const r=runs[i];
        if (r.x===start && r.w===x-start && r.color===color && r.y+r.h===y && r.w*(r.h+1)<=131072) {
          r.h++;
          merged=true;
          break;
        }
      }
      if (!merged) {
        if (runs.length>=8) return;
        runs.push({x:start,y,w:x-start,h:1,color});
      }
    }
  }
  if (!runs.length) return;
  const out=new Uint8Array(1+runs.length*11);
  out[0]=1;
  const view=new DataView(out.buffer);
  const rgba=new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength);
  let offset=1;
  for (const r of runs) {
    const i=(r.y*width+r.x)*4;
    if (rgba[i+3]!==255) return;
    for(const value of [r.x,r.y,r.w,r.h]) {view.setUint16(offset,value);offset+=2;}
    out.set(rgba.subarray(i,i+3),offset);
    offset+=3;
  }
  return out;
}

export function drawFills(canvas:HTMLCanvasElement, data:Uint8Array) {
  if (!data.length || data.length>88 || data.length%11) throw Error("Invalid changes");
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const ctx=canvas.getContext("2d")!;
  for(let i=0;i<data.length;i+=11) {
    const x=view.getUint16(i), y=view.getUint16(i+2), w=view.getUint16(i+4), h=view.getUint16(i+6);
    if (!w || !h || w*h>131072 || x+w>canvas.width || y+h>canvas.height)
      throw Error("Invalid change bounds");
    ctx.fillStyle="rgb("+data[i+8]+","+data[i+9]+","+data[i+10]+")";
    ctx.fillRect(x,y,w,h);
  }
}
