// Emit the same physical key sequence for both legacy and compact input.
export function typeGlyph(glyph:string, emit:(event:object)=>void) {
  if (!/^[ -~]$/.test(glyph)) return;
  const shifted = "!@#$%^&*()_+{}|:\"<>?~";
  const base = "1234567890-=[]\\;',./`";
  const key = base[shifted.indexOf(glyph)] ?? glyph.toLowerCase();
  if (glyph !== key) emit({op:"key",key:"Shift",down:true});
  emit({op:"key",key,glyph,down:true});
  emit({op:"key",key,down:false});
  if (glyph !== key) emit({op:"key",key:"Shift",down:false});
}
