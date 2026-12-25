'use strict'
const by=id=>document.getElementById(id)
const seconds=()=>Math.floor(Date.now()/1000)
const number=x=>x==null?'—':String(Math.round(x*100)/100)
const channels=[['depth','Water depth','cm'],['gap_cm','Air gap','cm'],['flow_lpm','Flow rate','L/min'],['total_l','Volume','L'],['temp_c','Temperature','°C'],['humidity_pct','Humidity','%'],['gas_adc','Gas signal','ADC'],['pulses','Flow pulses','count']]
const cell=(el,text)=>{if(el.textContent!==text)el.textContent=text}
for(const [i,[key,label,unit]] of channels.entries()){
 const div=document.createElement('div');div.className='reading'
 div.innerHTML='<div>'+label+'</div><b><span id="'+key+'">—</span> <small>'+unit+'</small></b><small id="q'+key+'">Waiting</small>'
 by(i<4?'core':'secondary').append(div)
}
let reader,port,opening=false,closing=false,accepted=0,station=new USBStation()
const feedback=text=>cell(by('feedback'),text)
const monitorActive=()=>!!reader&&!closing
function log(msg){station.event(seconds(),msg);paint()}
function paint(){
 const now=seconds(),last=station.rows.at(-1),active=monitorActive()
 const r=active&&station.fresh(now)?last:null
 const state=!active?(opening?'Connecting':last?'Disconnected':'Waiting for sensor'):!last?'Waiting for sensor':!r?'Stale · no data':r.source==='legacy'?'USB · unverified':'USB · reporting'
 cell(by('identity'),last?.device||'ESP32')
 cell(by('status'),state);by('status').className='pill '+(r?(r.source==='legacy'?'warn':'ok'):'dim')
 cell(by('measured'),last?last.ts==null?'Unavailable · using receipt':whenIST(last.ts):'—')
 cell(by('receipt'),whenIST(last?.rx))
 cell(by('age'),last?(now>=last.rx?now-last.rx+' s':'Check clock'):'—')
 cell(by('count'),String(accepted));by('export').disabled=!accepted
 for(const [key,,] of channels){
   const value=r?.[key]
   cell(by(key),number(value))
   let q=!r?(last?'No fresh data':'Waiting'):value==null?'Unavailable':r.q[key]||'Reported'
   if(r&&key==='depth')q=value!=null?'Derived':!station.mount?'Set height':'Check echo'
   if(r&&key==='gas_adc'&&value!=null)q='Uncalibrated'
   cell(by('q'+key),q.replaceAll('_',' '))
 }
 const msg=[station.high?'Maximum level reached · '+station.limit+' cm limit':'',station.block?'Possible blockage':''].filter(Boolean)
 by('hardwareAlarm').hidden=!msg.length
 cell(by('hardwareAlarm'),msg.join(' · ')+(msg.length&&r?.depth==null?' · Current depth unknown':''))
 cell(by('quality'),r?.depth!=null?number(r.depth)+' cm depth':r?.gap_cm!=null?'Gap '+number(r.gap_cm)+' cm':'No valid depth')
 cell(by('motion'),r?.depth!=null?(r.q.flow_lpm==='ok'?number(r.flow_lpm)+' L/min':'Flow unverified'):'Waiting for a valid depth')
 const events=by('events')
 events.replaceChildren()
 for(const e of station.events){
    const div=document.createElement('div');div.textContent=whenIST(e.t)+' · '+e.message;events.append(div)
 }
 if(!station.events.length)events.textContent='No events yet.'
 const plot=by('history'),run=station.rows.filter(a=>now-a.t<=300&&a.depth!=null),mount=station.mount
 let svg=''
 for(let i=0;i<=4;i++){
    const y=10+29*i
    svg+='<path d="M35 '+y+'H625" stroke="var(--line)"/><text x="0" y="'+(y+4)+'" fill="currentColor">'+(mount?number(mount*(4-i)/4):'')+'</text><text x="'+(35+i*147.5)+'" y="150" text-anchor="middle" fill="currentColor">'+indiaTime.format((now-300+75*i)*1000)+'</text>'
 }
 if(!run.length)svg+='<text x="330" y="64" fill="currentColor" text-anchor="middle">Awaiting verified measurements</text>'
 if(station.limit)svg+='<path d="M35 '+(126-116*station.limit/mount)+'H625" stroke="var(--bad)" stroke-dasharray="6 5"/>'
 let prev
 for(const a of run){
   const x=Math.min(625,625-590*(now-a.t)/300),y=126-116*a.depth/mount
   if(prev&&a.t-prev.t<=7&&a.seq===prev.seq+1&&a.boot===prev.boot)svg+='<path d="M'+prev.x+' '+prev.y+' L'+x+' '+y+'" stroke-width="2" stroke="var(--cyan)"/>'
   svg+='<circle cx="'+x+'" cy="'+y+'" r="2.5" fill="var(--cyan)"/>'
   prev={x,y,t:a.t,seq:a.seq,boot:a.boot}
 }
 plot.innerHTML=svg
}
const canvas=by('water'),ctx=canvas.getContext('2d')
let lastDraw=0,offset=0
function draw(ts){
 requestAnimationFrame(draw)
 if(ts-lastDraw<40)return
 const dt=Math.min(.1,(ts-lastDraw)*.001);lastDraw=ts
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 ctx.clearRect(0,0,w,h)
 const r=station.rows.at(-1)
 if(!monitorActive()||!station.fresh(seconds())||r?.depth==null||!w||!h)return
 const y=h*(1-r.depth/station.mount)
 const gradient=ctx.createLinearGradient(0,y,0,h)
 gradient.addColorStop(0,'#32e3ff');gradient.addColorStop(1,'#005691')
 ctx.fillStyle=gradient;ctx.fillRect(0,y,w,h-y)
 if(r.q.flow_lpm==='ok'&&r.flow_lpm>0&&h-y>6){
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)offset=(offset+Math.min(220,r.flow_lpm*9)*dt)%60
    ctx.strokeStyle='#dbfeff';ctx.lineWidth=1.5
    const mid=(y+h)/2
    for(let x=offset;x<w;x+=60){
      ctx.beginPath();ctx.moveTo(x-16,mid);ctx.lineTo(x,mid);ctx.lineTo(x-5,mid-3);ctx.moveTo(x,mid);ctx.lineTo(x-5,mid+3);ctx.stroke()
    }
 }
}
function accept(f){
 const before=station.high,now=seconds()
 if(!station.accept(f,now)){feedback('Ignored a delayed, duplicate or incompatible reading. Check the device clock.');return}
 accepted++
 feedback(f.source==='legacy'?'Legacy values are unverified. Automatic depth and flow alarms are disabled.':f.q.gap_cm!=='ok'?'Receiving packets. A verified echo is required for depth.':!station.mount?'Receiving packets. Set mounting height before connecting for depth.':!station.limit?'Depth enabled. Set a maximum before connecting for alarms.':'Receiving hardware packets. Level alarm configured.')
 if(!before&&station.high&&by('allow').checked&&'Notification' in window&&Notification.permission==='granted'){
   try{new Notification('ESP32 · Maximum level reached',{body:number(station.rows.at(-1).depth)+' cm water depth · '+whenIST(now),tag:'usb-depth'})}catch{feedback('System notification unavailable. The on-page warning remains active.')}
 }
 paint()
}
by('allow').onchange=async e=>{
 if(!e.target.checked)return
 try{if('Notification' in window&&await Notification.requestPermission()==='granted')return}catch{}
 e.target.checked=false;feedback('Permission unavailable. On-page warnings still work.')
}
function controls(){
 const locked=opening||!!port
 for(const k of ['baud','start'])by(k).disabled=locked
 by('height').disabled=by('max').disabled=locked||by('baud').value!=='115200'
 by('start').hidden=!!reader;by('stop').hidden=!reader;by('stop').disabled=closing
 paint()
}
by('connect').onsubmit=async e=>{
 e.preventDefault()
 if(opening||port)return
 const mount=+by('height').value||null,limit=+by('max').value||null
 if(limit&&(!mount||limit>mount)){feedback('Set a measured height at least as large as your maximum.');return}
 if(!navigator.serial){feedback('USB serial is unavailable here. Open this page in desktop Chrome or use the Windows gateway.');return}
 const config=by('baud').value,decoder=new USBDecoder(config!=='115200'),text=new TextDecoder()
 opening=true;controls()
 try{
   port=await navigator.serial.requestPort()
   await port.open({baudRate:parseInt(config,10)})
   reader=port.readable.getReader()
   station=new USBStation(mount,limit);accepted=0;opening=false;controls()
   log('USB connected. Waiting for the first reading.');feedback('Port open. Waiting for compatible data.')
   while(!closing){
     const {value,done}=await reader.read()
     if(done)break
     decoder.feed(text.decode(value,{stream:true}),accept,feedback)
   }
 }catch(error){
   if(!closing)feedback(error.name==='NotFoundError'?'No port selected.':error.name==='SecurityError'?'This page cannot use USB. Open the laptop copy in Chrome.':'USB unavailable. Close other serial programs and check the cable and port.')
 }finally{
   if(reader){reader.releaseLock();reader=null;log('USB disconnected.');if(closing)feedback('Connection closed. Current readings are hidden.')}
   try{await port?.close()}catch{}
   port=null;opening=false;closing=false;controls()
 }
}
by('stop').onclick=async()=>{closing=true;controls();try{await reader?.cancel()}catch{}}
by('export').onclick=()=>{
 const keys=['source','device','boot','seq','sample_ist','received_ist','depth','gap_cm','flow_lpm','total_l','gas_adc','temp_c','humidity_pct','pulses','echo_quality','flow_quality']
 const csv=[keys,...station.rows.map(r=>{const row={...r,sample_ist:r.ts==null?'':whenIST(r.ts),received_ist:whenIST(r.rx),echo_quality:r.q.gap_cm,flow_quality:r.q.flow_lpm};return keys.map(k=>row[k])})].map(row=>row.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));link.download='ESP32-'+seconds()+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
by('baud').onchange=()=>{const old=by('baud').value!=='115200';by('height').disabled=by('max').disabled=old;if(old){by('height').value='';by('max').value=''}cell(by('rule'),old?'Legacy output shows unverified raw values only. Depth and flow alarms are unavailable.':'Enter measured height for depth. Set a limit for alarms. Both require verified ultrasonic readings. Leave blank for raw readings.')}
paint();setInterval(paint,1000);requestAnimationFrame(draw)
