// Simulated extension APIs. No real provider or stored browser account.
const vm=require("node:vm");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
let selected,request,binding,valid=true,started=0;
const visits=[];
const chrome={
  action:{onClicked:{addListener:f=>selected=f},setBadgeText:async()=>{}},
  runtime:{onMessage:{addListener:f=>request=f}},
  storage:{session:{get:async()=>({binding}),set:async value=>{binding=value.binding}}},
  scripting:{executeScript:async ({target,args})=>{
    if(!args)return;
    assert.equal(target.tabId,12);
    if(args[0]&&valid)started++;
    return [{result:valid}];
  }},
  tabs:{update:async id=>{visits.push(id);return {windowId:5}}},
  windows:{update:async id=>assert.equal(id,5)}
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../../voice/activate.js"),"utf8"),{chrome,URL});
const sender={url:"https://remoq.vercel.app/voice.html",frameId:0};
const call=()=>new Promise(resolve=>request("request-voice",sender,resolve));
(async()=>{
  assert.equal(await call(),false);
  await selected({id:12,url:"https://chatgpt.com/c/test"});
  assert.deepEqual(Object.keys(binding).sort(),["id","until"]);
  assert.equal(request("request-voice",{...sender,frameId:1},assert.fail),undefined);
  assert.equal(request("request-voice",{...sender,url:"https://example.org/"},assert.fail),undefined);
  valid=false;
  assert.equal(await call(),false);
  valid=true;
  assert.equal(await call(),true);
  binding.until=0;
  assert.equal(await call(),false);
  assert.deepEqual(visits,[12]);
  assert.equal(started,1);
  console.log("Voice selection, wrong sender, navigation and expiry checks passed");
})();
