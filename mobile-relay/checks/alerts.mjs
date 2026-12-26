import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync,existsSync} from 'node:fs'
const base=existsSync('client/monitor.js')?'client/':'../DrainWatch/'
const js=f=>readFileSync(base+f+'.js','utf8')
const monitor=js('monitor')
const tick=monitor.slice(monitor.indexOf('function tick(){'),monitor.indexOf("document.addEventListener('visibilitychange'"))
const graph=monitor.slice(monitor.indexOf('function graphPath('),monitor.indexOf('function chart('))
const source=[
 'const paths={}',js('hydraulics'),js('alerts'),js('operations'),graph,
 `const widgets={},stationLabel=i=>i,prefBackup={},$=id=>widgets[id],chooseLabel=n=>n.id,safeUpdate=()=>{}
 function pref(k,v){if(v===undefined)return;prefBackup[k]=v}
 function mobileClock(){return Math.floor(Date.now()/1000)}
 function showToast(){}
 function phoneReceiver(){return false}
 function enabledHere(){return false}
 function schedulePoll(){}
 function update(){}
 const dialogs={open:false},link={token:'mock',role:'send',station:3,paired:true,expanded:true,expires:mobileClock()+3600}
 const sent=[],lastAlert={},deliveryInfo={},selected=3
 let lastResult='',queue=[],fails=flaky
 async function mobileAPI(action,data){if(fails){fails=false;throw Error('offline')}sent.push(data);return {result:'page'}}
 const start=mobileClock(),net=new Network(4,start,45),n=net.nodes[selected],current=()=>n
 net.auto=false;net.notify=recordAlarm;net.onRecovery=recordAlarm
 `,tick,
 `(async()=>{
 const p=estimate(n,45);assert.equal(p.score,null)
 net.setBlock(n,100);n.rain=95
 for(let i=0;i<60;i+=delay){clock.value+=delay;tick()}
 await new Promise(r=>setImmediate(r))
 assert(n.cases.level&&n.cases.spill)
 assert(n.pond>0)
 assert.equal(estimate(n,45).limit,0)
 assert.equal(estimate(n,45).full,0)
 widgets['#outlook']={};widgets['#watchArea']={value:'all'}
 renderForecast(n)
 const svg=widgets['#outlook'].innerHTML
 assert(!svg.includes('NaN')&&!svg.includes('undefined'))
 assert(svg.includes('M10.00 ')&&svg.includes('L190.00 '))
 delete widgets['#outlook']
 if(flaky){assert(outbox.length>0);await flushAlarms()}
 assert.deepEqual(sent.map(x=>x.kind).join(','),'block,level,spill')
 assert.equal(sent[1].observed-start,20)
 assert.equal(sent[1].depth,n.rows.find(r=>r.t===sent[1].observed).depth);assert(sent[1].depth>=45)
 assert.equal(savedAlerts.length,3)
 localAcknowledge(savedAlerts.find(e=>e.kind==='level').uid)
 assert(n.cases.level.ack)
 net.setBlock(n,0);n.rain=12;clock.value+=45;tick()
 await new Promise(r=>setImmediate(r))
 assert(sent.some(e=>e.kind==='level_ok'));assert(sent.some(e=>e.kind==='block_ok'))
 assert.equal(n.pond,0)
 n.echo=false;clock.value++;tick()
 assert.equal(estimate(n,45).slope,null)
 n.echo=true;clock.value++;tick()
 n.link=false;clock.value+=31;tick()
 n.link=true;clock.value++;tick()
 await new Promise(r=>setImmediate(r))
 for(const kind of ['offline','offline_ok','echo','echo_ok','spill_ok'])assert(sent.some(e=>e.kind===kind),kind)
 assert.equal(new Set(sent.map(e=>e.uid)).size,sent.length)
 assert.equal(outbox.length,0)
 const rows=Array.from({length:11},(_,i)=>({depth:30+i,t:i,flow:1,inflow:11}))
 const model={rows,last:rows[10],link:true,echo:true}
 assert.equal(estimate(model,45).limit,5);assert.equal(estimate(model,45).full,10)
 rows[5].depth=null;assert.equal(estimate(model,45).limit,null)
 console.log('PASS · interval '+delay+'s, network interruption '+flaky+', delivered '+sent.map(e=>e.kind).join(', '))
 })()`].join('\n')
for(const delay of [1,60]){
 const clock={value:1800000000}
 await vm.runInNewContext(source,{clock,Date:class extends Date{static now(){return clock.value*1000}},assert,delay,flaky:delay>1,console,crypto,setImmediate,setTimeout,clearTimeout})
}
