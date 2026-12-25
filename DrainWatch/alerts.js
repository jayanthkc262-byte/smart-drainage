'use strict'
const alertLabels={level:'Maximum level reached',spill:'Overflow',block:'Possible blockage',offline:'Station offline',echo:'Depth sensor fault',gas:'Raw ADC excursion',level_ok:'Water level recovered',spill_ok:'Overflow stopped',block_ok:'Flow restored',offline_ok:'Station reconnected',echo_ok:'Depth signal restored',gas_ok:'Raw ADC recovered',test:'Phone test'}
function readLog(key){
 try{const list=JSON.parse(pref(key)||'[]');return Array.isArray(list)?list:[]}catch{return []}
}
const savedAlerts=readLog('archive').filter(e=>Number.isInteger(e.station)&&e.station>=0&&e.station<180&&Object.hasOwn(alertLabels,e.kind)&&/^[a-z0-9-]{12,48}$/i.test(e.uid))
const outbox=readLog('pendingAlerts').filter(e=>Number.isFinite(e.observed)&&mobileClock()-e.observed<86400)
const nextUid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('')
let busySending=false,retryDelay=1500,retryTimer=0
const recovery=k=>k.endsWith('_ok')
const alertTone=k=>recovery(k)?'normal':k==='test'?'test':['level','spill','block'].includes(k)?'critical':'warning'
const alarmRank=e=>e.kind==='spill'?5:e.kind==='level'?4:e.kind==='block'?3:recovery(e.kind)?1:e.test?0:2
const isAlarm=e=>!e.test&&!recovery(e.kind)
const pairedFeed=()=>link?.paired&&Array.isArray(link.history)?link.history:[]
const journalForView=()=>phoneReceiver()?pairedFeed():savedAlerts
const unreviewed=()=>journalForView().filter(e=>isAlarm(e)&&!e.ack).length
function retainAlerts(){
 pref('archive',JSON.stringify(savedAlerts))
 refreshAlertCentre()
}
function persistQueue(){
 pref('pendingAlerts',JSON.stringify(outbox))
 const line=$('#pendingCount')
 if(line)line.textContent=outbox.length?outbox.length+' waiting for connection':''
}
function recordAlarm(e){
 if(!Object.hasOwn(alertLabels,e.tag)||phoneReceiver())return
 const n=net.nodes[e.index],uid=nextUid(),t=e.t
 const record={uid,t,kind:e.tag,station:n.index,depth:n.last.depth,limit:net.limit,ack:null}
 savedAlerts.unshift(record);savedAlerts.length=Math.min(savedAlerts.length,300)
 e.journalId=uid
 const local=link?.station===n.index||selected===n.index
 // Persist before any attempt to deliver. A catch-up event is still real simulation evidence.
 if(link?.role==='send'&&link.station===n.index&&link.expires>mobileClock()&&(link.expanded||!link.paired||e.tag==='level')){
  outbox.push({kind:e.tag,observed:t,station:n.index,depth:n.last.depth,limit:net.limit,uid,test:false,pair:link.token})
  persistQueue();flushAlarms()
 }
 retainAlerts()
 if(!local&&e.tag!=='level')return
 if(!recovery(e.tag)){
  queue=[e,...queue.filter(old=>old.index!==e.index||old.tag!==e.tag)]
  showToast()
 }
 const key=e.id+'-'+e.tag
 if(Date.now()-(lastAlert[key]||0)<30000)return
 lastAlert[key]=Date.now()
 if(!recovery(e.tag)&&pref('tone')==='yes'&&!document.hidden)tone()
 const title='DrainWatch · '+alertLabels[e.tag]
 const body=stationLabel(e.index)+' · '+e.body+' · '+stamp(t)+' IST · Simulation'
 if(dialogs.open&&local)mobilePopup(title,body,recovery(e.tag)?'test':'high',e.index)
 if(enabledHere())systemPopup(title,body,'dw-'+key,{index:e.index}).then(ok=>{
  if(!ok)delivery('Could not show the system banner. See Alert centre for the event.')
 })
}
function forgetQueue(){
 outbox.length=0;persistQueue()
}
async function flushAlarms(){
 if(busySending||link?.role!=='send'||!link.paired||!outbox.length)return
 clearTimeout(retryTimer)
 busySending=true
 try{
  while(outbox.length&&link?.role==='send'&&link.paired){
   const {pair,...data}=outbox[0]
   if(pair!==link.token||link.expires<=mobileClock()||mobileClock()-data.observed>86400){outbox.shift();persistQueue();continue}
   const result=await mobileAPI('send',{...data,token:pair})
   if(pair!==link?.token)return
   if(outbox[0]?.uid===data.uid)outbox.shift()
   const row=savedAlerts.find(r=>r.uid===data.uid)
   if(row){row.delivery=result.result;retainAlerts()}
   retryDelay=1500;persistQueue()
   lastResult=deliveryInfo[result.result]||'Event saved.'
   if($('#pairArea'))delivery(lastResult)
   schedulePoll(200)
  }
 }catch(err){
  if(err.message==='unavailable'){schedulePoll(200);return}
  if(err.message==='reading'||err.message==='format'){outbox.shift();persistQueue()}
  lastResult='Relay unavailable. Pending events will retry automatically.'
  if($('#pairArea'))delivery(lastResult)
  retryTimer=setTimeout(flushAlarms,retryDelay)
  retryDelay=Math.min(60000,retryDelay*2)
 }finally{busySending=false}
}
function localAcknowledge(uid){
 const record=savedAlerts.find(e=>e.uid===uid)
 if(!record)return
 record.ack=record.ack||mobileClock()
 const n=net.nodes[record.station]
 if(n.cases[record.kind]?.journalId===uid)net.acknowledge(n,record.kind)
 queue=queue.filter(e=>e.journalId!==uid)
 retainAlerts();showToast()
}
function alertRows(rows,remote=false){
 const statuses={accepted:'Provider accepted',sending:'Sending',page:'In app',failed:'Push failed',expired:'Subscription expired',quiet:'Saved • cooldown',filtered:'Local only'}
 return rows.map(e=>{
  if(!Object.hasOwn(alertLabels,e.kind)||!net.nodes[e.station]||!/^[A-Za-z0-9_-]{12,48}$/.test(e.uid))return ''
  const unit=Number.isFinite(e.depth)?fmt(e.depth)+' cm · ':''
  const ack=e.phoneAck?'Phone seen '+stamp(e.phoneAck)+' IST':e.ack?'Seen '+stamp(e.ack)+' IST':isAlarm(e)&&(!remote||phoneReceiver())?'<button class="link" data-event-id="'+e.uid+'" data-remote="'+Number(remote)+'">Acknowledge</button>':isAlarm(e)?'Awaiting phone':''
  return '<article class="logItem '+alertTone(e.kind)+'"><span class="logIcon">'+ico(recovery(e.kind)?'check':e.test?'mobile':e.kind==='level'?'depth':'Incidents',19)+'</span><div><strong>'+alertLabels[e.kind]+'</strong><p>'+stationLabel(e.station)+'</p><small>'+whenIST(e.t)+'</small><small>'+unit+'Limit '+Number(e.limit)+' cm'+(statuses[e.delivery]?' · '+statuses[e.delivery]:'')+'</small></div><div class="logActions">'+ack+(!remote?button('pick'+e.station,'Inspect','','link'):'')+'</div></article>'
 }).join('')||'<div class="logEmpty">'+ico('check',24)+'<strong>No matching notifications</strong><p>New station events will appear here.</p></div>'
}
function alertCentre(){
 const source=phoneReceiver()?'Paired laptop':'This browser'
 return '<section class="card archivePanel"><div class="logHead"><div><h2>'+source+' · Simulation</h2><p id="logCount"></p></div>'+button('levels','Mobile alerts','mobile','clear')+'</div><div class="logBar"><select id="logType" aria-label="Filter notifications"><option value="">All notifications</option><option value="new">Unacknowledged</option><option value="level">Maximum level</option><option value="spill">Overflow</option><option value="block">Blockages</option><option value="fault">Sensor and link faults</option><option value="ok">Recoveries</option></select><input type="search" id="logQuery" placeholder="Find station or area" aria-label="Search alert history">'+button('logCSV','Export CSV','report')+'</div><div id="alertRows"></div><p id="logFoot">'+(phoneReceiver()?'Latest 100 events on this link.':'Up to 300 events saved on this browser. Export a CSV for long-term records.')+'</p></section>'
}
function filteredLog(){
 const query=($('#logQuery')?.value||'').trim().toLowerCase(),k=$('#logType')?.value
 return journalForView().filter(e=>net.nodes[e.station]&&stationLabel(e.station).toLowerCase().includes(query)&&(!k||(k==='new'?isAlarm(e)&&!e.ack:k==='ok'?recovery(e.kind):k==='fault'?['gas','offline','echo'].includes(e.kind):k===e.kind)))
}
function refreshAlertCentre(){
 const badge=$('#alertBadge'),count=unreviewed()
 if(badge){badge.hidden=!count;badge.textContent=count>99?'99+':String(count)}
 if($('#alertRows')){
  const rows=filteredLog()
  $('#logCount').textContent=rows.length+' shown · '+count+' unacknowledged'
  safeUpdate($('#alertRows'),alertRows(rows,phoneReceiver()))
 }
 if($('#pairTimeline'))safeUpdate($('#pairTimeline'),alertRows(pairedFeed().slice(0,12),true))
}
function logCSV(){
 const rows=filteredLog().map(e=>[new Date(e.t*1000).toISOString(),net.nodes[e.station].id,stationLabel(e.station),alertLabels[e.kind],e.depth??'',e.limit,e.ack?new Date(e.ack*1000).toISOString():'',e.delivery||'local','simulation'])
 const csv=[['time_utc','station','location','event','depth_cm','limit_cm','acknowledged_utc','delivery','source'],...rows].map(a=>a.map(s=>'"'+String(s).replaceAll('"','""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}))
 a.download='DrainWatch-alerts-'+dayIST(net.t)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function reviewPhone(id,btn){
 const token=link?.token
 if(!phoneReceiver())return
 btn.disabled=true
 try{
  await mobileAPI('ack',{token,uid:id})
  if(link?.token!==token)return
  const e=pairedFeed().find(m=>m.uid===id)
  if(e)e.ack=mobileClock()
  remember(link);refreshAlertCentre();schedulePoll(200)
 }catch{btn.disabled=false;btn.textContent='Retry acknowledgement'}
}
function initArchive(){
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-event-id]')
  if(!b)return
  if(b.dataset.remote==='1')reviewPhone(b.dataset.eventId,b)
  else localAcknowledge(b.dataset.eventId)
 })
 document.addEventListener('input',e=>{if(e.target.matches('#logQuery,#logType'))refreshAlertCentre()})
 window.addEventListener('online',()=>{schedulePoll(50);flushAlarms()})
 refreshAlertCentre();flushAlarms()
}
