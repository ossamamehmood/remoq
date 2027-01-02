const button = document.querySelector("#open");
if(button && window.top===window){
  button.hidden=false;
  button.onclick=async event=>{
    if(!event.isTrusted || button.disabled)return;
    button.disabled=true;
    const ok=await chrome.runtime.sendMessage("request-voice").catch(()=>false);
    document.querySelector("#status").textContent=ok
      ?"Check the provider tab for microphone permissions and audio status."
      :"Chat unavailable. Sign in, select your original conversation and click Remoq Voice there again. Leave the panel open.";
    button.disabled=false;
  };
}
