const respond=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
const failure=(code,status=400)=>respond({error:code},status)
const gone=()=>failure('unavailable',410)
const nowSec=()=>Math.floor(Date.now()/1000)
const makeCode=()=>Array.from(random(7),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()
const validToken=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(s)
const alarmNames={level:'Maximum level reached',block:'Possible blockage',spill:'Overflow',offline:'Station offline',echo:'Depth sensor fault',gas:'Raw ADC excursion',level_ok:'Water level recovered',block_ok:'Flow restored',spill_ok:'Overflow stopped',offline_ok:'Station reconnected',echo_ok:'Depth signal restored',gas_ok:'Raw ADC recovered',test:'Phone test'}
const validEvent=uid=>typeof uid==='string'&&/^[A-Za-z0-9_-]{12,48}$/.test(uid)
const stripMeta=({ack,order,delivery,...event})=>event
async function relay(req,env,url) {
 if(!env.DB)return failure('offline',503)
 const action=url.pathname.slice('/api/phone/'.length)
 const stamp=nowSec()
 const sql=(q,...vals)=>env.DB.prepare(q).bind(...vals)
 const ready=!!(env.DW_SIGNING_KEY&&env.DW_PUSH_PUBLIC&&env.DW_STORAGE_KEY)
 if(req.method==='GET'&&action==='config')return respond({service:'DrainWatch',key:ready?env.DW_PUSH_PUBLIC:null})
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json')||req.headers.get('origin')!==url.origin)return failure('origin',403)
 if(Number(req.headers.get('content-length'))>4096)return failure('size',413)
 const raw=await req.text()
 if(raw.length>4096)return failure('size',413)
 let data
 try{data=JSON.parse(raw)}catch{return failure('format')}
 if(!data||typeof data!=='object')return failure('format')
 if(action==='create'){
  if(!Number.isInteger(data.station)||!locations[data.station])return failure('station')
  const secret=b64(random(32)),code=makeCode()
  const sid=await digest(secret)
  const results=await env.DB.batch([
   sql('DELETE FROM phone_links WHERE expires<=?',stamp),
   sql('INSERT INTO phone_links(sender,invitation,station,expires) SELECT ?,?,?,? WHERE (SELECT count(*) FROM phone_links)<500',
      sid,await digest(code),data.station,stamp+300)
  ])
  if(!results[1].meta.changes)return failure('busy',429)
  return respond({token:secret,code,station:data.station,expires:stamp+300})
 }
 if(action==='join'){
  if(typeof data.code!=='string'||!(/^[A-F0-9]{14}$/.test(data.code)))return gone()
  const receiver=b64(random(32)),rid=await digest(receiver)
  const sealed=ready&&validSubscription(data.subscription)?await protect(env,rid,data.subscription):null
  const row=await sql('UPDATE phone_links SET invitation=NULL,receiver=?,secret=?,expires=?,expanded=? WHERE invitation=? AND expires>? RETURNING station,expires,expanded',
   rid,sealed,stamp+86400,Number(data.expanded===true),await digest(data.code),stamp).first()
  return row?respond({...row,token:receiver,push:!!sealed}):gone()
 }
 if(!validToken(data.token))return gone()
 const token=await digest(data.token)
 if(action==='unlink'){
  await sql('DELETE FROM phone_links WHERE sender=? OR receiver=? OR expires<=?',token,token,stamp).run()
  return respond({removed:true})
 }
 if(action==='renew'){
  const expires=stamp+86400
  const r=await sql('UPDATE phone_links SET expires=? WHERE receiver=? AND expires>?',expires,token,stamp).run()
  return r.meta.changes?respond({expires}):gone()
 }
 if(action==='categories'){
  if(typeof data.expanded!=='boolean')return failure('format')
  const r=await sql('UPDATE phone_links SET expanded=? WHERE receiver=? AND expires>?',Number(data.expanded),token,stamp).run()
  return r.meta.changes?respond({expanded:data.expanded}):gone()
 }
 if(action==='ack'){
  if(!validEvent(data.uid))return failure('format')
  const r=await sql('UPDATE phone_events SET acknowledged=COALESCE(acknowledged,?) WHERE uid=? AND kind<>? AND sender=(SELECT sender FROM phone_links WHERE receiver=? AND expires>?)',stamp,data.uid,'test',token,stamp).run()
  return r.meta.changes?respond({ack:true}):gone()
 }
 if(action==='state'){
  const row=await sql('SELECT sender,station,expires,expanded,receiver IS NOT NULL AS paired,secret IS NOT NULL AS push,receiver=? AS receiving,message,receipt FROM phone_links WHERE (sender=? OR receiver=?) AND expires>?',token,token,token,stamp).first()
  if(!row)return gone()
  const {sender,message,receiving,...state}=row
  const latest=await sql('SELECT id,body,delivery,acknowledged FROM phone_events WHERE sender=? ORDER BY id DESC LIMIT 100',sender).all()
  const history=latest.results.map(e=>({...JSON.parse(e.body),order:e.id,ack:e.acknowledged,delivery:e.delivery}))
  const legacy=message?JSON.parse(message):null
  // Preserve the old client's view. A test must never displace a station alarm.
  const event=history.find(e=>!e.test)||legacy||history[0]||null
  return respond({...state,event:receiving&&event?stripMeta(event):null,history})
 }
 if(action==='delivery'){
  if(data.subscription!==null&&(!ready||!validSubscription(data.subscription)))return failure('unsupported')
  const sealed=data.subscription?await protect(env,token,data.subscription):null
  const r=await sql('UPDATE phone_links SET secret=? WHERE receiver=? AND expires>?',sealed,token,stamp).run()
  return r.meta.changes?respond({push:!!sealed}):gone()
 }
 if(action!=='send')return failure('unknown',404)
 const row=await sql('SELECT station,receiver,secret,expanded FROM phone_links WHERE sender=? AND expires>? AND receiver IS NOT NULL',token,stamp).first()
 if(!row)return gone()
 const {test,depth,limit}=data
 const kind=test?'test':(data.kind??'level')
 if(typeof test!=='boolean'||typeof kind!=='string'||!Object.hasOwn(alarmNames,kind)||(!test&&kind==='test')||
   row.station!==data.station||!Number.isFinite(limit)||limit<25||limit>50||
   (depth!=null&&(!Number.isFinite(depth)||depth<0||depth>50))||
   (kind==='level'&&(depth==null||depth<limit))||(kind==='spill'&&depth!==50))return failure('reading')
 if(!row.expanded&&!test&&kind!=='level')return respond({result:'filtered'})
 const uid=data.uid??b64(random(12))
 if(!validEvent(uid))return failure('format')
 const repeated=await sql('SELECT delivery FROM phone_events WHERE sender=? AND uid=?',token,uid).first()
 if(repeated)return respond({result:repeated.delivery,duplicate:true})
 const when=Number.isSafeInteger(data.observed)&&data.observed<=stamp+5&&data.observed>stamp-86400?data.observed:stamp
 const label=locations[row.station]
 const desc=test?'Test only. Limit '+limit+' cm.':(depth==null?'Depth unavailable.':depth.toFixed(1)+' cm depth.')+' Limit '+limit+' cm.'
 const delayed=stamp-when>5
 const msg={station:row.station,uid,t:when,test,kind,depth:depth??null,limit,title:'Smart City Drainage · '+alarmNames[kind],
  body:label+' · '+desc+(delayed?' Delayed report.':'')+' · Laptop simulation'}
 const body=JSON.stringify(msg)
 const startState=row.secret?'sending':'page'
 // A retry uses the same UID. Keep real crossings even inside an OS banner cooldown.
 const results=await env.DB.batch([
  sql(`INSERT OR IGNORE INTO phone_events(sender,uid,kind,recorded,body,delivery)
    SELECT sender,?,?,?,?,CASE WHEN ?<>'test' AND EXISTS (SELECT 1 FROM phone_events WHERE sender=? AND kind=? AND recorded>? AND delivery<>'quiet') THEN 'quiet' ELSE ? END
    FROM phone_links WHERE sender=? AND receiver=? AND expires>? AND (?=0 OR last_test<=?)
    AND (SELECT count(*) FROM phone_events WHERE sender=? AND recorded>?)<32`,
    uid,kind,stamp,body,kind,token,kind,stamp-30,startState,token,row.receiver,stamp,Number(test),stamp-8,token,stamp-60),
  sql(`UPDATE phone_links SET last_test=CASE WHEN ?=1 THEN ? ELSE last_test END,
   last_level=CASE WHEN ?='level' THEN ? ELSE last_level END,
   message=CASE WHEN ?='level' THEN ? ELSE message END,receipt=?
   WHERE sender=? AND EXISTS (SELECT 1 FROM phone_events WHERE sender=? AND uid=? AND body=?)`,
   Number(test),stamp,kind,stamp,kind,body,startState,token,token,uid,body),
  sql('DELETE FROM phone_events WHERE sender=? AND id IN (SELECT id FROM phone_events WHERE sender=? AND kind=? ORDER BY id DESC LIMIT -1 OFFSET ?)',token,token,kind,test?5:60)
 ])
 if(!results[0].meta.changes)return failure('cooldown',429)
 const inserted=await sql('SELECT delivery FROM phone_events WHERE sender=? AND uid=?',token,uid).first()
 if(!inserted)return gone()
 let result=inserted.delivery
 if(result==='sending'){
  try{result=await pushViaProvider(env,await protect(env,row.receiver,row.secret,true),msg)}catch{result='failed'}
  await env.DB.batch([
    sql('UPDATE phone_events SET delivery=? WHERE sender=? AND uid=?',result,token,uid),
    sql("UPDATE phone_links SET receipt=?,secret=CASE WHEN ?='expired' AND secret=? THEN NULL ELSE secret END WHERE sender=? AND receiver=?",result,result,row.secret,token,row.receiver)
  ])
 }
 return respond({result})
}
export default {
 async fetch(request,env) {
  const url=new URL(request.url)
  if(url.pathname.startsWith('/api/phone/')){
   try{return await relay(request,env,url)}catch{return failure('offline',503)}
  }
  if(url.pathname==='/'||url.pathname==='/index.html')return new Response(homePage,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}})
  if(env.ASSETS)return env.ASSETS.fetch(request)
  return new Response('Not found',{status:404})
 }
}
