// No caching or fetch interception. All readings remain in their original session.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('push',e=>{
 e.waitUntil((async()=>{
  let msg
  try{msg=e.data.json()}catch{}
  if(!msg?.uid)msg={title:'DrainWatch · Paired station',body:'Open Mobile alerts to check the paired simulation.'}
  await self.registration.showNotification(msg.title,{body:msg.body,tag:'paired-'+(msg.uid||'notice'),icon:'./drain-192.png',data:{paired:true},timestamp:msg.t?msg.t*1000:Date.now()})
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  for(const w of windows)w.postMessage({type:'refresh-phone'})
 })())
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 e.waitUntil((async()=>{
  const data=e.notification.data||{}
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  const page=tabs.find(w=>w.id===data.clientId)||tabs.find(w=>/\/(index\.html)?$/.test(new URL(w.url).pathname))
  if(page){await page.focus();page.postMessage({type:'open-mobile',...data});return}
  await self.clients.openWindow(new URL('./#alerts',self.registration.scope).href)
 })())
})
