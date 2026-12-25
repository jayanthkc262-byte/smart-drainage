'use strict'
// All answers use a snapshot of this tab's simulated measurements. No state writes.
let conversation=[],focusSite=null
// The score and projection share a single 11-sample window. Missing signals suppress both.
const latestScan=new WeakMap()
function scanNetwork(nodes){
 for(const n of nodes)if(latestScan.get(n)?.sample!==n.last)
   latestScan.set(n,{sample:n.last,...insight(n)})
}
function trend(n,seconds=10){
 const rows=n.rows.slice(-seconds-1)
 if(rows.length<=seconds||rows.some(r=>r.depth==null)||rows.at(-1).t-rows[0].t!==seconds)return null
 return round1(rows.at(-1).depth-rows[0].depth)
}
function assessment(n){
 const r=n.last,change=trend(n)
 const rise=change==null?'':change>0?' Up '+fmt(change)+' cm in 10 s.':change<0?' Down '+fmt(-change)+' cm in 10 s.':' No depth change in 10 s.'
 if(!n.link||!n.echo||r.depth==null||r.flow==null)return ['Incomplete signal',why(n),'dim']
 if(r.spill>0)return ['Overflow detected','The channel is full. Excess water is spilling at '+fmt(r.spill)+' L/min. Review the outlet and upstream inflow.','bad']
 if(n.cases.level)return ['High water',fmt(r.depth)+' cm depth. Reset requires a reading at or below '+(net.limit-3)+' cm.'+rise,'bad']
 if(n.cases.block)return ['Possible blockage',n.cases.block.body+' Current flow is '+fmt(r.flow)+' L/min.','bad']
 if(n.cases.gas)return ['ADC excursion','Gas sensor at '+r.gas+' raw counts. An uncalibrated signal cannot identify a gas or its concentration.','warn']
 if(r.flow<=1||n.block>=15)return ['Restricted outlet','The screen is '+r.block+'% obstructed. '+fmt(r.inflow)+' L/min enters and '+fmt(r.flow)+' L/min passes the screen.'+rise,'warn']
 if(change!=null&&change>3)return ['Rising water','Depth rose '+fmt(change)+' cm over 10 s. The current limit is '+net.limit+' cm.','warn']
 if(change!=null&&change< -3)return ['Water draining','Depth fell '+fmt(-change)+' cm in 10 s. Outlet flow is '+fmt(r.flow)+' L/min.','ok']
 if(r.depth>=32)return ['Elevated water','Current depth is '+fmt(r.depth)+' cm.'+rise,'warn']
 return ['Flow within limits','Depth is '+fmt(net.limit-r.depth)+' cm below the alert limit. '+(change==null?'Collecting 10 seconds of trend data.':'Outlet flow is '+fmt(r.flow)+' L/min.'+rise),'ok']
}
function updateInsights(n){
 const [title,detail,tone]=assessment(n),a=latestScan.get(n)
 const count=net.nodes.filter(x=>latestScan.get(x)?.score!=null).length
 $('#scanStatus').textContent=count?count+' of '+net.nodes.length+' sites scored · View ranking':'Collecting 11 samples for model scores…'
 const score=a.score==null?'—':Math.round(a.score*100)+'/100'
 $('#signals').innerHTML='<div class="finding"><b class="'+tone+'">'+title+'</b><small>'+n.id+' · '+stamp(n.last.t)+' IST</small></div><p>'+detail+'</p><div class="insightNumbers"><div>Model score <b>'+score+'</b></div><div>10 s projection <b>'+fmt(a.forecast)+' cm</b></div></div><button id="etaNote" class="link" data-act="Forecast">Flood outlook</button>'
}
function analyse(text,defaultNode){
 const q=text.toLowerCase().trim().replace(/bangalore/g,'bengaluru').replace(/mysore/g,'mysuru').replace(/ramanagara/g,'bengaluru south')
 const ids=[...q.matchAll(/\bdn[\s-]*0*(\d+)\b/g)]
 if(ids.some(m=>!net.nodes[+m[1]-1]))return {text:'Choose a station between DN-01 and DN-180.',nodes:[]}
 const explicit=ids.map(m=>net.nodes[+m[1]-1])
 const areas=net.nodes.filter(n=>n.zoneIndex<6&&q.includes(n.name.toLowerCase())&&!q.includes('vijayanagara'))
 const named=[...new Set([...explicit,...areas])]
 const district=districts.find(d=>q.includes(d.toLowerCase()))||(/\bbengaluru\b/.test(q)?districts[0]:null)
 const position=[/culvert|road drain/,/man\s?hole|inspection chamber/,/tunnel|sump/,/trunk|large drain|main drain/,/outfall/].findIndex(re=>re.test(q))
 const pool=net.nodes.filter(n=>(!district||district===n.district)&&(position<0||position===n.position))
 const live=pool.filter(n=>n.last.depth!=null&&n.echo&&n.link).sort((a,b)=>b.last.depth-a.last.depth)
 const requested=position>=0||district
 const site=named[0]||(requested?(live[0]||pool[0]):defaultNode)
 const r=site.last
 const result=(text,nodes=[site])=>({text,nodes})
 const brief=n=>chooseLabel(n)+' · '+fmt(n.last.depth)+' cm · '+fmt(n.last.flow)+' L/min · '+net.status(n)[0]
 const values=nodes=>nodes.slice(0,5).map(brief).join('\n')
 if(/upload|send|clear (the|my)|dispatch|set (the|my)|block (the|this)|change (the|my)/.test(q))return result('Read-only analysis. Use the station controls to change a simulated outlet or alert limit.',[])
 if(/how long|time to limit|time to overflow|time until|when will|overflow time/.test(q)&&typeof projectionText==='function')return result(projectionText(site))
 if(/(top|rank|highest|largest|network).*(model|score)|(model|score).*rank/.test(q)){
   scanNetwork(pool)
   const scored=pool.filter(n=>latestScan.get(n).score!=null).sort((a,b)=>latestScan.get(b).score-latestScan.get(a).score||b.last.depth-a.last.depth)
   const top=scored.slice(0,3)
   if(!top.length)return result('No valid model scores yet. Each station needs 11 consecutive depth and flow readings.',[])
   return result(scored.length+' of '+pool.length+' sites scored. Highest experimental blockage scores\n'+top.map(n=>chooseLabel(n)+' · '+Math.round(100*latestScan.get(n).score)+'/100 · '+fmt(n.last.depth)+' cm · '+fmt(n.last.flow)+' L/min').join('\n')+'\nThe forest was trained on synthetic patterns. These scores are not flood probabilities. Water alarms use separate thresholds.',top)
 }
 if(/compare|versus|\bvs\b/.test(q)||named.length>1){
    const pair=named.length>1?named.slice(0,2):[site,site.down||site.up]
    const [a,b]=pair,diff=a.last.depth==null||b.last.depth==null?null:round1(a.last.depth-b.last.depth)
    return result(values(pair)+'\n'+(diff==null?'A depth is missing, so the difference is unknown.':diff===0?'The two depths match.':a.id+' is '+fmt(Math.abs(diff))+' cm '+(diff>0?'deeper':'shallower')+' than '+b.id+'.'),pair)
 }
 if(/debris|muddy|mud |tyre|tire |plastic|bottles|silt|leaves|logs |concrete|rubble|sacks|material|turbidity|what is blocking/.test(q)){
   return result(chooseLabel(site)+' · '+Math.round(site.block)+'% obstructed. '+scenarioDescription(site)+' The material and water appearance are simulation settings. The sensors cannot identify debris or measure turbidity.')
 }
 if(/recovery|recover|before/.test(q)){
   const e=net.events.find(e=>e.index===site.index&&e.tag==='block'&&e.closed)
   if(!e)return result('No recorded blockage recovery for '+site.id+' in the event history.')
   const rows=site.rows.filter(v=>v.t<e.closed&&v.t>=e.closed-3)
   return result(site.id+' recovered at '+stamp(e.closed)+' IST.\n'+(rows.map(v=>stamp(v.t)+' · '+fmt(v.depth)+' cm · '+fmt(v.flow)+' L/min').join('\n')||'Evidence is outside the five-minute window.'))
 }
 if(/highest|deepest|lowest|ranking|top \d|most water/.test(q)||requested&&!named.length&&!/alert|risk|why|forecast|predict|attention|missing|offline|blocked|priorit|explain|route|score|model|compare|incident|reporting|trend|blockage|sensor|flow/.test(q)){
    const rows=/lowest/.test(q)?live.reverse():live,top=rows.slice(0,3)
    return result(top.length?(district||'Karnataka')+' · '+rows.length+' of '+pool.length+' sites reporting depth. '+(/lowest/.test(q)?'Lowest':'Highest')+' current readings\n'+values(top):'No valid depths in this selection.',top)
 }
 if(/stopped|offline|reporting|missing/.test(q)){
   const rows=pool.filter(n=>!n.link||!n.echo||n.last.depth==null)
   return result(rows.length?rows.length+' sites have missing data.\n'+values(rows):'All '+pool.length+' selected sites have valid depth readings.',rows.slice(0,5))
 }
 if(/attention|urgent|unresolved|maintenance|priorit|all alerts|incidents|which.*block|riskiest/.test(q)){
   const rank=n=>n.cases.spill?6:n.cases.level?5:n.cases.block?4:n.cases.offline?3:n.cases.echo?2:n.cases.gas?1:0
   const rows=pool.filter(n=>/which.*block/.test(q)?n.cases.block:rank(n)).sort((a,b)=>rank(b)-rank(a)||b.h-a.h)
   return result(rows.length?rows.length+' sites with active warnings. Highest priority first.\n'+values(rows):'No matching open incidents across '+pool.length+' sites. Simulation only.',rows.slice(0,5))
 }
 if(/downstream|upstream|route|connected/.test(q)){
   const chain=net.lines[site.zoneIndex]
   return result('Flow order · '+site.zone+'\n'+values(chain)+'\n'+site.id+' sends '+fmt(r.exit)+' L/min to '+(site.down?.id||'the network boundary')+'.',chain)
 }
 if(/forecast|project|predict|will |time to|until|score|model/.test(q)){
    const a=insight(site)
    if(a.forecast==null)return result('A projection needs 11 consecutive valid samples over 10 seconds. Check the sensor status or let the window fill.')
    return result(brief(site)+'\nA straight-line continuation gives '+fmt(a.forecast)+' cm in 10 seconds, '+(a.forecast>=net.limit?'at or above':'below')+' the '+net.limit+' cm limit. '+(a.score==null?'The classifier is unavailable.':'The experimental random forest scores this pattern '+Math.round(a.score*100)+'/100 on synthetic data. This score is not a flood probability.')+' Only sensor rules open incidents.')
 }
 if(/why|alert|cause|explain|risk|block|warning|abnormal|what happened/.test(q)){
   const finding=assessment(site)
   return result(brief(site)+'\n'+finding[0]+'. '+finding[1]+' '+(site.cases.level?site.cases.level.body:'The high-water threshold is '+net.limit+' cm.')+' The blockage rule needs at least 5 cm rise and flow ≤ 1 L/min for 10 seconds.')
 }
 if(/trend|change|rise|rising|last |history/.test(q)){
   const m=q.match(/(\d+)\s*(s|min)/),duration=m?+m[1]*(m[2]==='min'?60:1):10
   if(duration>300||duration<1)return result('Choose a period between 1 and 300 seconds.')
   const v=trend(site,duration)
   return result(v==null?'No continuous '+duration+' s window of valid depth samples at '+site.id+'.':brief(site)+'\nDepth '+(v===0?'held steady':(v>0?'rose ':'fell ')+fmt(Math.abs(v))+' cm')+' over '+duration+' seconds.')
 }
 if(/flow|water|level|depth|status|sensor|reading|how is|rain|gap|temperature|humidity|gas|capacity/.test(q)||named.length){
   return result(brief(site)+'\nAir gap '+fmt(r.gap)+' cm. Inflow '+fmt(r.inflow)+' L/min. Local rain '+r.rain+' mm/h. Temperature '+fmt(r.temp)+' °C, relative humidity '+(r.rh??'—')+'%, gas signal '+(r.gas??'—')+' raw ADC counts. Dashes indicate missing readings.')
 }
 return result('I can compare two stations, rank water levels, explain incidents, show a route or estimate short-term depth. Try “Compare DN-04 and DN-07” or “Highest tunnel levels in Karnataka”.',[])
}
function ai(question){
 modal('DrainWatch AI','<div class="chatMeta">'+ico('ai',20)+'<div>Local analysis · 180 simulated sites<small>Sensor rules and an experimental random forest</small></div>'+button('resetChat','Clear','','link')+'</div><div id="thread" role="log"></div><div class="prompts">'+['Explain '+current().id,'Compare '+current().id+' and '+(current().down||current().up).id,'Blockage material','Highest tunnel levels','Top model scores','Which areas need attention?','10 s forecast','Show route','Missing sensors'].map(t=>button('prompt',t)).join('')+'</div><form id="chat"><input aria-label="Question" placeholder="Ask about a district, asset or site…" required maxlength="220" autocomplete="off"><button class="clear">Ask</button></form><small id="focus"></small>')
 const target=$('#thread')
 function write(row){
   const item=document.createElement('article'),ask=document.createElement('div'),answer=document.createElement('div'),foot=document.createElement('small')
   ask.textContent=row.question;ask.className='question';answer.textContent=row.text;answer.className='reply'
   foot.textContent='Simulation · '+whenIST(row.time)
   item.append(ask,answer,foot)
   if(row.nodes.length){
      const links=document.createElement('div');links.className='prompts'
      links.innerHTML=row.nodes.map(n=>button('pick'+n.index,n.id,'pin','link')).join('')
      item.append(links)
   }
   target.append(item)
 }
 const focusLabel=()=>$('#focus').textContent='Follow-up station · '+chooseLabel(net.nodes[focusSite??selected])+' · Read only'
 conversation.forEach(write)
 if(!conversation.length)target.innerHTML='<h3>What should we check?</h3><p>Compare stations, investigate an alert or review a district. Answers use the readings available when you ask.</p>'
 focusLabel()
 const input=$('#chat input')
 $('#chat').onsubmit=e=>{
   e.preventDefault()
   const ask=input.value.trim()
   if(!ask)return
   const response=analyse(ask,net.nodes[focusSite??selected])
   const row={...response,question:ask,time:net.t}
   if(response.nodes.length)focusSite=response.nodes[0].index
   if(!conversation.length)target.replaceChildren()
   conversation.push(row);write(row)
   if(conversation.length>16){conversation.shift();target.firstElementChild.remove()}
   input.value='';focusLabel();target.scrollTop=target.scrollHeight;input.focus({preventScroll:true})
 }
 if(question){input.value=question;$('#chat').requestSubmit()}
 target.scrollTop=target.scrollHeight
}
