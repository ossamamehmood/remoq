import React, {useState} from "react";
import type {Session} from "./session";

export default function TouchControls({session,busy}:{session:Session;busy:boolean}) {
  const [value,setValue]=useState("");
  const [error,setError]=useState("");
  const supported=session.hasReceipts;
  function press(key:string) {
    for (const down of [true,false]) session.transmit({op:"key",key,down,mods:0});
  }
  function send(){
    if(!value || busy)return;
    if(!session.sendText(value)){
      setError("Not sent. Check the connection, remove control characters or split text over 32,768 characters.");
      return;
    }
    setError("");
    setValue("");
  }
  return <div className="touch-controls" role="group" aria-label="Remote input controls">
    <textarea aria-label="Remote keyboard" placeholder="Type or paste text for the focused app" autoCorrect="off"
      autoComplete="off" autoCapitalize="off" spellCheck={false} rows={2}
      value={value} disabled={busy || !supported} onChange={e=>setValue(e.target.value)} />
    <button disabled={busy || !value || !supported} onClick={send}>Send</button>
    {!supported && <span role="alert">Update the host app for confirmed text delivery.</span>}
    {error && <span role="alert">{error}</span>}
    {value && <span>Check the focused app before sending. Line breaks press Enter and tabs may change focus.</span>}
    {["Backspace","Delete","Enter","Tab","ArrowUp","ArrowDown"].map((key,i)=>
      <button key={key} aria-label={"Remote "+key} disabled={busy} onClick={()=>press(key)}>
        {["⌫","Del","Enter","Tab","↑","↓"][i]}
      </button>)}
  </div>;
}
