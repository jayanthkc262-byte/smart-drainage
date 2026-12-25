// Depth alarms are independent of the blockage rule and operator review.
const projectName='SMART CITY DRAINAGE MONITORING SYSTEM WITH REAL-TIME BLOCKAGE DETECTION USING IoT AND MULTI-SENSOR FUSION'
let maxDepth=45,levelSeen=null,silenced=false,notifiedAt=-Infinity,audioCtx
function levelEvents(rows,node){
 let hit=null,cleared=null
 const events=[]
 for(const r of rows){
   if(r.t<0||r.depth==null)continue
   if(!hit&&r.depth>=maxDepth){
     hit=r;cleared=null
     events.push({t:r.t,name:'Maximum level reached',body:r.depth+' cm depth at '+node.id+' meets the '+maxDepth+' cm limit.',kind:'bad'})
   }else if(hit&&r.depth<=maxDepth-3){
     cleared=r;hit=null
     events.push({t:r.t,name:'Below reset level',body:'Water depth fell to '+r.depth+' cm. Alarm rearmed.',kind:'ok'})
   }
 }
 return {hit,cleared,events}
}
function meter(){
 return card('Water level','<div id="gauge"></div><div id="limits"></div><button class="alarmSettings" data-act="levels">'+ico('inbox')+' Configure notifications</button>',
 '<span id="limitLabel"></span>','meter')
}
function gauge(s){
 const depth=s.off?null:s.last.depth,pct=depth==null?null:depth*2
 const color=s.level.hit?'var(--bad)':s.kind==='warn'?'var(--warn)':'var(--accent)'
 const path='M36 157A124 124 0 0 1 284 157'
 let ticks=''
 for(let n=0;n<=50;n++){
   const angle=Math.PI*n/50
   const pos=d=>[160-d*Math.cos(angle),157-d*Math.sin(angle)]
   const p=pos(111),q=pos(n%5?106:101)
   ticks+='<path d="M'+p+' L'+q+'" stroke="currentColor" stroke-width="'+(n%5?1:2)+'"/>'
 }
 const th=Math.PI*maxDepth/50
 const marker=d=>[160-d*Math.cos(th),157-d*Math.sin(th)]
 $('#gauge').innerHTML='<svg viewBox="0 0 320 193" role="img" aria-label="Depth '+(depth==null?'unknown':depth+' cm')+'"><g fill="none" stroke-width="12"><path stroke="var(--line)" d="'+path+'"/><path stroke="var(--bad)" opacity=".65" d="'+path+'" pathLength="100" stroke-dasharray="0 '+maxDepth*2+' 100 0"/><path stroke="'+color+'" d="'+path+'" pathLength="100" stroke-dasharray="'+(pct||0)+' 100"/></g><g color="var(--sub)">'+ticks+'</g><path d="M'+marker(108)+' L'+marker(141)+'" stroke="var(--bad)" stroke-width="3"/><g text-anchor="middle" fill="var(--sub)" font-size="13"><text x="36" y="178">0</text><text x="284" y="178">50</text><text x="160" y="17">25</text><text x="160" y="164">'+(pct==null?'NO DATA':pct+'% FULL')+'</text><text x="160" y="136" font-size="46" font-weight="bold" fill="var(--fg)">'+(depth??'—')+'<tspan font-size="18"> cm</tspan></text></g></svg>'
 $('#limits').innerHTML='<div>Air gap <b>'+num(s.off?null:s.last.gap)+' cm</b></div><div>Max. level <b>'+maxDepth+' cm</b></div><div>To limit <b>'+(depth==null?'—':Math.max(0,maxDepth-depth))+' cm</b></div>'
 $('#limitLabel').innerHTML=s.level.hit?'<b class="bad">Alarm</b>':depth==null?'<b class="warn">Unknown</b>':'<span class="ok">Monitoring</span>'
 const rule=$('.threshold')
 rule.style.bottom='calc('+maxDepth*2+'% - 1px)';rule.textContent='LIMIT '+maxDepth+' cm'
}
function hasGrant(){return 'Notification' in window&&Notification.permission==='granted'}
async function notifyLevel(msg,test=false){
 if(!hasGrant())return false
 try{
  const title=test?'Drainage · Test notification':'Demo replay · Maximum level reached'
  const opts={body:msg,tag:'drainage-demo',silent:true}
  if('serviceWorker' in navigator&&location.protocol==='https:'){
    await navigator.serviceWorker.register('../notice-sw.js')
    const sw=await navigator.serviceWorker.ready
    await sw.showNotification(title,opts)
  }else new Notification(title,opts)
  return true
 }catch{return false}
}
function tone(){
 try{
  if(!audioCtx)audioCtx=new AudioContext()
  audioCtx.resume()
  for(const d of [0,.3]){
    const osc=audioCtx.createOscillator(),gain=audioCtx.createGain(),t=audioCtx.currentTime+d
    osc.frequency.value=740;gain.gain.setValueAtTime(.045,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.2)
    osc.connect(gain).connect(audioCtx.destination);osc.start(t);osc.stop(t+.21)
  }
 }catch{}
}
function updateAlarm(){
 const a=all.find(x=>x.level.hit)||all.find(x=>x.level.events.length)
 const latest=a?.level.events.filter(e=>e.name==='Maximum level reached').at(-1)
 const h=a?.level.hit||a?.rows.find(r=>r.t===latest?.t)
 const key=h?a.node.id+'-'+h.t:null
 if(key!==levelSeen){
    levelSeen=key;silenced=false
    if(h&&playing&&Date.now()-notifiedAt>30000){
       notifiedAt=Date.now()
       if(pref('tone')==='yes')tone()
       if(pref('desktop')==='yes')notifyLevel(a.node.id+' · '+h.depth+' cm ≥ '+maxDepth+' cm at '+formatTime(h.t)+'. Synthetic replay only.')
    }
 }
 if(h&&!silenced){
    const msg=a.node.id+' · Maximum level reached at '+formatTime(h.t)+' · '+h.depth+' cm ≥ '+maxDepth+' cm'
    $('#alarm').innerHTML='<div class="alarmStrip">'+ico('inbox',21)+'<b>'+msg+'</b>'+(!a.level.hit?'<span>Level has since receded</span>':(a.off||a.last.depth==null)?'<span>Current depth unknown</span>':'')+(silenced?'<span>Seen</span>':button('silence','Mark seen'))+'</div>'
    at('inbox').classList.add('notify')
 }else $('#alarm').innerHTML=''
}
function levelSettings(){
 modal('Maximum-level notifications','<p>Demo replay · all eight fictional nodes · 50 cm reference height. The alarm triggers when a valid depth reaches or exceeds the limit, even without a blockage.</p><form id="levelForm"><label>Maximum water depth (cm)<input id="maximum" type="number" min="25" max="50" step="1" required value="'+maxDepth+'"></label><button class="primary">Save limit</button></form><p id="levelInfo" role="status"></p><label><input type="checkbox" id="sound" '+(pref('tone')==='yes'?'checked':'')+'> Play an audible tone during replay</label><hr><h3>Browser notifications</h3><p>Optional on this browser while the replay runs. Your device may also require notification permission. In-page alarms always work.</p>'+button('enable',pref('desktop')==='yes'&&hasGrant()?'Disable notifications':'Enable notifications','inbox')+' '+button('test','Test notification')+'<div id="delivery" role="status"></div><hr><h3>Test the alarm</h3><p>Jump to 00:35 and play through the 46 cm peak. Limits above 46 cm will not trigger. The alarm resets 3 cm below the limit. Sound and system notifications have a 30-second cooldown.</p>'+button('leveltest','Run maximum-level test','replay','primary'))
 const feedback=()=>$('#levelInfo').textContent='Active limit '+maxDepth+' cm · resets at '+(maxDepth-3)+' cm.'
 feedback()
 $('#levelForm').onsubmit=e=>{e.preventDefault();maxDepth=+$('#maximum').value;pref('limit',maxDepth);feedback();update()}
 $('#sound').onchange=e=>{pref('tone',e.target.checked?'yes':'no');if(e.target.checked)tone()}
}
async function enableBrowser(b){
 if(pref('desktop')==='yes'&&hasGrant()){pref('desktop','no');b.textContent='Enable notifications';$('#delivery').textContent='System notifications off.';return}
 let granted=false
 try{granted=location.protocol!=='file:'&&'Notification' in window&&(await Notification.requestPermission())==='granted'}catch{}
 pref('desktop',granted?'yes':'no')
 if($('#delivery'))$('#delivery').textContent=granted?'Permission granted. Use Test notification to check your device.':'Browser notifications blocked or unavailable. Use the HTTPS site and allow notifications in site settings. Dashboard alarms remain active.'
 if(granted)b.textContent='Disable notifications'
}
