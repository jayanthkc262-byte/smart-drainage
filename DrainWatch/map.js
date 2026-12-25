'use strict'
// A local monitoring map. The optional street layer requests only the visible viewport.
let streetPreference=false
function createMap(root){
 const nodes=inDistrict(),city=current().zoneIndex<6,routeLines=districtLines()
 const tones=[['ok','Normal'],['warn','Watch'],['bad','Critical'],['dim','Offline']]
 const opt=(value,label)=>'<option value="'+value+'">'+label+'</option>'
 const tool=(action,label,icon=action)=>'<button type="button" data-map="'+action+'" title="'+label+'" aria-label="'+label+'">'+ico(icon,19)+'</button>'
 const allowTiles=/^https?:$/.test(location.protocol)
 root.innerHTML=`
 <section class="atlas" aria-label="Interactive district map">
   <div class="geoToolbar">
     <div class="geoSearch">${ico('search',19)}<input id="geoQuery" type="search" aria-label="Find a station in Karnataka" autocomplete="off" placeholder="Find a district, area or station ID" aria-expanded="false" aria-controls="geoResults"><div id="geoResults" hidden></div></div>
     <select id="geoAsset" aria-label="Map asset type"><option value="">All asset types</option>${assets.map(a=>opt(a.type,a.type)).join('')}</select>
     <select id="geoState" aria-label="Map status"><option value="">All statuses</option>${tones.map(([k,t])=>opt(k,t)).join('')}</select>
     <button data-map="routes" class="routeButton" aria-pressed="true">${ico('layers')}Routes</button>
   </div>
   <div class="atlasBody">
     <div class="atlasCanvas" role="region" aria-label="${current().district} station map" tabindex="0" aria-description="Drag or use arrow keys to pan. Use plus and minus to zoom.">
       <div id="geoScene">
         <div class="roadDrawing"></div><div class="roadTiles"></div><div id="riskSpots" aria-hidden="true"></div><div id="geoNames"></div>
         <svg id="geoPaths" aria-hidden="true"></svg><div id="geoPins"></div>
       </div>
       <div class="mapStyles"><button data-map="heat" aria-pressed="false">Risk</button><button data-map="plan" aria-pressed="true">${city?'City plan':'Route plan'}</button>${allowTiles?'<button data-map="street" aria-pressed="false">Street map</button>':''}</div>
       <div class="mapTools">${tool('expand','Expand map')}${tool('plus','Zoom in')}${tool('minus','Zoom out')}${tool('fit','Fit all stations','home')}${tool('target','Centre on selected station')}</div>
       <div class="mapNorth" aria-hidden="true">N<svg viewBox="0 0 20 24"><path d="M10 1 18 22 10 17 2 22Z" fill="#123e32"/><path d="M10 1V17L18 22Z" fill="#74a599"/></svg></div>
       <div id="geoNotice" role="status" hidden></div>
       <div class="geoCredit"><span>Simulated locations</span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" hidden>© OpenStreetMap contributors</a></div>
     </div>
     <div class="geoLegend">${tones.map(([k,t])=>'<button data-tone="'+k+'" aria-pressed="false"><i></i>'+t+' <strong></strong></button>').join('')}<span id="geoCount"></span></div>
   </div>
   <aside class="stationFocus" aria-label="Station readings"></aside>
 </section>`
 const atlas=root.querySelector('.atlas'),frame=$('.atlasCanvas'),scene=$('#geoScene'),pane=$('.stationFocus')
 const state=$('#geoState'),asset=$('#geoAsset'),search=$('#geoQuery'),results=$('#geoResults'),notice=$('#geoNotice')
 const ctrl=key=>atlas.querySelector('[data-map="'+key+'"]')
 const pins=new Map(),world=new Map(),points=new Map(),background=$('.roadDrawing'),tileLayer=$('.roadTiles')
 let heat=false,w=0,h=0,fitZoom=1,scale=1,cx=0,cy=0,streets=false,lines=true,disposed=false,expanded=false
 let renderId=0,tileTimer,noticeTimer,hideTimer,activeIndex=-1,resultsNodes=[],options=[],prevEligible='',shown=null
 const total=nodes.length,centre=city?[210,146]:[215,160]
 const horiz=city?356:309,vert=city?257:202
 const origin=mapWorld(mapPosition(nodes[0])),[x0,y0]=layoutPoint(nodes[0]),unit=(city?.001:.00019)/360
 const ratio=1/Math.cos(mapPosition(nodes[0])[0]*Math.PI/180)
 const unitX=(x)=>origin[0]+(x-x0)*unit
 const unitY=(y)=>origin[1]+(y-y0)*unit*ratio
 for(const n of nodes)world.set(n,mapWorld(mapPosition(n)))
 const sceneX=x=>w/2+(x-cx)*scale,sceneY=y=>h/2+(y-cy)*scale
 function message(text,sticky=false){
   clearTimeout(noticeTimer);notice.textContent=text;notice.hidden=!text
   if(text&&!sticky)noticeTimer=setTimeout(()=>{notice.hidden=true},4500)
 }
 function fit(){
   fitZoom=Math.min((w-10)/(horiz*unit),(h-34)/(vert*unit*ratio))
   scale=fitZoom;cx=unitX(centre[0]);cy=unitY(centre[1])
   render()
 }
 function resize(){
   const width=frame.clientWidth,height=frame.clientHeight
   if(width<1||height<1||disposed||w===width&&h===height)return
   const original=scale===fitZoom,old=scale/fitZoom
   w=width;h=height
   if(original)fit()
   else{fitZoom=Math.min((w-10)/(horiz*unit),(h-34)/(vert*unit*ratio));scale=fitZoom*old;render()}
 }
 function focusPoint(n,close=false){
   if(!n)return
   const pos=world.get(n)
   cx=pos[0];cy=pos[1]
   if(close)scale=Math.max(scale,fitZoom*(city?2.5:1.6))
   render()
 }
 function magnify(amount,px=w/2,py=h/2){
   const next=clamp(scale*amount,fitZoom,fitZoom*(streets?20:5))
   cx+=(px-w/2)*(1/scale-1/next);cy+=(py-h/2)*(1/scale-1/next)
   scale=next;render()
 }
 function requestRender(){
   if(!renderId)renderId=requestAnimationFrame(()=>{renderId=0;render()})
 }
 function tiles(){
   if(disposed||!streets)return
   const z=clamp(Math.round(Math.log2(scale/256)),5,18),count=2**z,px=scale/count
   const x1=Math.floor(cx*count-w/2/px),x2=Math.floor(cx*count+w/2/px)
   const y1=Math.floor(cy*count-h/2/px),y2=Math.floor(cy*count+h/2/px)
   const wanted=new Set()
   for(let x=x1;x<=x2;x++)for(let y=y1;y<=y2;y++){
     const key=z+'-'+x+'-'+y;wanted.add(key)
     let tile=tileLayer.querySelector('[data-tile="'+key+'"]')
     if(!tile){
       tile=document.createElement('img');tile.alt='';tile.draggable=false;tile.dataset.tile=key
       tile.referrerPolicy='strict-origin-when-cross-origin'
       tile.onerror=()=>{if(streets&&tile.isConnected&&!disposed){layer(false);message('Street tiles unavailable. Showing the bundled plan.')}}
       tile.src='https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png'
       tileLayer.append(tile)
     }
     tile.style.cssText='left:'+sceneX(x/count)+'px;top:'+sceneY(y/count)+'px;width:'+(px+.55)+'px;height:'+(px+.55)+'px'
   }
   for(const tile of [...tileLayer.children])if(!wanted.has(tile.dataset.tile))tile.remove()
 }
 function layer(use){
   streetPreference=streets=use;atlas.classList.toggle('streets',use);$('.geoCredit a').hidden=!use
   ctrl('plan').setAttribute('aria-pressed',!use);ctrl('street')?.setAttribute('aria-pressed',use)
   if(!use){tileLayer.replaceChildren();scale=Math.min(scale,fitZoom*5)}
   render()
 }
 function labels(){
   if(streets)return
   const [pinX,pinY]=points.get(current())
   const currentPin=pins.get(current())
   const markerY=pinY+(currentPin.classList.contains('bottomLabel')?37:-37)
   const busy=[[pinX+parseFloat(currentPin.style.getPropertyValue('--shift')),markerY,84]]
   let html=''
   const names=city?mapLabels:[[215,78,current().district,2]]
   const screenX=x=>sceneX(unitX(x)),screenY=y=>sceneY(unitY(y))
   const project=(x,y,name,k=0,road=false)=>{
     const X=screenX(x),L=name.length*(k===2?4.95:3.43)+5
     if(X<L||X>w-L||k===1&&scale/fitZoom<1.48)return
     const Y=(road?[0]:[0,-15,16,-28,28]).map(d=>screenY(y)+d).find(py=>{
       if(py<16||py>h-21||py<65&&X-L<217||X+L>w-61&&py<247)return false
       if(busy.some(([a,b,r])=>Math.abs(X-a)<r+L&&Math.abs(py-b)<20))return false
       return ![...points.values()].some(([a,b])=>Math.abs(X-a)<L+8&&Math.abs(py-b)<15)
     })
     if(Y==null)return
     busy.push([X,Y,L])
     html+='<span class="geoLabel '+(road?'roadTag':'cityText'+k)+'" style="left:'+X+'px;top:'+Y+'px">'+name+'</span>'
   }
   if(city){
     if(w<560)busy.push([w/2,h*.17+9,58])
     if(w<560)html+='<span class="planHeading">Bengaluru</span>'
     if(w>=560)project(181,168,'Bengaluru',2)
     for(const [x,y,name] of [[79,85,'NH 48'],[190,84,'NH 44'],[316,136,'NH 75'],[103,212,'NH 275'],[245,266,'NH 44'],[283,197,'ORR']])project(x,y,name,0,true)
   }
   for(const args of names)if(!city||args[3]!==2)project(...args)
   $('#geoNames').innerHTML=html
 }
 function render(){
   if(!w||!h||disposed)return
   cx=clamp(cx,unitX(32),unitX(389));cy=clamp(cy,unitY(14),unitY(286))
   const x=sceneX(unitX(-210)),y=sceneY(unitY(-200))
   background.style.cssText='left:'+x+'px;top:'+y+'px;width:'+860*scale*unit+'px;height:'+720*scale*unit*ratio+'px'
   if(streets){clearTimeout(tileTimer);tileTimer=setTimeout(tiles,95)
     for(const el of tileLayer.children){
       const [z,u,v]=el.dataset.tile.split('-').map(Number),sz=scale/2**z
       el.style.cssText='left:'+sceneX(u/2**z)+'px;top:'+sceneY(v/2**z)+'px;width:'+(sz+.55)+'px;height:'+(sz+.55)+'px'
     }
   }
   for(const n of nodes){
     const [a,b]=world.get(n),px=sceneX(a),py=sceneY(b),pin=pins.get(n)
     points.set(n,[px,py]);pin.style.left=px+'px';pin.style.top=py+'px'
     pin.classList.toggle('bottomLabel',py<73)
     pin.style.setProperty('--shift',(clamp(px,82,w-82)-px)+'px')
     pin.style.visibility=px<0||py<0||px>w||py>h?'hidden':''
   }
   if(heat)drawHeat()
   // Place the selected label in the least crowded adjacent space, keeping its tip on the pin.
   const [px,py]=points.get(current()),p=pins.get(current())
   if(city&&px>0&&px<w&&py>0&&py<h){
     const offsets=[0,56,-56,30,-30],candidates=[]
     for(const dy of [-37,37])for(const dx of offsets){
       const x=clamp(px+dx,80,w-80),y=py+dy
       let cost=(y<18||y>h-20||y<68&&x<292||x>w-138&&y<240)?30:0
       for(const [a,b] of points.values())if(Math.abs(a-x)<88&&Math.abs(b-y)<24)cost+=2
       candidates.push({cost:cost+Math.abs(x-px)/90+(dy>0?.1:0),x,dy})
     }
     const best=candidates.sort((a,b)=>a.cost-b.cost)[0]
     p.style.setProperty('--shift',(best.x-px)+'px');p.classList.toggle('bottomLabel',best.dy>0)
   }
   ctrl('minus').disabled=scale<=fitZoom*1.001;ctrl('plus').disabled=scale>=fitZoom*(streets?19.999:4.999)
   atlas.classList.toggle('detailed',!city||scale/fitZoom>=2)
   labels()
   $('#geoPaths').innerHTML=routeLines.map(line=>{
     const d=line.map((n,i)=>(i?'L':'M')+points.get(n).join(' ')).join(' ')
     return '<g class="'+(line.includes(current())?'flowPath':'')+'"><path class="trace" d="'+d+'"/><path d="'+d+'"/></g>'
   }).join('')
 }
 for(const n of nodes){
   const p=document.createElement('button')
   p.className='geoPin';p.dataset.locate=n.index;p.setAttribute('aria-label',chooseLabel(n))
   p.innerHTML='<i></i><span></span>'
   p.onclick=()=>select(n)
   p.onfocus=()=>{if(!p.matches(':focus-visible'))return;const [x,y]=points.get(n);if(x<26||y<26||x>w-26||y>h-26)focusPoint(n)}
   $('#geoPins').append(p);pins.set(n,p)
 }
 function select(n,close=false){
   if(!n)return
   selected=n.index;focusSite=selected;zoom=1
   if(!world.has(n)){
     draw();return
   }
   if(close)focusPoint(n,true)
   else render()
   refresh()
 }
 const eligible=n=>(!asset.value||asset.value===n.asset.type)&&(!state.value||state.value===net.status(n)[1])
 function filter(){
   const matches=nodes.filter(eligible)
   if(matches.length&&!matches.includes(current())){
     selected=matches[0].index;focusSite=selected
   }
   fit();refresh()
 }
 function detail(n){
   if(n===shown)return
   shown=n
   if(!n){pane.innerHTML='<div class="geoEmpty">'+ico('search',26)+'<h2>No matching stations</h2><p>Change the asset type or status to see more sites.</p><button data-map="reset">Clear filters</button></div>';return}
   const [lat,lng]=mapPosition(n)
   pane.innerHTML=`
     <div class="geoPaneTop"><span class="nodeid">${n.id}</span><div id="geoPill"></div></div>
     <h2>${n.name}</h2><p class="siteSub">${city?n.asset.type+' · '+n.zone:n.district+' district'}</p>
     <div class="stationLevel"><div>Water depth<b id="geoDepth"></b></div><span id="geoLimit"></span></div>
     <div class="levelTrack"><i></i><b></b></div>
     <div class="geoMeters">${['Inflow','Outlet flow','Obstruction','Rainfall'].map(k=>'<div>'+k+'<b></b></div>').join('')}</div>
     <div class="geoSignal"><b>${ico('pulse',17)} Station status</b><p id="geoReason"></p><small id="geoScenario"></small><small id="geoStamp"></small></div>
     <div class="geoCommands"><button data-act="Overview" class="clear">Open station</button><button data-act="explain">${ico('ai',17)}Ask AI</button></div>
     <a class="geoOsm" href="https://www.openstreetmap.org/#map=15/${lat.toFixed(5)}/${lng.toFixed(5)}" target="_blank" rel="noopener">${ico('pin',16)}View area on OpenStreetMap</a>`
 }
 function drawHeat(){
   if(!heat)return
   const html=[]
   for(const n of nodes){
    if(!eligible(n)||!points.has(n))continue
    const [x,y]=points.get(n),p=estimate(n,net.limit),k=riskClass(n,p)
    const size=(k==='bad'?164:k==='warn'?122:80)*Math.min(1.4,Math.sqrt(scale/fitZoom))
    html.push('<span class="'+k+'" style="left:'+x+'px;top:'+y+'px;width:'+size+'px;height:'+size+'px"></span>')
   }
   safeUpdate($('#riskSpots'),html.join(''))
 }
 function refresh(){
   const visible=nodes.filter(eligible),totals={ok:0,warn:0,bad:0,dim:0}
   const signature=visible.map(n=>n.index).join(',')
   if(visible.length&&!visible.includes(current())){
     selected=visible[0].index;focusSite=selected;render()
   }
   if(signature!==prevEligible){prevEligible=signature;message(visible.length?'':'No stations match these filters',!visible.length)}
   for(const [n,p] of pins){
      const [title,k]=net.status(n);totals[k]++
      p.hidden=!visible.includes(n);p.dataset.tone=k
      p.setAttribute('aria-pressed',n===current());p.title=chooseLabel(n)+' · '+title+' · '+fmt(n.last.depth)+' cm'
      p.querySelector('span').textContent=n.name+(n===current()?' · '+fmt(n.last.depth)+' cm':'')
   }
   $$('.geoLegend button').forEach(b=>{
      b.querySelector('strong').textContent=totals[b.dataset.tone]
      b.setAttribute('aria-pressed',b.dataset.tone===state.value)
   })
   $('#geoCount').textContent=visible.length+' / '+total+' sites'
   $('#geoPaths').style.display=lines&&visible.length?'':'none'
   for(const [i,g] of [...$('#geoPaths').children].entries())g.style.display=routeLines[i].some(a=>visible.includes(a))?'':'none'
   ctrl('target').disabled=!visible.length
   drawHeat()
   const n=visible.length?current():null
   detail(n);if(!n)return
   const r=n.last
   $('#geoPill').innerHTML=pill(n);$('#geoDepth').innerHTML=number(r.depth,'cm')
   $('#geoLimit').textContent=heat?'To limit · '+etaText(estimate(n,net.limit).limit):'Limit '+net.limit+' cm'
   $('.levelTrack i').style.cssText='width:'+(r.depth||0)*2+'%;background:'+(n.cases.level?'var(--bad)':'var(--teal)')
   $('.levelTrack b').style.left=net.limit*2+'%'
   const readings=[number(r.inflow,'L/min'),number(r.flow,'L/min'),r.block+'%',r.rain+' <small>mm/h</small>']
   $$('.geoMeters b').forEach((b,i)=>b.innerHTML=readings[i])
   const finding=assessment(n)
   $('#geoReason').textContent=finding[1]
   $('#geoScenario').textContent=waterModes[n.water]+' · '+materials[n.material].label
   $('#geoStamp').textContent=stamp(net.t)+' IST · Simulation'
 }
 const pointers=new Map()
 function distance(){const [[a,b],[c,d]]=[...pointers.values()];return Math.hypot(a-c,b-d)}
 frame.onpointerdown=e=>{
   if(e.target.closest('button,a')||e.button!==0)return
   frame.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);frame.classList.add('panning')
 }
 frame.onpointermove=e=>{
   if(!pointers.has(e.pointerId))return
   const [x,y]=pointers.get(e.pointerId),d=pointers.size===2?distance():0
   pointers.set(e.pointerId,[e.clientX,e.clientY])
   if(d>0){magnify(distance()/d);return}
   cx-=(e.clientX-x)/scale;cy-=(e.clientY-y)/scale;requestRender()
 }
 frame.onlostpointercapture=frame.onpointercancel=frame.onpointerup=e=>{
   pointers.delete(e.pointerId);if(!pointers.size)frame.classList.remove('panning')
 }
 const wheel=e=>{
   if(e.ctrlKey||e.metaKey)return
   if(innerWidth<820&&!frame.matches(':focus-within'))return
   e.preventDefault();const rect=frame.getBoundingClientRect()
   magnify(Math.exp(clamp(-e.deltaY*.003,-.48,.48)),e.clientX-rect.left,e.clientY-rect.top)
 }
 frame.addEventListener('wheel',wheel,{passive:false})
 frame.ondblclick=e=>{if(e.target.closest('button,a'))return;const r=frame.getBoundingClientRect();magnify(1.7,e.clientX-r.left,e.clientY-r.top)}
 frame.onkeydown=e=>{
   const k=e.key
   if(k==='+'||k==='=')magnify(1.5)
   else if(k==='-')magnify(1/1.5)
   else if(k==='Home')fit()
   else if(k.startsWith('Arrow')){
     cx+=(Number(k==='ArrowRight')-Number(k==='ArrowLeft'))*60/scale
     cy+=(Number(k==='ArrowDown')-Number(k==='ArrowUp'))*60/scale
     render()
   }else return
   e.preventDefault()
 }
 function hideResults(){
   results.hidden=true;activeIndex=-1;search.setAttribute('aria-expanded',false)
 }
 function jump(n){
   hideResults();search.value='';asset.value='';state.value=''
   select(n,true)
 }
 function searchSites(){
   const val=search.value.trim()
   if(!val){hideResults();return}
   const matches=net.nodes.filter(n=>mapMatches(n,val))
   const id=val.match(/^dn[ -]*0*(\d+)$/i)
   resultsNodes=matches.sort((a,b)=>id?Number(b.index+1===+id[1])-Number(a.index+1===+id[1]):0)
   activeIndex=-1
   results.innerHTML=resultsNodes.map(n=>'<button type="button" data-result="'+n.index+'"><span class="nodeid">'+n.id+'</span><span>'+siteName(n)+(n.zoneIndex<6?' · '+n.asset.type:'')+'</span></button>').join('')||'<p>No matching station</p>'
   options=[...results.querySelectorAll('button')]
   search.setAttribute('aria-expanded',true);results.hidden=false;results.scrollTop=0
 }
 search.oninput=search.onfocus=searchSites
 search.onkeydown=e=>{
   if(e.key==='Escape')return hideResults()
   if(results.hidden)return
   if(e.key==='Enter'&&resultsNodes.length){e.preventDefault();jump(resultsNodes[Math.max(0,activeIndex)]);return}
   if(!['ArrowDown','ArrowUp'].includes(e.key)||!options.length)return
   e.preventDefault()
   activeIndex=clamp(activeIndex+(e.key==='ArrowDown'?1:-1),0,options.length-1)
   options.forEach((o,i)=>o.classList.toggle('hovered',i===activeIndex))
   options[activeIndex].scrollIntoView({block:'nearest'})
 }
 $('.geoSearch').onfocusout=e=>{if(!e.currentTarget.contains(e.relatedTarget))hideTimer=setTimeout(hideResults,150)}
 $('.geoSearch').onfocusin=()=>clearTimeout(hideTimer)
 function toggleExpand(){
   expanded=!expanded;atlas.classList.toggle('expandedMap',expanded)
   document.body.classList.toggle('onlyMap',expanded)
   ctrl('expand').innerHTML=ico(expanded?'shrink':'expand',19)
   ctrl('expand').setAttribute('aria-label',ctrl('expand').title=expanded?'Exit expanded map':'Expand map')
   resize()
 }
 const escape=e=>{if(e.key==='Escape'&&expanded&&!dialogs.open)toggleExpand()}
 document.addEventListener('keydown',escape)
 atlas.onclick=e=>{
   const el=e.target.closest('button')
   if(!el)return
   if(el.hasAttribute('data-result'))return jump(net.nodes[+el.dataset.result])
   if(el.closest('.geoLegend')){state.value=state.value===el.dataset.tone?'':el.dataset.tone;filter();return}
   switch(el.dataset.map){
    case 'plus':magnify(1.5);break
    case 'minus':magnify(1/1.5);break
    case 'fit':fit();break
    case 'expand':toggleExpand();break
    case 'target':focusPoint(nodes.find(n=>eligible(n)&&n===current()),true);break
    case 'reset':state.value='';asset.value='';filter();break
    case 'plan':layer(false);break
    case 'street':layer(true);break
    case 'heat':heat=!heat;el.setAttribute('aria-pressed',heat);$('#riskSpots').hidden=!heat;message(heat?'Simulation · Red at limit, amber watch, green lower, grey unknown. No flood boundaries.':'Risk layer hidden');refresh();break
    case 'routes':lines=!lines;el.setAttribute('aria-pressed',lines);refresh();break
   }
 }
 state.onchange=asset.onchange=filter
 if(!city)atlas.classList.add('town')
 const observer=new ResizeObserver(resize);observer.observe(frame)
 resize()
 if(streetPreference&&allowTiles)layer(true)
 return {refresh,dispose(){
   disposed=true;observer.disconnect();clearTimeout(noticeTimer);clearTimeout(hideTimer);clearTimeout(tileTimer);cancelAnimationFrame(renderId)
   document.body.classList.remove('onlyMap');document.removeEventListener('keydown',escape)
 }}
}
