'use strict'
const $=s=>document.querySelector(s)
let key='',controller,version=0,preferences
const say=m=>$('#feedback').textContent=m
const ist=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
const fmt=t=>t?ist.format(t*1000)+' IST':'—'
const clock=()=>{$('#wall').textContent=fmt(Date.now()/1000)}
clock();setInterval(clock,1000)
const target=()=>'/v1/devices/'+encodeURIComponent($('#device').value)
async function api(path,method='GET',body,raw=false,signal){
 const r=await fetch(path,{method,body:body?JSON.stringify(body):undefined,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},signal})
 if(!r.ok)throw new Error((await r.json()).detail||'Request failed')
 return raw?r:r.json()
}
const run=fn=>async e=>{e?.preventDefault();try{await fn(e)}catch(err){say(err.message)}}
function element(tag,parent,text){
 const el=document.createElement(tag);el.textContent=text;parent.append(el);return el
}
function plot(rows){
 const ctx=$('canvas').getContext('2d');ctx.clearRect(0,0,600,145)
 const max=Math.max(5,...rows.map(r=>r.gap_cm||0))
 ctx.strokeStyle='#48e2ce';ctx.lineWidth=2;ctx.fillStyle='#48e2ce'
 let prev=null
 rows.forEach(r=>{
    if(r.q.gap_cm!=='ok'){prev=null;return}
    const x=15+570*(r.t-rows[0].t)/Math.max(1,rows.at(-1).t-rows[0].t),y=125-105*r.gap_cm/max
    if(prev&&r.t-prev.t<=7){ctx.beginPath();ctx.moveTo(prev.x,prev.y);ctx.lineTo(x,y);ctx.stroke()}
    ctx.fillRect(x-2,y-2,4,4);prev={x,y,t:r.t}
 })
}
function render(d,first){
 $('#status').textContent=d.source.toUpperCase()+' · '+(!d.last?'Awaiting timestamped data':d.offline?'Offline':'Reporting')
 $('#time').textContent='Last valid packet · '+fmt(d.last)
 const r=d.offline?null:d.rows.at(-1)
 $('#values').replaceChildren()
 for(const [name,k,u] of [['Air gap','gap_cm','cm'],['Depth','depth','cm'],['Flow','flow_lpm','L/min'],['Gas','gas_adc','ADC'],['Temperature','temp_c','°C'],['Humidity','humidity_pct','%']]){
    const box=element('div',$('#values'),name);box.className='box'
    element('b',box,((k==='depth'?d.depth:r?.[k])??'—')+' '+u)
    element('small',box,k==='depth'?(d.depth==null?'Unavailable':'Derived'):(r?.q[k]||'Unknown'))
 }
 const high=d.cases.find(c=>c.kind==='maximum level'&&!c.resolved)
 $('#alarm').textContent=high?'MAXIMUM LEVEL · '+d.id+' · '+high.evidence+(d.offline||d.depth===null?' Current depth unknown.':''):''
 plot(d.rows)
 $('#analysis').textContent=d.analytics?'Experimental synthetic model · score '+d.analytics.score+' · 10 s gap projection '+d.analytics.gap_10s+' cm. Rules decide warnings.':'No estimate. Requires three valid consecutive five-second samples.'
 for(const id of ['cases','logs','history','saved'])$('#'+id).replaceChildren()
 for(const row of d.rows.slice().reverse()){
    const a=element('article',$('#history'),fmt(row.t)+' · '+(row.gap_cm??'—')+' cm · '+(row.flow_lpm??'—')+' L/min · '+(row.total_l??'—')+' L total')
    element('small',a,JSON.stringify(row.q))
 }
 if(!d.cases.length)$('#cases').textContent='No incidents recorded.'
 for(const c of d.cases){
    const a=element('article',$('#cases'),c.kind+' · '+(c.resolved?'closed':c.escalated?'overdue':'open'))
    element('small',a,fmt(c.opened)+' · '+c.evidence)
    if(c.acknowledged)element('small',a,'Acknowledged '+fmt(c.acknowledged))
    if(c.resolved)element('small',a,'Recovered '+fmt(c.resolved))
    else if(!c.acknowledged)element('button',a,'Acknowledge').onclick=run(async()=>{await api(target()+'/ack/'+c.id,'POST',{});say('Review recorded')})
 }
 for(const n of d.log)element('article',$('#logs'),[fmt(n.at),n.channel,n.message,n.state,n.log].join(' · '))
 for(const f of d.reports)element('button',$('#saved'),f.period+' · '+new Date(f.end*1000).toISOString().slice(0,10)).onclick=run(()=>download('pdf','?period='+f.period+'&end='+f.end))
 if(first){
    $('#settings button').disabled=false
    for(const [k,v] of Object.entries(d.settings)){
      const date=new Date(v*1000)
      $('#settings').elements[k].value=k==='due'&&v?new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,16):v??''
    }
 }
}
async function watch(){
 controller?.abort();controller=new AbortController()
 const signal=controller.signal,id=++version,path=target()
 $('#reply').textContent='';$('#values').replaceChildren()
 $('#alarm').textContent='';$('#status').textContent='Connecting'
 for(const id of ['cases','logs','history','saved'])$('#'+id).replaceChildren()
 plot([]);$('#analysis').textContent='';$('#time').textContent=''
 $('#settings').reset();$('#settings button').disabled=true
 let first=true
 while(id===version&&!signal.aborted){
   try{
     const response=await api(path+'/events','GET',null,true,signal)
     const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
     let buf=''
     while(true){
        const {done,value}=await reader.read();if(done||id!==version)break
        buf+=value
        const frames=buf.split('\n\n');buf=frames.pop()
        for(const f of frames)if(f.startsWith('data: ')){render(JSON.parse(f.slice(6)),first);if(first)say('');first=false}
     }
   }catch(e){
     if(signal.aborted)return
     say('Stream unavailable. Retrying in 4 seconds.')
     $('#status').textContent='Disconnected';$('#values').replaceChildren()
     await new Promise(resolve=>setTimeout(resolve,4000))
   }
 }
}
async function download(type,query=''){
 const d=$('#device').value
 const r=await api(target()+'/report/'+type+query,'GET',null,true)
 const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());a.download=d+'-monitoring.'+type;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
