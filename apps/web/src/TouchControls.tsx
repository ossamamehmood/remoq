import React, {useEffect, useRef, useState} from "react";
import type {Session} from "./session";

// The draft stays local until Send. Soft keyboards can replace whole words
// during composition and often emit no usable hardware key codes.
export default function TouchControls({session}:{session:Session}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), [session]);
  function press(key:string, glyph?:string) {
    session.transmit({op:"key", key, glyph, down:true});
    session.transmit({op:"key", key, down:false});
  }
  function send() {
    if (!value || busy || /[^ -~]/.test(value)) return;
    let index = 0;
    setBusy(true);
    function next() {
      const glyph = value[index++];
      const shifted = "!@#$%^&*()_+{}|:\"<>?~";
      const base = "1234567890-=[]\\;',./`";
      const key = base[shifted.indexOf(glyph)] ?? glyph.toLowerCase();
      if (glyph !== key) session.transmit({op:"key", key:"Shift", down:true});
      press(key, glyph);
      if (glyph !== key) session.transmit({op:"key", key:"Shift", down:false});
      if (index < value.length) timer.current = window.setTimeout(next, 40);
      else { setBusy(false); setValue(""); }
    }
    next();
  }
  return <div className="touch-controls" role="group" aria-label="Remote input controls">
    <input aria-label="Remote keyboard" placeholder="Type on desktop" autoCorrect="off"
      autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={80}
      value={value} disabled={busy} onChange={e=>setValue(e.target.value)} />
    <button disabled={busy || !value || /[^ -~]/.test(value)} onClick={send}>Send</button>
    { /[^ -~]/.test(value) && <span role="status">Use English letters, numbers and standard punctuation.</span> }
    {["Backspace","Enter","Tab","ArrowUp","ArrowDown"].map((key,i)=>
      <button key={key} aria-label={"Remote "+key} disabled={busy} onClick={()=>press(key)}>
        {["⌫","Enter","Tab","↑","↓"][i]}
      </button>)}
  </div>;
}
