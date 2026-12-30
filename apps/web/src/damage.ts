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
