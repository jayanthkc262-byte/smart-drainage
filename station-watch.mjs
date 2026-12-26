// Terminal simulation only. Run with Node 24. No board, reading or user accounts are accessed.
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {randomUUID} from 'node:crypto'
import {createInterface} from 'node:readline'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'

const origin='https://drainwatch-network.flatpike129.chatgpt.site'
const getFile=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const Network=runInNewContext(getFile('DrainWatch/hydraulics.js')+'\nNetwork')
const now=()=>Math.floor(Date.now()/1000)
const format=t=>new Date(t*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',hour12:false})+' IST'
async function post(action,body){
 const response=await fetch(origin+'/api/phone/'+action,{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},redirect:'error',
  body:JSON.stringify(body),signal:AbortSignal.timeout(10000)
 })
 if(!response.ok)throw Object.assign(new Error('Relay status '+response.status),{status:response.status})
 return response.json()
}
function simulate(station,token,start=now(),seed=Date.now(),log=console.log){
 const net=new Network(seed,start,45),n=net.nodes[station],pending=[]
 net.focus=station
 net.notify=net.onRecovery=e=>{
  if(e.index!==station)return
  log(format(e.t),n.id,e.name,n.last.depth,'cm')
  if(pending.length>=300){pending.shift();log('Queue full. Oldest event dropped.')}
  pending.push({test:false,token,station,limit:net.limit,depth:n.last.depth,observed:e.t,uid:randomUUID(),kind:e.tag})
 }
 function command(key){
  if(key==='b'){n.rain=95;net.setBlock(n,100)}
  if(key==='c'){n.rain=12;net.setBlock(n,0)}
  if(key==='a'){n.rain=12;net.setBlock(n,0,true);net.focus=station}
  if(key==='t')pending.push({test:true,token,station,limit:net.limit,uid:randomUUID(),observed:now()})
 }
 function advance(time){
  if(time-net.t>300||time<net.t-10)throw new Error('Clock gap. Restart the watch and pair again to resume.')
  while(time>net.t)net.step()
 }
 async function send(api){
  while(pending.length){
   const record=pending[0]
   if(now()-record.observed>=86400){pending.shift();log('An unsent event expired.');continue}
   const result=await api('send',record)
   log('Relay',record.kind??'test',result.result)
   if(record===pending[0])pending.shift()
  }
 }
 return {n,net,pending,advance,command,send}
}
async function selfTest(){
 const start=now()-140,sim=simulate(3,'local-fixture',start,4,()=>{})
 sim.net.auto=false
 sim.command('b');sim.advance(start+60)
 const items=[]
 assert.deepEqual(sim.pending.map(p=>p.kind),['block','level','spill'])
 assert(sim.pending[1].depth>=45)
 const original=sim.pending[0].uid
 await assert.rejects(sim.send(async()=>{throw Error('offline')}))
 sim.command('c');sim.advance(start+140)
 await sim.send(async (method,data)=>{
  assert.equal(method,'send');assert.equal(data.station,3);items.push(data);return {result:'page'}
 })
 assert.equal(items[0].uid,original)
 for(const k of ['level_ok','block_ok','spill_ok'])assert(items.some(p=>p.kind===k))
 assert.deepEqual(sim.pending,[])
 assert.throws(()=>sim.advance(start+450),/Clock gap/)
 console.log('Station Watch passed. Tested storm, recovery, interrupted delivery and clock gap offline.')
}
async function main(station){
 if(!Number.isInteger(station)||station<0||station>=180)throw Error('Choose a station number from 1 through 180.')
 if(!process.stdout.isTTY||!process.stdin.isTTY)throw Error('Open an interactive terminal for private pairing.')
 console.log('Smart City Drainage | Simulated station '+(station+1)+' | 45 cm limit | No physical sensors')
 const {code,token}=await post('create',{station})
 console.log('On your own phone visit '+origin+'/#alerts and open Pair phone.')
 console.log('Private code valid for five minutes',code.match(/.{1,4}/g).join(' '))
 let ended=false,sim,offline=false,nextCheck=0
 const cli=createInterface({input:process.stdin,output:process.stdout})
 const stop=()=>{ended=true}
 cli.on('SIGINT',stop);cli.on('close',stop);process.on('SIGTERM',stop)
 cli.on('line',input=>{
  const key=input.trim().toLowerCase()
  if(key==='q')stop()
  else if(!sim)console.log('Waiting for a paired receiver.')
  else if(['b','c','a','t'].includes(key))sim.command(key)
  else console.log(format(now()),sim.n.id,sim.n.last.depth,'cm',sim.n.last.flow,'L/min',sim.pending.length,'pending')
 })
 try{
  while(!ended){
   if(sim)sim.advance(now())
   try{
    if(now()>=nextCheck){
     const s=await post('state',{token})
     if(s.paired&&!sim){
      sim=simulate(station,token)
      console.log('Paired',sim.n.id,sim.n.name,'| expires',format(s.expires))
      console.log('Synthetic auto mode. Type a command then Enter. b = block, c = clear, a = auto, t = test, q = disconnect. Enter for status.')
     }
     nextCheck=now()+(sim?15:3)
    }
    if(sim)await sim.send(post)
    if(offline)console.log('Relay online.')
    offline=false
   }catch(e){
    if(e.status===410){console.log('Pairing expired or disconnected.');break}
    if(e.status&&e.status<500&&e.status!==429)throw e
    if(!offline)console.log('Relay busy or unavailable. Keeping pending events in memory and retrying.')
    offline=true
   }
   await sleep(offline?8000:600)
  }
 }finally{
  cli.close()
  try{await post('unlink',{token});console.log('Watch disconnected.')}
  catch{console.log('Could not unlink. Disconnect in Mobile alerts on the phone.')}
 }
}
try{
 if(process.argv[2]==='--self-test')await selfTest()
 else await main(Number(process.argv[2]??4)-1)
}catch(e){console.error(e.message);process.exitCode=1}
