let paused = false;
window.remoq.status((s) => {
  paused = !!s.paused;
  document.querySelector("#identity").textContent =
    (s.role
      ? (s.recovering ? "Reconnecting" : s.paused ? "Paused" : s.local ? "Your mouse" : s.control ? "Control" : "Viewing") + " · "
      : "") + s.name;
  const button = document.querySelector("#pause");
  if (button) button.disabled = s.recovering && paused;
  document.querySelector("#message").disabled = s.recovering;
  button.classList.toggle("held",paused);
  button.title=button.querySelector("span").textContent=paused?"Resume":"Pause";
  const call=document.querySelector("#call"), agent=s.role==="AI Agent";
  call.disabled=s.recovering || (!agent && (!s.canCall || paused));
  const agentLabel={sending:"Sending…",delivered:"Ringing",reported:"End call",unconfirmed:"No reply",declined:"Declined"};
  const calling=["ringing","joining","talking","sending","delivered","reported"].includes(s.voice);
  call.classList.toggle("on",calling);
  call.querySelector("span").textContent=agent?(agentLabel[s.voice]||"Call"):calling?"Hang up":s.voice==="failed"?"Retry call":"Call";
  call.title=agent?(calling?"End the request. Provider audio is controlled separately.":"Request voice from the connected agent"):!s.canCall?"Voice requires direct WebRTC":s.voice==="failed"?"Check microphone access":s.voice || "Call";
  const text=document.querySelector("#message");
  text.classList.toggle("on",!!s.message);
  text.title=s.message?"Guest · "+s.message:"Write a message without changing sharing";
});
document.addEventListener("click",e=>{
  const button=e.target.closest("button");
  if(e.isTrusted && button && !button.disabled)
    window.remoq.command(button.id==="pause" && paused?"resume":button.id);
});