async function sync(){
 preferences=await api('/v1/preferences')
 $('#opt').hidden=!preferences.llm
 $('#mode').textContent=preferences.test?'Test mode. No delivery. SMS is simulated.':'Opt in to private updates. SMS is simulated.'
 for(const k of ['email','push'])$('#'+k).textContent=(preferences.enabled.includes(k)?'Disable ':'Enable ')+k
}
$('#auth').onsubmit=run(async()=>{
 key=$('#auth input').value.trim()
 const list=await api('/v1/devices')
 if(!list.length)throw new Error('No devices have been provisioned.')
 $('#auth input').value=''
 $('#device').replaceChildren(...list.map(d=>new Option(d.id,d.id)))
 await sync();$('#login').hidden=true;$('#console').hidden=$('#logout').hidden=false;watch()
})
$('#device').onchange=watch
$('#logout').onclick=()=>{key='';controller?.abort();location.reload()}
for(const k of ['pdf','csv'])$('#'+k).onclick=run(()=>download(k))
$('#settings').onsubmit=run(async e=>{
 const b=Object.fromEntries(new FormData(e.target))
 await api(target()+'/settings','PUT',{low:+b.low,rise:+b.rise,mount:b.mount?+b.mount:null,max_cm:b.max_cm?+b.max_cm:null,due:b.due?Math.floor(+new Date(b.due)/1000):null})
 say('Bench settings saved.')
})
$('#ask').onsubmit=run(async()=>{
 const v=version
 const data=await api(target()+'/ask','POST',{text:$('#ask input').value,explain:$('#opt input').checked})
 if(v===version)$('#reply').textContent=data.evidence+(data.optional_summary?' · Optional summary: '+data.optional_summary:'')
})
async function permission(){
 if(!('Notification' in window))throw new Error('Notifications unavailable on this browser.')
 if(await Notification.requestPermission()!=='granted')throw new Error('Notifications declined. Dashboard events remain available.')
 return navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready)
}
$('#browser').onclick=run(async()=>{
 const worker=await permission()
 await worker.showNotification('Smart City Drainage local test',{body:'Test only. No incident.'})
})
for(const k of ['email','push'])$('#'+k).onclick=run(async()=>{
 const active=!preferences.enabled.includes(k);let sub=null
 if(k==='push'&&active&&!preferences.test){
   if(!preferences.publicKey)throw new Error('Configure VAPID before enabling push.')
   const worker=await permission()
   const bytes=Uint8Array.from(atob(preferences.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
   sub=await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes})
 }
 await api('/v1/preferences/'+k,'PUT',{active,sub});await sync();say('Preferences updated.')
})
