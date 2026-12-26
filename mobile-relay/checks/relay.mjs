import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createECDH,createDecipheriv,hkdfSync,randomBytes,generateKeyPairSync,verify} from 'node:crypto'
const read=file=>readFileSync(file,'utf8')
const {default:app}=await import('data:text/javascript;base64,'+Buffer.from(read('dist/server/index.js')).toString('base64'))
const db=new DatabaseSync(':memory:')
for(const m of JSON.parse(read('drizzle/meta/_journal.json')).entries)db.exec(read('drizzle/'+m.tag+'.sql'))
const DB={prepare:q=>({bind:(...vals)=>({first:()=>db.prepare(q).get(...vals),all:()=>({results:db.prepare(q).all(...vals)}),run:()=>({meta:db.prepare(q).run(...vals)})})}),batch:qs=>qs.map(q=>q.run())}
const vapid=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
const as64=b=>Buffer.from(b).toString('base64url')
const un64=s=>Buffer.from(s,'base64url')
const sk=vapid.privateKey.export({format:'jwk'})
const env={DB,DW_STORAGE_KEY:as64(randomBytes(32)),DW_PUSH_PUBLIC:as64(Buffer.concat([Buffer.from([4]),un64(sk.x),un64(sk.y)])),DW_SIGNING_KEY:JSON.stringify(sk)}
const origin='https://drainwatch-network.flatpike129.chatgpt.site'
const call=async (path,data,code=200,from=origin)=>{
 const req=new Request(origin+'/api/phone/'+path,data?{method:'POST',headers:{origin:from,'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 const res=await app.fetch(req,env)
 const obj=await res.json()
 assert.equal(res.status,code,path+' '+obj.error)
 return obj
}
assert.equal((await call('config')).key,env.DW_PUSH_PUBLIC)
await call('create',{station:0},403,'https://example.org')
await call('create',{station:180},400)
const sender=await call('create',{station:3})
const send={station:3,token:sender.token,test:true,limit:45}
await call('send',send,410)
assert.equal((await call('state',send)).paired,0)
const phone=await call('join',{code:sender.code})
await call('join',{code:sender.code},410)
assert.equal((await call('state',send)).paired,1)
await call('send',{...send,token:phone.token},410)
await call('send',{...send,station:4},400)
await call('send',{...send,test:false,depth:43},400)
assert.equal((await call('send',send)).result,'page')
assert.match((await call('state',phone)).event.body,/Koramangala/)
assert.equal((await call('state',send)).event,null)
await call('send',send,429)
const ecdh=createECDH('prime256v1')
const remote=ecdh.generateKeys(),auth=randomBytes(16)
const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/example-endpoint-only-123456789',keys:{p256dh:as64(remote),auth:as64(auth)}}
await call('delivery',{...phone,subscription:{...subscription,endpoint:'https://example.org/test'}},400)
await call('delivery',{...phone,subscription})
assert(!db.prepare('select secret from phone_links').get().secret.includes('fcm'))
let packet=null
globalThis.fetch=async(url,opts)=>{packet={url,opts};return new Response('',{status:201})}
const level={...send,test:false,depth:45.3,uid:'station_01_event'}
assert.equal((await call('send',level)).result,'accepted')
assert.equal((await call('send',level)).duplicate,true)
assert.equal(packet.url,subscription.endpoint)
const h=packet.opts.headers
const [a,b,c]=h.Authorization.split('t=')[1].split(',')[0].split('.')
assert.equal(JSON.parse(un64(b)).aud,'https://fcm.googleapis.com')
assert(verify('sha256',Buffer.from(a+'.'+b),{key:vapid.publicKey,dsaEncoding:'ieee-p1363'},un64(c)))
const buf=Buffer.from(packet.opts.body),ephemeral=buf.subarray(21,86),salt=buf.subarray(0,16)
assert.equal(buf.readUInt32BE(16),4096)
const input=hkdfSync('sha256',ecdh.computeSecret(ephemeral),auth,Buffer.concat([Buffer.from('WebPush: info\0'),remote,ephemeral]),32)
const get=(name,size)=>Buffer.from(hkdfSync('sha256',input,salt,'Content-Encoding: '+name+'\0',size))
const opener=createDecipheriv('aes-128-gcm',get('aes128gcm',16),get('nonce',12))
opener.setAuthTag(buf.subarray(-16))
const plain=Buffer.concat([opener.update(buf.subarray(86,-16)),opener.final()])
assert.equal(plain.at(-1),2)
const decoded=JSON.parse(plain.subarray(0,-1))
assert.match(decoded.body,/45\.3 cm depth/)
assert.deepEqual(decoded,(await call('state',phone)).event)
db.exec('update phone_links set last_test=0')
globalThis.fetch=async()=>new Response('',{status:410})
assert.equal((await call('send',send)).result,'expired')
assert.equal((await call('state',phone)).push,0)
await call('unlink',phone)
await call('state',send,410)
const invite=await call('create',{station:46})
db.exec('update phone_links set expires=1')
await call('join',{code:invite.code},410)
console.log('PASS · pair, single use, access control, simulated threshold, cooldown, encryption and receipt, expired provider, disconnect and expiry. Provider mocked.')
const desk=await call('create',{station:3})
const recv=await call('join',{code:desk.code,expanded:true})
const sendB={...send,token:desk.token}
const crossing={...sendB,kind:'level',uid:'highwater1234',test:false,depth:47.5}
assert.equal((await call('send',crossing)).result,'page')
await call('send',sendB)
const afterTest=await call('state',recv)
assert.equal(afterTest.history.length,2)
assert.equal(afterTest.event.uid,crossing.uid)
assert.equal(afterTest.history[0].test,true)
await call('ack',{token:desk.token,uid:crossing.uid},410)
await call('ack',{token:recv.token,uid:crossing.uid})
assert((await call('state',desk)).history.find(x=>x.uid===crossing.uid).ack)
assert((await call('send',crossing)).duplicate)
assert.equal((await call('send',{...crossing,uid:'highwater4567'})).result,'quiet')
for(const kind of ['block','echo','offline','spill','level_ok','echo_ok']){
 const depth=kind==='spill'?50:kind==='offline'||kind==='echo'?null:31
 assert.equal((await call('send',{...sendB,kind,test:false,depth})).result,'page')
}
await call('send',{...sendB,kind:'unknown',test:false,depth:49},400)
await call('renew',desk,410)
assert((await call('renew',recv)).expires>=recv.expires)
await call('categories',{...recv,expanded:false})
assert.equal((await call('send',{...sendB,test:false,kind:'echo'})).result,'filtered')
assert.equal((await call('state',recv)).history.length,9)
await call('unlink',desk)
assert.equal(db.prepare('SELECT count(*) AS n FROM phone_events').get().n,0)
console.log('PASS · unread alert retained through test, independent categories, subscription preference, receipt, acknowledgement, renewal and cleanup.')
