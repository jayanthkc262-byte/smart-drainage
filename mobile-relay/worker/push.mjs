// Standard Web Push. RFC 8291 single-record aes128gcm and RFC 8292 VAPID.
// Private key material is supplied by the hosting environment.
const utf = s => new TextEncoder().encode(s)
const json64 = v => b64(utf(JSON.stringify(v)))
const random = n => crypto.getRandomValues(new Uint8Array(n))
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
const decode = s => Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')), c=>c.charCodeAt(0))
const concat = (...parts) => Uint8Array.from(parts.flatMap(p=>[...new Uint8Array(p)]))
const digest = async s=>b64(await crypto.subtle.digest('SHA-256',utf(s)))
function validSubscription(s) {
 try {
  if(!s||typeof s.endpoint!=='string'||s.endpoint.length>2048) return false
  const addr=new URL(s.endpoint)
  const roots={
   'https://fcm.googleapis.com':'/fcm/send/',
   'https://web.push.apple.com':'/',
   'https://updates.push.services.mozilla.com':'/wpush/',
   'https://wns2-par02p.notify.windows.com':'/w/'
  }
  return Object.hasOwn(roots,addr.origin)&&addr.href===s.endpoint&&!addr.username&&!addr.password&&!addr.hash&&!addr.search&&
    addr.pathname.startsWith(roots[addr.origin])&&/^\/[A-Za-z0-9_:./=-]{16,}$/.test(addr.pathname)&&
    /^[a-zA-Z0-9_-]{87}$/.test(s.keys.p256dh)&&decode(s.keys.p256dh)[0]===4&&/^[a-zA-Z0-9_-]{22}$/.test(s.keys.auth)
 } catch{return false}
}
async function hkdf(input,salt,info,length) {
 const base=await crypto.subtle.importKey('raw',input,'HKDF',false,['deriveBits'])
 return crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},base,8*length)
}
async function payload(keys,text) {
 const ec={name:'ECDH',namedCurve:'P-256'}
 const remote=decode(keys.p256dh)
 const subscriber=await crypto.subtle.importKey('raw',remote,ec,false,[])
 const sender=await crypto.subtle.generateKey(ec,true,['deriveBits'])
 const pub=await crypto.subtle.exportKey('raw',sender.publicKey)
 const shared=await crypto.subtle.deriveBits({name:'ECDH',public:subscriber},sender.privateKey,256)
 const input=await hkdf(shared,decode(keys.auth),concat(utf('WebPush: info\0'),remote,pub),32)
 const salt=random(16)
 const raw=await hkdf(input,salt,utf('Content-Encoding: aes128gcm\0'),16)
 const iv=await hkdf(input,salt,utf('Content-Encoding: nonce\0'),12)
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt'])
 const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,concat(utf(text),[2]))
 if(sealed.byteLength>3900)throw Error('Too large')
 return concat(salt,[0,0,16,0,65],pub,sealed)
}
async function pushViaProvider(env,subscription,message) {
 if(!validSubscription(subscription))throw Error('Unsupported provider')
 const key=JSON.parse(env.DW_SIGNING_KEY)
 const jwt=json64({typ:'JWT',alg:'ES256'})+'.'+json64({
  aud:new URL(subscription.endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,
  sub:'https://drainwatch-network.flatpike129.chatgpt.site/'
 })
 const signer=await crypto.subtle.importKey('jwk',key,{name:'ECDSA',namedCurve:'P-256'},false,['sign'])
 const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},signer,utf(jwt))
 const body=await payload(subscription.keys,JSON.stringify(message))
 const res=await fetch(subscription.endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(7500),headers:{
  'Authorization':'vapid t='+jwt+'.'+b64(signature)+', k='+env.DW_PUSH_PUBLIC,
  'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream','TTL':'120','Urgency':'high'
 },body})
 return res.ok?'accepted':(res.status===404||res.status===410?'expired':'failed')
}
// Bind each encrypted subscription to the high-entropy receiver identity.
async function protect(env,receiver,value,opening=false) {
 const key=await crypto.subtle.importKey('raw',decode(env.DW_STORAGE_KEY),'AES-GCM',false,[opening?'decrypt':'encrypt'])
 const bytes=opening?decode(value):null
 const iv=opening?bytes.slice(0,12):random(12)
 const alg={name:'AES-GCM',iv,additionalData:utf(receiver)}
 if(opening)return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(alg,key,bytes.slice(12))))
 return b64(concat(iv,await crypto.subtle.encrypt(alg,key,utf(JSON.stringify(value)))))
}
