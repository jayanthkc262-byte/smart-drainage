'use strict'
// A bench-scale cascade of two-storage reaches. All fluxes are L/min,
// storage L, heights cm and time in seconds. Links are illustrative.
// Illustrative bench parameters. Rates are obstruction percentage points/second.
// Scenario material is chosen by the simulator, never inferred from the hardware or classifier.
const materials={
 plastic:{label:'Bottles & bags',build:24,clear:50,power:1.55,note:'Plastic bottles and bags collect against the screen.'},
 tyre:{label:'Tyres & scrap',build:60,clear:22,power:1.34,note:'A large tyre lodges quickly and leaves some openings until smaller scrap fills the gaps.'},
 timber:{label:'Logs & branches',build:38,clear:19,power:1.17,note:'Logs bridge the opening and branches collect between them.'},
 rubble:{label:'Bricks & concrete',build:16,clear:13,power:1.31,note:'Heavy construction rubble piles up from the bed and clears slowly.'},
 silt:{label:'Silt & gravel',build:5,clear:9,power:1.82,note:'Sediment gradually raises the bed and reduces the available opening.'},
 fabric:{label:'Cloth & sacks',build:29,clear:27,power:2.25,note:'Folded fabric covers gaps in the grate and sharply restricts flow.'},
 leaves:{label:'Leaves & twigs',build:10,clear:45,power:1.68,note:'Small twigs trap leaves and form a mat over the screen.'}
}
const waterModes={runoff:'Muddy runoff',clay:'Red clay',sludge:'Dark silt',clear:'Clear water'}
// The first six rows are Bengaluru routes. Then one row per remaining district.
// Column order follows the route from road culvert to outfall. No local survey is implied.
const areaPresets=[
 ['rubble','plastic','tyre','fabric','timber'],
 ['tyre','leaves','silt','timber','plastic'],
 ['rubble','fabric','silt','plastic','leaves'],
 ['leaves','plastic','tyre','rubble','fabric'],
 ['tyre','fabric','rubble','silt','timber'],
 ['tyre','silt','fabric','timber','leaves'],
 ['plastic','silt','fabric','tyre','timber'], // Bagalkote
 ['rubble','plastic','tyre','timber','silt'], // Ballari
 ['tyre','fabric','rubble','leaves','plastic'], // Belagavi
 ['timber','rubble','silt','plastic','fabric'], // Bengaluru Rural
 ['silt','leaves','plastic','rubble','timber'], // Bengaluru South
 ['tyre','fabric','rubble','timber','leaves'], // Bidar
 ['rubble','silt','tyre','leaves','fabric'], // Chamarajanagar
 ['silt','plastic','fabric','rubble','leaves'], // Chikkaballapur
 ['timber','leaves','plastic','tyre','silt'], // Chikkamagaluru
 ['tyre','rubble','silt','leaves','plastic'], // Chitradurga
 ['rubble','fabric','tyre','plastic','silt'], // Dakshina Kannada
 ['plastic','leaves','rubble','timber','fabric'], // Davanagere
 ['timber','silt','fabric','rubble','leaves'], // Dharwad
 ['silt','rubble','plastic','tyre','timber'], // Gadag
 ['tyre','fabric','silt','timber','plastic'], // Hassan
 ['timber','rubble','tyre','plastic','silt'], // Haveri
 ['plastic','silt','rubble','tyre','fabric'], // Kalaburagi
 ['silt','plastic','fabric','leaves','timber'], // Kodagu
 ['rubble','leaves','silt','timber','plastic'], // Kolar
 ['plastic','fabric','tyre','rubble','leaves'], // Koppal
 ['timber','leaves','fabric','plastic','silt'], // Mandya
 ['rubble','plastic','silt','tyre','leaves'], // Mysuru
 ['tyre','silt','plastic','rubble','fabric'], // Raichur
 ['silt','plastic','rubble','leaves','timber'], // Shivamogga
 ['plastic','rubble','tyre','timber','fabric'], // Tumakuru
 ['rubble','silt','fabric','plastic','timber'], // Udupi
 ['timber','rubble','plastic','leaves','silt'], // Uttara Kannada
 ['silt','fabric','rubble','tyre','plastic'], // Vijayanagara
 ['tyre','plastic','silt','rubble','leaves'], // Vijayapura
 ['silt','leaves','plastic','tyre','timber'], // Yadgir
]
function stationMaterial(route,position){return areaPresets[route][position]}
function scenarioDescription(n){
 const p=materials[n.material]
 return 'Simulation · '+waterModes[n.water]+' · '+p.label+'. '+p.note
}

