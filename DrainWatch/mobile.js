'use strict'
// Local alarm preferences belong to this browser. Pairing is optional and separate.
const alertOrigin='https://drainwatch-network.flatpike129.chatgpt.site'
const mobileClock=()=>Math.floor(Date.now()/1000)
const appleMobile=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
const needsInstall=()=>appleMobile()&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches
const enabledHere=()=>hasGrant()&&pref('desktop')==='yes'
const stationLabel=i=>chooseLabel(net.nodes[i])
const canRelay=()=>location.origin===alertOrigin||(['localhost','127.0.0.1'].includes(location.hostname)&&!document.querySelector('meta[name=drainwatch-local]'))
const alertIssues={
 offline:'Pairing is unavailable. Open the published dashboard on both devices or try again later.',
 unavailable:'This code expired, was already used or the link was removed. Create a new code on the laptop.',
 busy:'Too many active links. Wait a few minutes and try again.',
 cooldown:'Wait eight seconds before repeating a phone test.',
 unsupported:'This browser cannot receive background push. Keep the phone dashboard visible.',
 storage:'Allow site storage to remember your connection on this device.'
}
const deliveryInfo={
 quiet:'Recorded in history. Repeat push suppressed.',filtered:'This alert category is off on the paired phone.',
 page:'Saved for the paired phone. Keep its dashboard visible to receive the pop-up.',
 sending:'Contacting the push provider…',
 accepted:'Push provider accepted the alert. Check the phone to confirm delivery.',
 failed:'The push service could not deliver. Open the phone dashboard to see the alert.',
 expired:'Phone subscription expired. Enable notifications again on the phone.'
}
let link=null,relayConfig=null,pairPoll=0,polling=false,alertTab='',entryCode='',popupTimer,lastResult=''
try{
 const cached=JSON.parse(pref('phone')||'null')
 if(cached&&cached.expires>mobileClock()&&/^[A-Za-z0-9_-]{43}$/.test(cached.token)&&['send','receive'].includes(cached.role))link=cached
}catch{}
const phoneReceiver=()=>link?.role==='receive'&&link.expires>mobileClock()
function remember(value){
 const encoded=JSON.stringify(value)
 pref('phone',encoded)
 if(value&&pref('phone')!==encoded)throw Error('storage')
 link=value
}
function mobilePopup(title,body,kind='test',index=null){
 let box=$('#mobilePopup')
 if(!box){
  box=document.createElement('section');box.id='mobilePopup';box.setAttribute('role','alert')
  box.setAttribute('popover','manual')
 }
 if(typeof box.hidePopover==='function'&&box.matches(':popover-open'))box.hidePopover()
 const supported=typeof box.showPopover==='function'
 ;(dialogs.open?dialogs:document.body).append(box)
 box.className=kind
 box.innerHTML='<span class="popSymbol">'+ico('inbox',20)+'</span><div><b></b><div></div></div>'+iconBtn('hideMobile','Dismiss notification','close')
 box.querySelector('b').textContent=title
 box.querySelector('div div').textContent=body
 box.querySelector('button').onclick=()=>box.remove()
 if(Number.isInteger(index)){
  const inspect=document.createElement('button');inspect.textContent='Inspect station';inspect.className='link'
  inspect.onclick=()=>{box.remove();choose(index)}
  box.querySelector('div').append(inspect)
 }
 if(supported)box.showPopover()
 clearTimeout(popupTimer);popupTimer=setTimeout(()=>box.remove(),kind==='test'?7500:16000)
}
function mobileState(){
 if(needsInstall())return ['Install on iPhone','In Safari, tap Share → Add to Home Screen. Open DrainWatch from that icon, then tap Enable notifications.']
 if(!isSecureContext||location.protocol==='file:')return ['Page only','Open the HTTPS dashboard on your phone for system notifications.']
 if(!('Notification' in window))return ['Page only','Use a supported browser such as Chrome on Android. In-app browsers may block system alerts.']
 if(Notification.permission==='denied')return ['Permission blocked','Allow notifications in this site’s browser permissions and in your phone settings. Then try again.']
 if(enabledHere())return ['Enabled','Banners and sounds follow your device settings. Use Test pop-up to check this device.']
 return ['Off','Allow notifications on this device to see a system banner. You can test an in-page pop-up without permission.']
}
function markMobile(){
 const b=$('#mobileButton')
 if(!b)return
 b.classList.toggle('active',enabledHere()||!!link)
 b.title=link?.paired?'Phone paired':mobileState()[0]+' · Mobile alerts'
}
function delivery(text){const el=$('#delivery');if(el)el.textContent=text}
async function serviceRegistration(){
 if(!('serviceWorker' in navigator)||!isSecureContext||location.protocol==='file:')throw Error('unsupported')
 const reg=await navigator.serviceWorker.register('./notice-sw.js')
 if(reg.active)return reg
 return Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('unsupported')),5200))])
}
async function systemPopup(title,body,tag,data){
 if(!enabledHere())return false
 const settings={body,tag,icon:'./drain-192.png',data}
 try{
  const reg=await serviceRegistration()
  await reg.showNotification(title,settings)
  return true
 }catch{
  try{new Notification(title,settings);return true}catch{return false}
 }
}
async function testHere(){
 const body=stationLabel(selected)+' · Test only. Your limit is '+net.limit+' cm. No incident was created.'
 mobilePopup('DrainWatch · Test notification',body)
 if(!enabledHere()){delivery('In-page test shown. Enable notifications for a system banner.');return}
 delivery('Requesting a system banner…')
 const ok=await systemPopup('DrainWatch · Test notification',body,'dw-local-test',{test:true})
 delivery(ok?'Browser accepted the test. If no banner appeared, check notification settings and Do Not Disturb.':'Only the in-page pop-up worked. Check your browser, notification settings and secure connection.')
}
async function allowHere(){
 const wasOn=enabledHere()
 if(wasOn){
  if(phoneReceiver()&&link.push){
   try{await updateBackground(null)}
   catch{delivery('Could not turn off paired push. Reconnect and try again, or block notifications in your device settings.');return}
  }
  pref('desktop','no')
  try{const reg=await navigator.serviceWorker.getRegistration();await (await reg?.pushManager?.getSubscription())?.unsubscribe()}catch{}
  levels('local');delivery('System notifications turned off on this device.');return
 }
 if(needsInstall()||!isSecureContext||!('Notification' in window)||location.protocol==='file:'){
  delivery(mobileState()[1]);return
 }
 try{
  if(!hasGrant())await Notification.requestPermission()
  if(!hasGrant()){levels('local');delivery('Permission was not granted. In-page alarms are still available.');return}
  pref('desktop','yes')
  if(!enabledHere())throw Error('storage')
  if(phoneReceiver()&&!link.push){
   const subscription=await subscribePhone()
   if(subscription)await updateBackground(subscription)
  }
  levels('local');await testHere()
  if(phoneReceiver()&&!link.push)delivery(alertIssues.unsupported)
 }catch(err){levels('local');delivery(alertIssues[err.message]||'Permission is unavailable here. In-page alarms are still available.')}
}
function levels(tab='local'){
 if(typeof tab!=='string')tab='local'
 alertTab=tab
 const state=mobileState()
 const a='<div class="mobileBody"><div class="alertTabs"><button data-mobile="local" aria-pressed="'+(tab==='local')+'">'+ico('inbox',17)+'This device</button><button data-mobile="pair" aria-pressed="'+(tab==='pair')+'">'+ico('mobile',17)+(link?.paired?'Paired devices':'Pair phone')+'</button></div>'
 const summary='<div class="alertStatus"><span>'+ico('mobile',23)+'</span><div><h3>System notifications</h3><b class="statusFlag">'+state[0]+'</b></div></div><p>'+state[1]+'</p>'
 const buttons='<div class="alertBtns"><button class="ask" data-mobile="permission">'+(enabledHere()?'Disable notifications':'Enable notifications')+'</button><button data-mobile="preview">Test pop-up</button></div>'
 const limit='<hr><div class="maxRow"><h3>Maximum water level</h3><span>Simulation</span></div><form id="levelForm"><label>Depth (cm)<input type="number" id="maximum" min="25" max="50" required value="'+net.limit+'"></label><button class="clear">Save limit</button></form><p role="status" id="feedback"></p><label class="toggle"><input id="sound" type="checkbox" '+(pref('tone')==='yes'?'checked':'')+'> Audible alert on this page</label><hr><h3>Test rising water</h3><p>Close the outlet at '+stationLabel(selected)+' and raise rain to 95 mm/h. Use Clear debris to release water.</p>'+button('leveltest','Run maximum-level test','depth','block')
 const receiver=phoneReceiver()
 const help='<p class="alertHelp">'+(receiver?'Receiving alerts for '+stationLabel(link.station)+' from the paired laptop. Local simulations stay separate.':"Keep this dashboard running for local alerts. To receive laptop alerts on your phone, choose Pair phone.")+'</p>'
 const local=summary+buttons+'<div id="delivery" role="status"></div>'+help+(receiver?'<div id="receivedInfo"></div><button class="clear" data-mobile="pair">Manage paired phone</button>':limit)
 modal('Mobile alerts',a+(tab==='local'?local:'<div id="pairArea"></div><div id="delivery" role="status"></div>')+'</div>')
 markMobile()
 if(tab==='pair'){pairScreen();return}
 if(receiver){showReceived();return}
 const saved=()=>$('#feedback').textContent='Limit '+net.limit+' cm across 180 sites. Alerts reset at '+(net.limit-3)+' cm. Repeated banners for each alert type pause for 30 seconds. New events still appear in history.'
 saved()
 $('#levelForm').onsubmit=e=>{e.preventDefault();net.setLimit(+$('#maximum').value);pref('limit',net.limit);saved();update()}
 $('#sound').onchange=e=>{pref('tone',e.target.checked?'yes':'no');if(e.target.checked)tone()}
}
async function mobileAPI(action,data){
 if(!canRelay())throw Error('offline')
 try{
  const res=await fetch('./api/phone/'+action,{cache:'no-store',signal:AbortSignal.timeout(11000),...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})})
  const result=await res.json()
  if(!res.ok)throw Error(result.error)
  if(action==='config'&&result.service!=='DrainWatch')throw Error('offline')
  return result
 }catch(err){throw Error(Object.hasOwn(alertIssues,err.message)?err.message:'offline')}
}
async function subscribePhone(){
 if(!enabledHere())return null
 try{
  const cfg=relayConfig||await mobileAPI('config')
  if(!cfg?.key||!('PushManager' in window))return null
  const reg=await serviceRegistration()
  const key=Uint8Array.from(atob(cfg.key.replace(/-/g,'+').replace(/_/g,'/')),v=>v.charCodeAt(0))
  const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
  return sub.toJSON()
 }catch{return null}
}
async function updateBackground(subscription){
 const {push}=await mobileAPI('delivery',{token:link.token,subscription})
 remember({...link,push})
}
function showReceived(){
 const el=$('#receivedInfo')
 if(!el||!phoneReceiver())return
 const msg=link.latest
 el.hidden=!msg
 if(msg)el.textContent=msg.title+' · '+msg.body+' · '+whenIST(msg.t)
}
function pairScreen(){
 const area=$('#pairArea')
 if(!area)return
 if(!canRelay()){
  area.innerHTML='<h3>Connect from the published dashboard</h3><p>Pairing needs the online relay. Local files support in-page alerts.</p><a class="link" href="'+alertOrigin+'/#alerts">Open online Mobile alerts</a>'
  return
 }
 if(!link){
  const receive='<h3>On your phone</h3><p>Enter the one-time code from your own laptop. Only pair a device you trust.</p><label class="toggle"><input id="moreEvents" type="checkbox" checked>Include blockages, overflow, sensor faults and recoveries</label><form id="joinForm"><input aria-label="Pairing code" placeholder="Pairing code" autocomplete="off" spellcheck="false" required maxlength="24"><button class="ask">Pair phone</button></form>'
  const create='<h3>On your laptop</h3><p>Share station alerts for <b>'+stationLabel(selected)+'</b>. Keep this simulation running. The phone can use a different network.</p><button class="ask" data-mobile="create">'+ico('mobile')+'Create pairing code</button>'
  area.innerHTML=(needsInstall()?'<p class="alertHelp">'+mobileState()[1]+' You can also pair in page-only mode.</p>':'')+(entryCode||innerWidth<650?receive+'<hr>'+create:create+'<hr>'+receive)+'<p class="alertHelp">One phone, one station, 24 hours. The relay stores a history of simulation alerts and an encrypted push subscription if enabled. Disconnect from either device to remove the link.</p>'
  $('#joinForm input').value=entryCode
  $('#joinForm').onsubmit=e=>{e.preventDefault();runMobile(e.submitter||$('#joinForm button'),'join')}
  mobileAPI('config').then(c=>relayConfig=c).catch(()=>{if($('#joinForm'))delivery(alertIssues.offline)})
  return
 }
 const end='<button class="link" data-mobile="remove">'+(link.paired?'Disconnect':'Cancel pairing')+'</button>'
 const label=stationLabel(link.station)
 if(!link.paired){
  area.innerHTML='<h3>Scan with your phone</h3><p>'+label+' · Open the link, then tap Pair phone. Keep this code private.</p><canvas id="inviteQR" aria-label="Scan to pair with the selected station"></canvas><div class="pairKey"></div><p class="pairHint">Or type this code under Mobile alerts → Pair phone. <span id="ttl"></span></p>'+end
  const code=link.code
  $('.pairKey').textContent=code.match(/.{1,4}/g).join(' ')
  drawPairCode($('#inviteQR'),alertOrigin+'/#pair-'+code)
  countdown()
 }else{
  const isPhone=phoneReceiver()
  area.innerHTML='<div class="linkedHead">'+ico('check')+'Paired · '+label+'</div><p>'+(isPhone?'This phone receives station alerts from the paired laptop.':'Keep this laptop dashboard running. Only this station sends alerts to the phone.')+'</p><div class="method"><b>'+(link.push?'Background push enabled':'Page only')+'</b><p>'+(link.push?'Delivery depends on the phone’s internet and notification settings.':'Keep the phone dashboard open and visible to receive alerts.')+'</p></div><div id="receivedInfo" role="status" hidden></div><div class="alertBtns">'+(isPhone?(!link.push?'<button class="ask" data-mobile="'+(enabledHere()?'retry':'permission')+'">'+(enabledHere()?'Enable background push':'Enable notifications')+'</button>':''):'<button class="ask" data-mobile="send">Send phone test</button>')+end+'</div><p class="alertHelp">Connection expires '+whenIST(link.expires)+'.</p>'
  area.insertAdjacentHTML('beforeend','<div class="linkTools">'+(isPhone?'<button class="link" data-mobile="renew">Renew for 24 hours</button><button class="link" data-mobile="categories">'+(link.expanded?'Only maximum level':'Include all categories')+'</button>':'<span id="pendingCount"></span>')+'</div><div class="logHead"><h3>Station history</h3><small>'+(link.expanded?'All categories':'Maximum level only')+'</small></div><div id="pairTimeline"></div>')
  showReceived();refreshAlertCentre();persistQueue()
  if(lastResult)delivery(lastResult)
 }
}
function countdown(){
 if(link&&$('#ttl'))$('#ttl').textContent='Expires in '+Math.max(0,Math.ceil((link.expires-mobileClock())/60))+' min.'
}
async function runMobile(btn,act){
 if(btn.disabled)return
 btn.disabled=true
 try{
  if(act==='local'||act==='pair'){levels(act);return}
  if(act==='permission'){await allowHere();return}
  if(act==='preview'){await testHere();return}
  if(act==='create'){
   const obj=await mobileAPI('create',{station:selected})
   lastResult=''
   remember({...obj,role:'send',paired:false})
  }else if(act==='join'){
   const code=$('#joinForm input').value.toUpperCase().replace(/[\s-]/g,'')
   if(!/^[A-F0-9]{14}$/.test(code)){delivery('Enter the 14 characters shown on the laptop.');return}
   const subscription=await subscribePhone()
   const obj=await mobileAPI('join',{code,subscription,expanded:$('#moreEvents')?.checked===true})
   entryCode=''
   remember({...obj,role:'receive',paired:true})
   queue=[];showToast()
  }else if(act==='renew' || act==='categories'){
   if(!phoneReceiver())return
   const token=link.token
   const change=await mobileAPI(act,{token,expanded:!link.expanded})
   if(link?.token!==token)return
   remember({...link,...change})
   lastResult=act==='renew'?'Renewed for 24 hours from now.':'Notification categories updated.'
  }else if(act==='remove'){
   await mobileAPI('unlink',{token:link.token})
   remember(null);forgetQueue();lastResult=''
  }else if(act==='send'){
   delivery('Sending to the paired phone…')
   await sendPaired(link.station,true)
   return
  }else if(act==='retry'){
   const sub=await subscribePhone()
   if(!sub)throw Error('unsupported')
   await updateBackground(sub)
  }else return
  markMobile();if(page==='Alerts')draw();if($('#pairArea'))levels('pair')
  schedulePoll(100)
 }catch(err){delivery(alertIssues[err.message]||'Could not complete this action. Try again.')}
 finally{btn.disabled=false}
}
async function sendPaired(index,test,depth){
 if(link?.role!=='send'||link.station!==index)return
 if(!link.paired&&test)return
 const key=link.token
 try{
  const {result}=await mobileAPI('send',{token:key,station:index,test,depth,limit:net.limit})
  if(link?.token!==key)return
  lastResult=deliveryInfo[result]
 }catch(err){
  if(!test&&(!link?.paired||err.message==='cooldown'))return
  lastResult=alertIssues[err.message]||'Unable to send this alert.'
 }
 if($('#pairArea'))delivery(lastResult)
}
function schedulePoll(delay){
 clearTimeout(pairPoll)
 if(link&&!document.hidden)pairPoll=setTimeout(checkLink,delay)
}
async function checkLink(){
 if(polling||!link||document.hidden)return
 polling=true
 const key=link.token
 try{
  const state=await mobileAPI('state',{token:key})
  if(link?.token!==key)return
  const changed=!!state.paired!==!!link.paired||!!state.push!==!!link.push||!!state.expanded!==!!link.expanded||state.expires!==link.expires
  const old=new Set((link.history||[]).map(e=>e.uid))
  const feed=state.history||[]
  const diff=JSON.stringify(feed)!==JSON.stringify(link.history)
  if(changed||diff){
   const receiving=link.role==='receive'
   const latest=feed.find(e=>!e.test)||state.event||feed[0]
   remember({...link,code:state.paired?undefined:link.code,paired:!!state.paired,expires:state.expires,push:!!state.push,expanded:!!state.expanded,history:feed,latest})
   if(changed){markMobile();if($('#pairArea'))levels('pair')}
   if(!receiving){
    for(const e of feed){
     const local=savedAlerts.find(s=>s.uid===e.uid)
     if(local){local.delivery=e.delivery;if(e.ack)local.phoneAck=e.ack}
    }
    retainAlerts()
   }
   refreshAlertCentre();showReceived()
   if(receiving){
    const fresh=feed.filter(e=>!old.has(e.uid))
    // Coalesce a burst of events, keeping the strongest real alarm above phone tests.
    const msg=fresh.sort((a,b)=>alarmRank(b)-alarmRank(a))[0]
    if(msg){
     const extra=fresh.length>1?' · '+fresh.length+' new events. See Alert centre.':''
     mobilePopup(msg.title,msg.body+extra,isAlarm(msg)?'high':'test')
     if(!state.push||['expired','failed'].includes(msg.delivery))systemPopup(msg.title,msg.body+extra,'dw-pair-'+msg.uid,{paired:true})
    }
   }
  }
  if(link?.paired)flushAlarms()
  if($('#delivery')?.textContent===alertIssues.offline)delivery('')
 }catch(err){
  if(link?.token!==key)return
  if(err.message==='unavailable'){
   remember(null);lastResult='';markMobile();forgetQueue()
   if(page==='Alerts')draw()
   if($('.mobileBody')){levels('pair');delivery('Pairing ended or expired. Create a new code to reconnect.')}
  }else if($('#pairArea'))delivery(alertIssues.offline)
 }finally{polling=false;schedulePoll(!link?.paired?2200:phoneReceiver()?(link.push?15000:3800):12000)}
}
function openAlertHash(hash=location.hash){
 const invite=hash.match(/^#pair-([0-9a-fA-F]{14})$/)
 if(!invite&&hash!=='#alerts')return false
 if(invite){
  entryCode=invite[1].toUpperCase()
  try{history.replaceState(null,'',location.pathname+location.search+'#alerts')}catch{}
 }
 levels(invite||link?'pair':'local');return true
}
function initMobile(initialHash){
 document.addEventListener('click',e=>{const btn=e.target.closest('[data-mobile]');if(btn)runMobile(btn,btn.dataset.mobile)})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){markMobile();schedulePoll(80)}})
 navigator.serviceWorker?.addEventListener('message',e=>{
  if(e.data?.type==='refresh-phone')schedulePoll(50)
  if(e.data?.type==='open-mobile'){
   if(Number.isInteger(e.data.index)&&net.nodes[e.data.index])choose(e.data.index)
   else levels(e.data.paired?'pair':'local')
   schedulePoll(50)
  }
 })
 setInterval(countdown,1000)
 markMobile();openAlertHash(initialHash);schedulePoll(100)
}
