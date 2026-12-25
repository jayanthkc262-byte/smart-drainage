'use strict'
// No simulator import. Only input that matches the selected USB protocol enters a station.
const idOK=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(s)
const within=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max
const validCount=x=>Number.isSafeInteger(x)&&x>=0
function decodeUSB(line){
 const f=JSON.parse(line)
 if(f?.v!==1||f.source!=='hardware'||!idOK(f.device)||!idOK(f.boot)||!validCount(f.seq)||!validCount(f.uptime_ms)||!(f.ts===null||validCount(f.ts)))throw Error('Expected a version 1 hardware packet.')
 if(!f.q||typeof f.q!=='object')throw Error('Missing quality flags.')
 const ranges={gap_cm:[.01,600],flow_lpm:[0,1e5],gas_adc:[0,4095],temp_c:[-50,100],humidity_pct:[0,100]}
 for(const [key,[low,high]] of Object.entries(ranges)){
  if(f[key]!==null&&!within(f[key],low,high))throw Error('Invalid sensor range.')
  if(!['ok','unverified','missing','no_pulses','uncalibrated','invalid'].includes(f.q[key]))throw Error('Invalid quality flag.')
  if(f.q[key]==='missing'||f.q[key]==='invalid')f[key]=null
  if(f.q[key]==='ok'&&f[key]==null)throw Error('Empty reading flagged valid.')
 }
 if(!validCount(f.pulses))f.pulses=null
 if(f.pulses===0&&f.flow_lpm!=null)f.q.flow_lpm='no_pulses'
 if(!within(f.total_l,0,1e12))f.total_l=null
 return f
}
function legacyUSB(group,seq){
 // Retain the original distinction between Water Flow (litres) and Flow (rate).
 const f={source:'legacy',device:'Legacy-USB',seq,boot:'legacy',ts:null,q:{}}
 for(const [key,field] of [['gap_cm','Water Level'],['gas_adc','Gas(?: Value)?'],['flow_lpm','(?<!Water )Flow'],['total_l','Water Flow'],['temp_c','Temperature'],['humidity_pct','Humidity']]){
  const m=[...group.matchAll(new RegExp(field+'\\s*:\\s*(-?\\d+(?:\\.\\d+)?|nan)(?![.\\d])','ig'))]
  if(m.length>1)throw Error('Repeated legacy field.')
  const x=Number(m[0]?.[1])
  f[key]=Number.isFinite(x)?x:null
  f.q[key]=f[key]==null?'missing':'unverified'
 }
 if(!Number.isInteger(f.gas_adc)||!within(f.gas_adc,0,4095))throw Error('Invalid legacy group.')
 if(f.gap_cm<=0)f.gap_cm=null
 if(f.flow_lpm<0||f.total_l<0)throw Error('Negative volume or rate.')
 return f
}
class USBDecoder{
 constructor(legacy=false){this.legacy=legacy;this.buffer='';this.seq=0}
 feed(text,receive,reject){
   this.buffer+=text
   const rows=this.legacy?this.buffer.split(/(?=Gas(?: Value)?\s*:)/i):this.buffer.split('\n')
   this.buffer=rows.pop()||''
   if(this.buffer.length>8192){this.buffer='';reject('Oversized packet discarded. Check the baud rate.')}
   for(const line of rows){
     if(this.legacy?!/^Gas(?: Value)?\s*:/i.test(line):!line.trim().startsWith('{'))continue
     let frame
     try{frame=this.legacy?legacyUSB(line,this.seq++):decodeUSB(line)}catch(e){reject('Incompatible packet. Check the format and baud rate.');continue}
     receive(frame)
   }
 }
}
class USBStation{
 constructor(mount=null,limit=null){
   this.mount=mount;this.limit=limit;this.rows=[];this.retired=new Set()
   this.high=false;this.block=false;this.window=[];this.events=[]
 }
 event(t,message){this.events.unshift({t,message});this.events.length=Math.min(150,this.events.length)}
 fresh(now){const r=this.rows.at(-1);return !!r&&now>=r.rx&&now-r.rx<30&&now-r.t<30}
 accept(f,rx){
   const t=f.ts??rx,prev=this.rows.at(-1)
   if(t>rx+5||rx-t>=30||this.retired.has(f.boot))return false
   if(prev){
     if(prev.device!==f.device||prev.source!==f.source||t<prev.t)return false
     if(f.boot===prev.boot){
       if(f.seq<=prev.seq||f.source==='hardware'&&(f.uptime_ms<=prev.uptime_ms||f.ts!=null&&prev.ts!=null&&t<=prev.t))return false
     }else this.retired.add(prev.boot)
   }
   const goodGap=f.source==='hardware'&&f.q.gap_cm==='ok'&&f.gap_cm!=null
   const depth=goodGap&&this.mount!=null&&this.mount>=f.gap_cm?Math.round((this.mount-f.gap_cm)*1000)/1000:null
   const r={...f,rx,t,depth}
   this.rows.push(r);if(this.rows.length>720)this.rows.shift()
   if(depth!=null&&this.limit!=null){
     if(!this.high&&depth>=this.limit){this.high=true;this.event(rx,'Maximum level reached · '+depth+' cm at '+this.limit+' cm limit.')}
     else if(this.high&&depth<=this.limit-3){this.high=false;this.event(rx,'Level recovered · '+depth+' cm.')}
   }
   const timingGood=prev&&f.boot===prev.boot&&f.seq===prev.seq+1&&t-prev.t>0&&t-prev.t<=7&&rx-prev.rx<=7&&rx-prev.rx>=1
   if(!timingGood)this.window=[]
   if(depth==null||f.q.flow_lpm!=='ok'||f.flow_lpm==null||f.flow_lpm===0){this.window=[];return true}
   this.window.push(r)
   this.window=this.window.filter(a=>t-a.t<=15)
   for(let i=0;i<this.window.length-1;i++){
     const s=this.window.slice(i),span=t-s[0].t
     if(!this.block&&s.length>=3&&span>=10&&depth-s[0].depth>=5&&s.every(a=>a.flow_lpm<=1)){
       this.block=true;this.event(rx,'Possible blockage · low flow for '+span+' s with a rise of at least 5 cm.')
     }else if(this.block&&span>=5&&s.every(a=>a.flow_lpm>=4&&a.gap_cm>=8)){
       this.block=false;this.event(rx,'Flow recovered · gap and rate restored.')
     }
   }
   return true
 }
}
