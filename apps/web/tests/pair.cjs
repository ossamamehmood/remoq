// Run against the loopback-only PeerServer described in docs/sessions.
const {chromium}=require("playwright")
const assert=require("node:assert/strict")
;(async()=>{
const url='http://127.0.0.1:5178/#connect'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-background-timer-throttling']})
try{
const h=await browser.newPage(),g=await browser.newPage()
for(const p of [h,g]){
 p.setDefaultTimeout(14000)
 p.on('pageerror',e=>console.error(e))
 p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,160))})
}
await h.addInitScript(()=>{
 window.captures=0
 navigator.mediaDevices.getDisplayMedia=async()=>{
 window.captures++
 const canvas=document.createElement('canvas')
 canvas.width=800;canvas.height=450
 const c=canvas.getContext('2d')
 setInterval(()=>{c.fillStyle='#bcff55';c.fillRect(0,0,800,450);c.fillStyle='black';c.fillText('Test '+Date.now(),100,200)},80)
 return window.synthetic=canvas.captureStream(12)
 }
})
await Promise.all([h.goto(url),g.goto(url)])
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
async function pair(role,bad=false){
 await click(h,'Create invitation')
 const id=await h.getByLabel('Your ID',{exact:true}).inputValue()
 const secret=await h.getByLabel('One-time password',{exact:true}).inputValue()
 await click(g,role)
 await g.getByLabel('Connection ID').fill(id)
 await g.getByLabel('One-time password').fill(bad?'0'.repeat(32):secret)
 await click(g,'Connect')
}
try{
await pair('AI Agent',true)
await h.getByText(/Connection failed/).waitFor()
await g.getByLabel('Connection ID').waitFor()
console.log('Invalid password rejected')
await pair('Human')
await click(h,'Decline')
await g.getByLabel('Connection ID').waitFor()
assert.equal(await h.evaluate(()=>window.captures),0)
console.log('Decline before capture passed')
for(const role of ['Human','AI Agent']){
 await pair(role)
 await h.getByText(role+' requests access').waitFor()
 await click(h,'Approve and choose screen')
 await g.waitForFunction(()=>document.querySelector('video')?.videoWidth===800)
 await click(h,'Pause')
 await g.getByText('Host paused sharing.').waitFor()
 assert.equal(await h.evaluate(()=>window.synthetic.getVideoTracks()[0].enabled),false)
 await click(h,'Resume')
 await g.getByText('Live · view only').waitFor()
 await h.keyboard.press('Control+Shift+X')
 await g.getByLabel('Connection ID').waitFor()
 assert.equal(await h.evaluate(()=>window.synthetic.getVideoTracks()[0].readyState),'ended')
 console.log(role,'pair, stream, pause, resume and disconnect passed')
}
}catch(e){for(const p of [h,g])console.log((await p.locator('main').innerText()).slice(0,350));throw e}
}finally{await browser.close()}
})()