const corridors=[
 ['South East',[[26,'Adugodi'],[4,'Koramangala'],[7,'HSR Layout'],[27,'Agara'],[6,'Bellandur']]],
 ['North',[[9,'Yelahanka'],[10,'Jakkur'],[1,'Hebbal'],[11,'Nagavara'],[12,'Hennur']]],
 ['East',[[3,'Indiranagar'],[13,'Domlur'],[14,'Marathahalli'],[15,'Brookefield'],[8,'Whitefield']]],
 ['Central',[[16,'Vasanth Nagar'],[17,'Shivajinagar'],[18,'Ulsoor'],[19,'Richmond Town'],[20,'Shantinagar']]],
 ['South',[[21,'Basavanagudi'],[5,'Jayanagar'],[22,'JP Nagar'],[23,'BTM Layout'],[24,'Bannerghatta Road']]],
 ['West',[[2,'Yeshwanthpur'],[25,'Rajajinagar'],[28,'Vijayanagar'],[29,'Nagarbhavi'],[30,'Kengeri']]]
]
// These are training scenarios, not coordinates or a registry of physical assets.
const districts=['Bengaluru Urban','Bagalkote','Ballari','Belagavi','Bengaluru Rural','Bengaluru South','Bidar','Chamarajanagar','Chikkaballapur','Chikkamagaluru','Chitradurga','Dakshina Kannada','Davanagere','Dharwad','Gadag','Hassan','Haveri','Kalaburagi','Kodagu','Kolar','Koppal','Mandya','Mysuru','Raichur','Shivamogga','Tumakuru','Udupi','Uttara Kannada','Vijayanagara','Vijayapura','Yadgir']
const assets=[
 {type:'Road culvert',art:'culvert',storage:.90,design:1.5,note:'Compare inlet and screen flow for ponding beneath the road.'},
 {type:'Manhole',art:'manhole',storage:1,design:3,note:'Track the vertical clearance below the access cover.'},
 {type:'Tunnel sump',art:'tunnel',storage:1.16,design:2.5,note:'Track retained water under the roadway and the rate of drawdown.'},
 {type:'Trunk drain',art:'culvert',storage:1.25,design:4,note:'Watch for sustained inflow above discharge in the main channel.'},
 {type:'Outfall',art:'culvert',storage:1.08,design:3.5,note:'Check discharge leaving the route and water in the downstream store.'}
]
for(let d=1;d<districts.length;d++){
  corridors.push([districts[d],assets.map((a,j)=>[31+(d-1)*5+j,a.type])])
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const round1=x=>Math.round(x*10)/10
const fmt=x=>x==null?'—':Number(x).toFixed(1)
const ist=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
const stamp=s=>ist.format(new Date(s*1000))
const dayIST=t=>new Date((t+19800)*1000).toISOString().slice(0,10)
function rng(seed){
 let state=seed>>>0
 return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
}
class Network {
 constructor(seed=Date.now(),now=Math.floor(Date.now()/1000),limit=45){
  this.random=rng(seed)
  this.t=now-90
  this.limit=limit
  this.nodes=[]
  this.lines=corridors.map(([zone,list],index)=>list.map(([id,name],position)=>{
    const base=10.5+position*1.6+this.random()*1.8
    const asset=assets[position],district=districts[Math.max(0,index-5)]
    const n={district,asset,material:stationMaterial(index,position),water:'runoff',id:'DN-'+String(id).padStart(2,'0'),name,zone,zoneIndex:index,index:id-1,position,
      base,a:base*.0105*asset.storage,b:base*.0038*asset.storage,h:17,k:15,rain:12,noise:0,phase:6*this.random(),
      block:0,target:0,auto:true,clearAt:null,echo:true,link:true,rows:[],cases:{},gasTest:false,
      inflow:base,flow:base,exit:base,spill:0,spilled:0,waiting:0,up:null,down:null}
    this.nodes.push(n);return n
  }))
  for(const line of this.lines)line.forEach((n,i)=>{n.up=line[i-1]||null;n.down=line[i+1]||null})
  this.nodes.sort((a,b)=>a.index-b.index)
  this.events=[];this.serial=0;this.auto=true;this.notify=null;this.totalIn=0;this.totalOut=0;this.totalSpill=0
  this.next=now+10+Math.floor(6*this.random());this.focus=3
  while(this.t<now)this.step()
  for(const n of this.nodes){n.rows=[n.last];n.spilled=0;n.cases={}}
  this.totalIn=this.totalOut=this.totalSpill=0
  this.events=[]
  this.record(this.nodes[3],'Network online','180 simulated sites · 31 districts · 1 Hz updates.','info')
 }
 get volume(){return this.nodes.reduce((s,n)=>s+n.a*n.h+n.b*n.k,0)}
 record(n,name,body,kind='info',tag=''){
   const e={uid:++this.serial,t:this.t,index:n.index,id:n.id,name,body,kind,tag,ack:null,closed:null}
   this.events.unshift(e)
   if(this.events.length>800)this.events.pop()
   return e
 }
 start(n,key,name,body,kind='warn'){
   if(n.cases[key])return
   const e=this.record(n,name,body,kind,key)
   n.cases[key]=e
   if(this.notify)this.notify(e)
 }
 end(n,key,name,detail){
   if(!n.cases[key])return
   n.cases[key].closed=this.t;delete n.cases[key]
   const resolved=this.record(n,name,detail,'ok',key+'_ok')
   if(this.onRecovery)this.onRecovery(resolved)
 }
 acknowledge(n,key){
   const e=n.cases[key]
   if(e&&e.ack==null){e.ack=this.t;this.record(n,'Acknowledged',e.name+' reviewed. Recovery conditions still apply.','info')}
 }
 setBlock(n,target,auto=false){
   n.target=clamp(target,0,100)
   n.auto=auto
   n.clearAt=null
   this.record(n,target===0?'Outlet clearing':auto?'Debris arriving':'Restriction adjusted',
     (auto?'Auto':'Manual')+' · '+materials[n.material].label+' · target '+n.target+'% obstruction.')
 }
 setScenario(n,key,value){
   const opts=key==='material'?materials:key==='water'?waterModes:null
   if(!opts||!Object.hasOwn(opts,value))return false
   n[key]=value
   this.record(n,'Scenario changed',waterModes[n.water]+' · '+materials[n.material].label+' · '+Math.round(n.block)+'% obstructed.')
   return true
 }
 setLimit(limit){
   this.limit=clamp(limit,25,50)
   for(const n of this.nodes)if(n.link&&n.echo)this.checkLevel(n,n.last)
 }
 checkLevel(n,r){
   if(r.depth==null)return
   if(r.depth>=this.limit)this.start(n,'level','Maximum level reached',fmt(r.depth)+' cm depth met the '+this.limit+' cm limit.','bad')
   else if(r.depth<=this.limit-3)this.end(n,'level','Level recovered',fmt(r.depth)+' cm, below the reset threshold.')
   if(r.depth>=50)this.start(n,'spill','Overflow','Channel storage full. Excess volume is counted as spill.','bad')
   else if(r.depth<=47)this.end(n,'spill','Overflow stopped','Freeboard restored.')
 }
 evaluate(n,r){
   if(!n.link){
     if(this.t-n.seen>=30)this.start(n,'offline','Communications lost','No valid packet for 30 seconds.')
     return
   }
   n.seen=this.t
   this.end(n,'offline','Link restored','Packets received.')
   if(!n.echo)this.start(n,'echo','Missing echo','No depth measurement. Level evaluation suspended.')
   else this.end(n,'echo','Echo restored','Air gap available again.')
   if(r.gas>2500)this.start(n,'gas','ADC excursion',r.gas+' raw counts. Gas concentration unknown.')
   else if(r.gas<=2200)this.end(n,'gas','ADC recovered','Signal below reset threshold.')
   this.checkLevel(n,r)
   const span=n.rows.slice(-11)
   if(span.length===11&&span.every(x=>x.flow!=null&&x.flow<=1&&x.depth!=null)){
      const rise=round1(r.depth-span[0].depth)
      if(rise>=5)this.start(n,'block','Possible blockage','Flow ≤ 1 L/min for 10 s. Depth rose '+fmt(rise)+' cm, from '+fmt(span[0].depth)+' to '+fmt(r.depth)+' cm.','bad')
   }
   const last=n.rows.slice(-6)
   if(last.length===6&&last.every(x=>x.flow>=4&&x.gap!=null&&x.gap>=8))this.end(n,'block','Flow recovered','Flow ≥ 4 L/min and gap ≥ 8 cm for 5 s.')
 }
 status(n){
   const c=n.cases
   if(c.offline)return ['Offline','dim']
   if(!n.link)return ['No signal','dim']
   if(c.echo)return ['Echo missing','warn']
   if(c.spill)return ['Overflow','bad']
   if(c.level)return ['High water','bad']
   if(c.block)return ['Possible blockage','bad']
   if(c.gas)return ['ADC excursion','warn']
   if(n.flow<=1)return ['Low flow','warn']
   if(n.block>=15)return ['Restricted','warn']
   if(n.h>32)return ['Elevated','warn']
   return ['Normal flow','ok']
 }
 step(){
   this.t++
   const {t,random}=this
   // Autonomous disturbances choose an eligible site and gate. No timeline or stored sensor frames.
   if(this.auto&&t>=this.next){
      const eligible=this.nodes.filter(n=>n.auto&&n.block<1&&n.target===0&&n.link)
      let n=this.nodes[this.focus]
      if(!eligible.includes(n))n=eligible[Math.floor(random()*eligible.length)]
      if(n){
         this.setBlock(n,100,true)
         n.clearAt=t+34+Math.floor(random()*10)
      }
      this.focus=null;this.next=t+21+Math.floor(random()*14)
   }
   for(const n of this.nodes){
     if(n.clearAt!=null&&t>=n.clearAt)this.setBlock(n,0,true)
     n.noise=.76*n.noise+.24*(random()-.5)
     const weather=.82+.14*Math.sin(t*.19+n.phase)+.09*Math.cos(t*.63+n.phase)+n.noise
     const catchment=n.up?1.6:n.base
     n.runoff=catchment*(.66+n.rain/36)*Math.max(.35,weather+.18)
   }
   for(let j=0;j<5;j++)this.advance(.2)
   for(const n of this.nodes){
     const depth=n.echo&&n.link?round1(n.h):null
     const r={t,material:n.material,water:n.water,depth,gap:depth==null?null:round1(50-depth),flow:n.link?round1(n.flow):null,
        inflow:n.link?round1(n.inflow):null,exit:n.link?round1(n.exit):null,
        tail:n.link?round1(n.k):null,block:Math.round(n.block),rain:n.rain,spill:round1(n.spill),
        gas:n.link?Math.round((n.gasTest?2700:520)+random()*42):null,
        temp:n.link?round1(25+n.phase/2+n.noise):null,rh:n.link?Math.round(57+n.rain*.25+n.phase+random()):null}
     n.rows.push(r);if(n.rows.length>301)n.rows.shift()
     n.last=r;this.evaluate(n,r)
   }
 }
 advance(dt){
   // Compute all fluxes from the same time level before updating either store.
   for(const n of this.nodes){
      const profile=materials[n.material]
      n.block=clamp(n.target,n.block-profile.clear*dt,n.block+profile.build*dt)
      const free=Math.pow((100-n.block)/100,profile.power)
      const capacity=n.base*Math.pow(n.h/17,1.4)
      n.flow=Math.min(n.a*n.h*60/dt,free*capacity*Math.sqrt(clamp((n.h+9-n.k)/9,0,1)))
      const pressure=n.down?Math.sqrt(clamp((n.k+15-n.down.h)/10,0,1)):1
      n.exit=Math.min(n.b*n.k*60/dt,n.base*Math.pow(n.k/15,1.4)*pressure)
   }
   for(const n of this.nodes){
     n.inflow=n.runoff+(n.up?n.up.exit:0)
     const left=n.a*n.h+dt*(n.inflow-n.flow)/60
     const right=n.b*n.k+dt*(n.flow-n.exit)/60
     const lost=Math.max(0,left-n.a*50)+Math.max(0,right-n.b*50)
     n.h=clamp(left/n.a,0,50);n.k=clamp(right/n.b,0,50)
     n.spill=lost*60/dt;n.spilled+=lost
     n.pond=clamp((n.pond||0)+lost*.8-dt*.07,0,1)
     this.totalSpill+=lost;this.totalIn+=n.runoff*dt/60
     if(!n.down)this.totalOut+=n.exit*dt/60
   }
 }
}
function insight(n){
 const last=n.last,h=[n.rows.at(-11),n.rows.at(-6),last]
 if(n.rows.length<11||n.rows.slice(-11).some(r=>r.depth==null||r.flow==null))return {score:null,forecast:null}
 let score=null
 try{if(typeof predict==='function')score=predict(h)}catch{}
 return {score,forecast:round1(clamp(2*last.depth-h[0].depth,0,50))}
}
