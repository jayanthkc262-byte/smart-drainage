'use strict'
const projectName=document.title,limit=+pref('limit')
const net=new Network(Date.now()^Math.floor(Math.random()*2**30),Math.floor(Date.now()/1000),limit>=25&&limit<=50?limit:45)
const pages={Overview:'Network overview',Network:'Area network',Map:'Monitoring map',Incidents:'Incidents',Alerts:'Alert centre',Forecast:'Flood outlook',Analytics:'Analytics',Project:'Project & components'}
const at=k=>$('[data-act="'+k+'"]')
const control=(id,label,low,high,unit)=>'<label class="adjust">'+label+'<b id="'+id+'Value"></b><input type="range" aria-label="'+label+'" id="'+id+'" min="'+low+'" max="'+high+'" step="1" data-unit="'+unit+'"></label>'
const head=(title,extra='')=>'<div class="cap"><h2>'+title+'</h2>'+extra+'</div>'
const pill=n=>{const [label,kind]=net.status(n);return '<span class="pill '+kind+'"><i></i>'+label+'</span>'}
const siteName=n=>n.zoneIndex<6?n.name:n.district+' · '+n.name
const chooseLabel=n=>n.id+' · '+siteName(n)
const current=()=>net.nodes[selected]
const number=(x,u='')=>fmt(x)+'<small> '+u+'</small>'
const dialogs=$('dialog')
const pageRoute=()=>location.hash==='#forecast'?'Forecast':location.hash==='#history'?'Alerts':location.hash==='#project'?'Project':location.hash==='#map'?'Map':'Overview'
let selected=3,page=pageRoute(),stopCanvas,viewSeconds=60,queue=[],lastAlert={},zoom=1,areaQuery='',zoneFilter='',taskList=[]
try{taskList=JSON.parse(pref('jobs')||'[]').filter(j=>net.nodes[j.i]&&/^\d{4}-\d\d-\d\d$/.test(j.date))}catch{}
function setTheme(theme){document.documentElement.dataset.theme=theme;pref('surface',theme)}
setTheme(pref('surface')==='dark'?'dark':'light')
$('nav').innerHTML=Object.entries(pages).filter(([id])=>id!=='Project').map(([key,name])=>button(key,(key==='Overview'?'Overview':key==='Map'?'Map':name)+(key==='Alerts'?'<span id="alertBadge" hidden></span>':key==='Incidents'?'<span id="badge" hidden></span>':''),key,'flat')).join('')
$$('[data-symbol]').forEach(node=>node.insertAdjacentHTML('afterbegin',ico(node.dataset.symbol,20)))
const inDistrict=()=>net.nodes.filter(n=>n.district===current().district)
const districtLines=()=>net.lines.filter(l=>l[0].district===current().district)
let assetFilter=''
$('#district').innerHTML=districts.map(name=>'<option>'+name+'</option>').join('')
$('#district').onchange=e=>{
 const dest=net.nodes.find(n=>n.district===e.target.value&&n.position===current().position)
 selected=e.target.value===districts[0]?3:dest.index
 zoom=1;assetFilter='';areaQuery='';zoneFilter=page==='Network'?dest.district:'';draw();showToast()
}
function selector(n){
 const options=districtLines().map(line=>'<optgroup label="'+line[0].zone+'">'+line.map(a=>'<option value="'+a.index+'">'+a.id+' · '+a.name+(a.zoneIndex<6?' · '+a.asset.type:'')+'</option>').join('')+'</optgroup>').join('')
 return '<label class="stationChoice"><strong>'+n.name+'</strong>'+ico('down',16)+'<select id="place" aria-label="Select area">'+options+'</select></label>'
}
function overviewStats(){
 const metrics=[['sites','Karnataka sites','sites'],['depth','Avg. water depth','average'],['flow','Total discharge','discharge'],['Incidents','Open incidents','open']]
 return '<section class="metrics" aria-label="Network summary">'+metrics.map(([icon,label,id])=>'<button data-act="'+(id==='open'?'Incidents':id==='sites'?'Network':'totals')+'" class="kpi '+id+'"><span class="symbol">'+ico(icon,23)+'</span><span class="kpiContent">'+label+'<strong id="metric-'+id+'"></strong></span></button>').join('')+'</section>'
}
function totals(){
 const num=net.nodes.filter(n=>n.last.depth!=null),ends=net.lines.map(l=>l.at(-1)).filter(n=>n.last.exit!=null)
 return {depth:num.length?num.reduce((s,n)=>s+n.last.depth,0)/num.length:null,out:ends.length?ends.reduce((s,n)=>s+n.last.exit,0):null,depthCount:num.length,exitCount:ends.length}
}
function explainTotals(){
 const t=totals()
 modal('Network measurements','<p>'+stamp(net.t)+' IST · Simulation snapshot</p><h3>Mean depth · '+fmt(t.depth)+' cm</h3><p>Average of '+t.depthCount+' sites with valid upstream readings. Missing measurements are excluded.</p><h3>Discharge · '+fmt(t.out)+' L/min</h3><p>Combined discharge from '+t.exitCount+' of 36 boundary outlets. Transfers between stations stay inside the network.</p>'+net.lines.map(line=>{const a=line.at(-1);return '<div class="issue">'+button('pick'+a.index,siteName(a),'','link')+'<b>'+fmt(a.last.exit)+' L/min</b></div>'}).join(''))
}
const scenePreferences=new Map()
const isStreet=()=>scenePreferences.get(selected)??(current().position===1||current().position===0)
function streetControls(){
 return '<div class="streetTools">'+weatherTools()+(isStreet()?streetSwitch():'')+button('changeScene',isStreet()?'Asset view':'Street view','','link')+'</div>'
}
function stage(street=isStreet()){
 return '<div class="scene '+(street?'street':current().asset.art)+'">'+(street?'<canvas class="roadCanvas" aria-label="Animated residential street with people, auto rickshaws, trucks and cars"></canvas>':'')+'<div class="sky"><canvas aria-hidden="true"></canvas></div><div class="base"></div><div class="pipe"><canvas id="flow" aria-label="Dynamic water level, outlet screen and moving flow tracers"></canvas><div class="limitline"></div><div class="gateLabel"></div><div class="ruler"></div></div><div class="flowDir"></div></div>'
}
const measures=[['inflow','Inflow','L/min','flow','amber'],['flow','Outlet flow','L/min','pulse','blue'],['depth','Water depth','cm','depth','cyan'],['gap','Air gap','cm','rh','violet']]
function readings(data){
 return '<div class="readings">'+data.map(([key,title,u,icon,col])=>'<div class="reading '+col+'" data-key="'+key+'"><div>'+ico(icon,17)+title+'</div><b></b><svg class="mini" viewBox="0 0 105 18" preserveAspectRatio="none" aria-hidden="true"></svg></div>').join('')+'</div>'
}
function scenarioControls(n){
 const opts=(items,k)=>Object.entries(items).map(([id,v])=>'<option value="'+id+'" '+(n[k]===id?'selected':'')+'>'+(v.label||v)+'</option>').join('')
 return '<div class="scenarios"><label>Water appearance<select id="waterMode">'+opts(waterModes,'water')+'</select></label><label>Blockage material<select id="materialMode">'+opts(materials,'material')+'</select></label></div>'
}
function monitor(){
 const n=current()
 return '<section class="card mainpanel">'+head(selector(n)+'<span class="nodeid">'+n.id+'</span>','<span id="stationState"></span>'+iconBtn('expand','Enlarge section'))+
 '<div class="assetLine">'+(n.zoneIndex<6?n.asset.type:n.district)+'<span class="benchNote">· 50 cm model</span>'+streetControls()+'</div>'+stage()+readings([measures[2],measures[0],measures[1]])+
 '<div class="control">'+scenarioControls(n)+'<div class="sliders">'+control('obstruction','Obstruction',0,100,'%')+control('rain','Rainfall',0,100,' mm/h')+'</div>'+
 '<div class="blockbuttons">'+button('block','Block outlet','lock','block')+button('clear','Clear debris','unseal','clear')+'</div>'+
 '<div class="autoRow"><label class="toggle"><input type="checkbox" id="auto">Auto debris</label><span id="ctlInfo"></span>'+button('levels','Set alert','inbox','link')+'</div></div></section>'
}
function plotCard(){
 return '<section class="card plotcard">'+head('Live telemetry <small id="sampleTime"></small>','<select id="window" aria-label="Chart history">'+[30,60,120,300].map(t=>'<option value="'+t+'" '+(viewSeconds===t?'selected':'')+'>'+t+' s</option>').join('')+'</select>')+
 '<div class="legend"><span class="cyan"><i></i>Depth · cm</span><span class="amber"><i></i>Inflow · L/min</span><span class="blue"><i></i>Outlet · L/min</span></div><div class="plot"><svg id="plot" role="img" aria-label="Rolling depth, inflow and outlet flow by time"></svg><output hidden></output></div></section>'
}
function graphPath(rows,key,x,y){
 let path='',up=false
 for(const r of rows){
   if(r[key]==null){up=false;continue}
   path+=(up?'L':'M')+x(r).toFixed(2)+' '+y(r[key]).toFixed(2)
   up=true
 }
 return path
}
function chart(n){
 const rows=n.rows.slice(-viewSeconds-1),first=net.t-viewSeconds
 const plot=$('#plot'),w=plot.clientWidth,h=plot.clientHeight
 if(!w||!h)return
 const left=28,right=w-28,top=12,bottom=h-30
 const mx=Math.max(20,Math.ceil(Math.max(...rows.map(r=>Math.max(r.flow||0,r.inflow||0)))/10)*10)
 const x=r=>left+(r.t-first)/viewSeconds*(right-left)
 const y=(v,high=50)=>bottom-(bottom-top)*v/high
 let svg='<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--cyan)" stop-opacity=".25"/><stop offset="1" stop-color="var(--cyan)" stop-opacity="0"/></linearGradient></defs>'
 for(let j=0;j<=5;j++){
  const yy=y(j*10)
  svg+='<path d="M'+left+' '+yy+'H'+right+'" stroke="var(--line)" stroke-dasharray="3 4"/><text x="0" y="'+(yy+4)+'">'+j*10+'</text><text text-anchor="end" x="'+w+'" y="'+(yy+4)+'">'+j*mx/5+'</text>'
 }
 const ticks=w<460?2:4
 for(let i=0;i<=ticks;i++){
   let t=first+Math.round(viewSeconds*i/ticks)
   svg+='<text x="'+x({t})+'" y="'+(h-4)+'" text-anchor="middle">'+stamp(t)+'</text>'
 }
 svg+='<path d="M'+left+' '+y(net.limit)+'H'+right+'" stroke="var(--bad)" stroke-dasharray="6 5" opacity=".65"/>'
 for(const [key,color] of [['depth','cyan'],['inflow','amber'],['flow','blue']]){
   const py=v=>y(v,key==='depth'?50:mx)
   const d=graphPath(rows,key,x,py)
   if(key==='depth'&&d&&!d.slice(1).includes('M')&&rows[0][key]!=null&&n.last[key]!=null)svg+='<path fill="url(#shade)" d="'+d+'L'+right+' '+bottom+'H'+x(rows[0])+'Z"/>'
   svg+='<path d="'+d+'" stroke="var(--'+color+')" stroke-width="2" stroke-linejoin="round" fill="none"/>'
   if(n.last[key]!=null)svg+='<circle r="3.5" cx="'+right+'" cy="'+py(n.last[key])+'" fill="var(--'+color+')"/>'
 }
 plot.innerHTML=svg
 plot.onpointermove=e=>{
    const dx=clamp(e.clientX-plot.getBoundingClientRect().left-left,0,right-left)
    const t=first+Math.round(viewSeconds*dx/(right-left))
    const r=rows.find(r=>r.t===t),o=$('output')
    o.hidden=false;o.style.left=Math.max(0,Math.min(w-196,dx))+'px'
    o.textContent=r?stamp(t)+' · '+fmt(r.depth)+' cm\nIn '+fmt(r.inflow)+' / out '+fmt(r.flow)+' L/min':'No samples yet'
 }
 plot.onpointerleave=()=>$('output').hidden=true
}
const mapPoints=[
 [[44,63],[55,67],[64,78],[74,70],[86,75]],
 [[22,8],[33,17],[42,12],[55,21],[69,12]],
 [[61,43],[72,49],[78,38],[86,44],[93,32]],
 [[32,33],[41,29],[53,39],[46,53],[34,51]],
 [[21,70],[31,80],[41,88],[50,80],[58,93]],
 [[9,15],[17,28],[10,42],[17,51],[9,65]]
]
let mapMode='routes',panX=0,panY=0
function points(i){return mapPoints[i]||[[12,24],[32,48],[56,27],[63,60],[83,82]]}
const names=[[31,8,'Jakkur'],[53,12,'Nagavara'],[24,37,'Malleshwaram'],[16,58,'Vijayanagar'],[74,29,'KR Puram'],[74,56,'Marathahalli'],[32,73,'Jayanagar'],[84,83,'Bellandur'],[43,43,'Bengaluru'],[52,88,'BTM Layout'],[14,84,'Kengeri'],[90,23,'Whitefield']]
function mapCard(big=false){
 let links='',pins=''
 for(const line of districtLines()){
    const i=line[0].zoneIndex,coords=points(i)
    net.lines[i].forEach((n,j)=>{
      const [x,y]=coords[j]
      if(j>0){
        const [a,b]=coords[j-1],mid=(a+x)/2,curve='M'+a+' '+b+' L'+mid+' '+(b+(y-b)*.26)+' L'+(mid+(x-a)*.09)+' '+(b+(y-b)*.74)+' L'+x+' '+y
        links+='<path class="underlay" d="'+curve+'"/><path id="edge'+n.index+'" d="'+curve+'"/>'
      }
      pins+='<button class="pin" id="pin'+n.index+'" style="left:'+x+'%;top:'+y+'%" data-act="pick'+n.index+'" aria-label="'+chooseLabel(n)+'" title="'+chooseLabel(n)+'"><i></i><b class="'+(x>82?'west':x<20?'east':'')+(y<21?' below':'')+'">'+n.name+'</b></button>'
    })
 }
 const areas=current().zoneIndex>=6?'':names.map(([x,y,name])=>'<span class="district '+(name==='Bengaluru'?'centre':'')+'" style="left:'+x+'%;top:'+y+'%">'+name+'</span>').join('')
 const layer='<label class="layer">'+ico('layers',17)+'<select aria-label="Map layer" id="layers"><option value="routes">Routes</option><option value="sites">Sites only</option><option value="depth">Depth</option></select></label>'
 return '<section class="card mapcard '+(current().zoneIndex>=6?' districtMap ':'')+(big?'large':'')+'">'+head((current().zoneIndex<6?'Network map':'Route schematic'),layer+iconBtn('Map','Open monitoring map','expand'))+
 '<div class="map"><div class="plane"><svg viewBox="0 0 100 100" preserveAspectRatio="none">'+links+'</svg>'+areas+pins+'</div><div class="zoom">'+iconBtn('plus','Zoom in')+iconBtn('minus','Zoom out')+iconBtn('home','Recenter','target')+'</div><span class="mapNote">'+inDistrict().length+' sites · Illustrative map</span></div><div id="mapSummary"></div></section>'
}
function mapControls(){
 const map=$('.map'),plane=$('.plane')
 $('#layers').value=mapMode
 $('#layers').onchange=e=>{mapMode=e.target.value;redrawMap()}
 let origin
 map.onpointerdown=e=>{
   if(e.target.closest('button')||zoom<=1)return
   map.setPointerCapture(e.pointerId);origin=[e.clientX-panX,e.clientY-panY]
 }
 map.onpointermove=e=>{
   if(!origin)return
   panX=e.clientX-origin[0];panY=e.clientY-origin[1];positionMap()
 }
 map.onlostpointercapture=()=>origin=null
}
function positionMap(){
 const plane=$('.plane'),[x,y]=points(current().zoneIndex)[current().position]
 const w=plane.clientWidth*(zoom-1),h=plane.clientHeight*(zoom-1)
 panX=clamp(panX,-w*(1-x/100),w*x/100)
 panY=clamp(panY,-h*(1-y/100),h*y/100)
 plane.style.transformOrigin=x+'% '+y+'%'
 plane.style.transform='translate('+panX+'px,'+panY+'px) scale('+zoom+')'
 plane.style.setProperty('--inverse',1/zoom)
 plane.parentElement.classList.toggle('zoomed',zoom>1)
}
function redrawMap(){
 const n=current()
 positionMap()
 $('.plane').dataset.mode=mapMode
 at('minus').disabled=zoom<=1;at('plus').disabled=zoom>=2.5
 let normal=0,watch=0,bad=0,lost=0
 for(const a of inDistrict()){
   const [s,k]=net.status(a)
   if(k==='ok')normal++;else if(k==='bad')bad++;else if(k==='dim')lost++;else watch++
   const pin=$('#pin'+a.index)
   const cls='pin '+k+(a===n?' selected':'')
   if(pin.className!==cls)pin.className=cls
   pin.title=chooseLabel(a)+' · '+s+' · '+fmt(a.last.depth)+' cm'
   pin.querySelector('b').textContent=mapMode==='depth'?fmt(a.last.depth)+' cm':a.name
   pin.setAttribute('aria-pressed',a===n?'true':'false')
   if(a.up){
     const edge=$('#edge'+a.index)
     edge.style.animationDuration=clamp(25/(a.up.exit+.001),.5,30)+'s'
     edge.style.animationPlayState=a.up.exit<.1?'paused':'running'
     edge.style.stroke=a.zone===n.zone?'#008477':'#429899'
   }
 }
 $('#mapSummary').innerHTML=[['ok','Normal',normal],['warn','Watch',watch],['bad','Critical',bad],['dim','Offline',lost]].map(([c,l,count])=>'<span><i class="'+c+'"></i>'+l+' <b>'+count+'</b></span>').join('')
}

function stationList(){
 return '<section class="card listing">'+head('Asset directory',button('resetList','Show all','','link'))+'<div class="filters"><input type="search" placeholder="Search Karnataka" aria-label="Find area" id="search"><select id="zone" aria-label="Filter by district"><option value="">All districts</option>'+districts.map(z=>'<option>'+z+'</option>').join('')+'</select></div><div class="filters"><select id="asset" aria-label="Asset class"><option value="">All asset types</option>'+assets.map(a=>'<option>'+a.type+'</option>').join('')+'</select><span id="results"></span></div><div id="areaList"></div></section>'
}
function listRows(){
 const showing=net.nodes.filter(n=>(!zoneFilter||n.district===zoneFilter)&&(!assetFilter||n.asset.type===assetFilter)&&(chooseLabel(n)+' '+n.asset.type+' '+n.district+' '+n.zone).toLowerCase().includes(areaQuery.toLowerCase()))
 $('#results').textContent=showing.length+(showing.length===1?' site':' sites')
 const rows=showing.map(n=>'<button class="stationRow flat" data-act="pick'+n.index+'"><span class="nodeid">'+n.id+'</span><b>'+(n.zoneIndex<6?n.name:n.district)+'<small>'+n.asset.type+(n.zoneIndex<6?' · '+n.zone:'')+'</small></b><span>'+fmt(n.last.depth)+' cm</span>'+pill(n)+'</button>').join('')
 safeUpdate($('#areaList'),rows||'<p>No matching areas</p>')
}
function safeUpdate(el,html){
 if(el.dataset.key===html)return
 const oldFocus=el.contains(document.activeElement)?document.activeElement?.dataset.act:null
 el.dataset.key=html;el.innerHTML=html
 if(oldFocus)el.querySelector('[data-act="'+oldFocus+'"]')?.focus({preventScroll:true})
}
function eventHTML(events,detail=true){
 return events.map(e=>'<article class="event '+e.kind+'"><time>'+stamp(e.t)+'</time><div><b>'+e.name+'</b>'+(detail?'<p>'+e.body+'</p>':'')+'</div>'+button('pick'+e.index,e.id,'','link')+'</article>').join('')||'<p>No events for this area yet.</p>'
}
function signalCard(){
 return '<section class="card insights">'+head(ico('ai',21)+' AI insights',button('ai','Ask AI','', 'link'))+'<div id="signals"></div><button class="link" id="scanStatus" data-act="scores"></button><div class="prompts"><button data-act="explain">Explain readings</button><button data-act="priorities">Review network</button></div></section>'
}
function cases(){
 const list=net.nodes.flatMap(n=>Object.values(n.cases)).sort((a,b)=>b.t-a.t)
 return list.map(e=>'<article class="issue '+e.kind+'"><div><button class="link" data-act="pick'+e.index+'">'+e.id+' · '+siteName(net.nodes[e.index])+'</button><b>'+e.name+'</b><p>'+stamp(e.t)+' · '+e.body+'</p></div>'+(e.ack==null?button('ack'+e.uid,'Acknowledge'):'<time>Seen '+stamp(e.ack)+'</time>')+'</article>').join('')||'<p>No open incidents across the 180 sites.</p>'
}
function routing(n){
 const items=net.lines[n.zoneIndex].map(a=>'<button class="flat hop'+(a===n?' here':'')+'" data-act="pick'+a.index+'" title="Monitor '+a.name+'"><span><i></i>'+a.name+'</span><small></small></button>')
 return '<section class="card route" aria-label="Connected areas in flow order"><div><strong>'+n.zone+'</strong><small>Depth · discharge</small></div>'+items.join('<b aria-hidden="true">→</b>')+'</section>'
}
let activeMap
function draw(){
 activeMap?.dispose();activeMap=null
 if(stopCanvas){stopCanvas();stopCanvas=null}
 const route=page==='Forecast'?'#forecast':page==='Alerts'?'#history':page==='Map'?'#map':page==='Project'?'#project':''
 if(location.hash!==route){
   try{history.replaceState(null,'',location.href.split('#')[0]+route)}catch{}
 }
 const n=current()
 focusSite=selected
 document.body.dataset.page=page;$('#district').value=n.district
 $('h1').textContent=pages[page]
 $$('nav button, #rail [data-act=Project]').forEach(b=>{b.classList.toggle('selected',b.dataset.act===page);if(b.dataset.act===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})
 const wrap=(a,b)=>'<div class="layout">'+a+b+'</div>'
 const feed='<section class="card">'+head('Network events',button('Incidents','Event history','','link'))+'<div id="feed"></div></section>'
 const tasks='<section class="card">'+head('Maintenance checks',button('schedule','Schedule check','plus'))+'<div id="tasks"></div></section>'
 if(page==='Overview')$('#content').innerHTML=overviewStats()+wrap(mapCard(),monitor())+wrap(plotCard(),signalCard())+routing(n)+wrap(feed,detailCard())
 if(page==='Forecast'){$('#content').innerHTML=forecastPage(n);$('#watchArea').onchange=()=>renderForecast(n)}
 if(page==='Alerts'){$('#content').innerHTML=alertCentre();refreshAlertCentre()}
 if(page==='Project')$('#content').innerHTML=projectPage()
 if(page==='Map')activeMap=createMap($('#content'))
 if(page==='Network')$('#content').innerHTML=wrap(mapCard(true),stationList())+tasks
 if(page==='Incidents')$('#content').innerHTML='<section class="card">'+head('Open incidents')+'<div id="cases"></div></section>'+wrap('<section class="card">'+head('All event history',button('networkCSV','Export events','report'))+'<div class="logs" id="feed"></div></section>',signalCard())
 if(page==='Analytics')$('#content').innerHTML='<div class="switchArea">'+selector(n)+'</div>'+readings([...measures.slice(0,2),['temp','Temperature','°C','temp','amber'],['rh','Humidity','%','rh','blue'],['gas','Raw gas','ADC','gas','violet']])+wrap(plotCard(),signalCard())+'<section class="card">'+head('Recent observations',button('csv','Export CSV','report'))+'<div class="logs" id="history"></div></section>'
 if($('.plane'))mapControls()
 if($('#place')){
    $('#place').value=selected
    $('#place').onchange=e=>{selected=+e.target.value;zoom=1;draw();showToast()}
 }
 if($('#projectFlow')){
    stopCanvas=animateSection($('#projectFlow'),current)
 }
 if($('#flow')){
   stopCanvas=animateSection($('#flow'),current)
   $('#waterMode').onchange=e=>{net.setScenario(n,'water',e.target.value);update()}
   $('#materialMode').onchange=e=>{net.setScenario(n,'material',e.target.value);update()}
   $('#auto').onchange=e=>{
     n.auto=e.target.checked
     if(n.auto){if(n.target>0)n.clearAt=net.t+20;else{net.focus=selected;net.next=net.t+5}}
     else {n.clearAt=null;n.target=Math.round(n.block)}
     net.record(n,n.auto?'Automatic debris enabled':'Manual gate control','Applies to this simulated area only.');update()
   }
   $('#obstruction').oninput=e=>{n.auto=false;n.clearAt=null;n.target=+e.target.value;syncControls(n)}
   $('#obstruction').onchange=()=>net.setBlock(n,n.target)
   $('#rain').oninput=e=>{n.rain=+e.target.value;syncControls(n)}
   $('#rain').onchange=()=>net.record(n,'Rainfall adjusted',n.rain+' mm/h local forcing.')
 }
 if($('.route .here')){const b=$('.route .here'),wrap=b.parentElement;wrap.scrollLeft=b.offsetLeft-wrap.offsetLeft-(wrap.clientWidth-b.clientWidth)/2}
 if($('#window'))$('#window').onchange=e=>{viewSeconds=+e.target.value;chart(n)}
 if($('#search')){
   $('#search').value=areaQuery;$('#zone').value=zoneFilter
   $('#search').oninput=e=>{areaQuery=e.target.value;listRows()}
   $('#asset').value=assetFilter
   $('#asset').onchange=e=>{assetFilter=e.target.value;listRows()}
   $('#zone').onchange=e=>{zoneFilter=e.target.value;listRows()}
 }
 update()
}
function syncControls(n){
 $('#materialMode').title=materials[n.material].note
 $('#auto').checked=n.auto&&net.auto;$('#auto').disabled=!net.auto
 for(const [k,val] of [['obstruction',n.target],['rain',n.rain]]){
   const el=$('#'+k);if(+el.value!==val)el.value=val
   el.style.setProperty('--percent',val+'%');$('#'+k+'Value').textContent=val+el.dataset.unit
 }
 $('#ctlInfo').textContent=n.clearAt?'Clears in '+(n.clearAt-net.t)+' s':n.block>0&&n.target===0?'Clearing…':n.auto&&net.auto?'':'Manual'
 at('block').disabled=n.target===100
 at('clear').disabled=n.target===0
}
function update(){
 const n=current(),r=n.last

 scanNetwork(net.nodes)
 activeMap?.refresh()
 const active=net.nodes.reduce((v,a)=>v+Object.keys(a.cases).length,0)
 at('inbox').classList.toggle('notify',active>0)
 at('inbox').title=active+' active incidents'
 $('#badge').hidden=!active;$('#badge').textContent=active
 if($('#metric-sites')){
    const total=totals()
    $('#metric-sites').innerHTML=net.nodes.length+' <small>· '+districts.length+' districts</small>'
    $('#metric-average').innerHTML=number(total.depth,'cm')
    $('#metric-discharge').innerHTML=number(total.out,'L/min')
    $('#metric-open').textContent=active
 }
 if($('#projectFlow')){
    $('#projectReading').textContent=n.id+' · '+fmt(r.depth)+' cm · '+fmt(r.flow)+' L/min'
    $('#projectScene .limitline').style.bottom=net.limit*2+'%'
 }
 if($('#stationState')){
   $('#stationState').innerHTML=pill(n)
   $('.limitline').style.bottom=net.limit*2+'%'
   $('.gateLabel').textContent=Math.round(n.block)+'% blocked'
   $('.gateLabel').classList.toggle('blocked',n.block>50)
   $('.flowDir').innerHTML='<span>Upstream '+fmt(r.depth)+' cm</span><span class="gateInfo">'+(n.spill>.05?'Spill '+fmt(n.spill)+' L/min':'Screen '+Math.round(n.block)+'%')+'</span><span>Downstream '+fmt(r.tail)+' cm</span>'
   $$('.route .hop').forEach((b,i)=>{
     const a=net.lines[n.zoneIndex][i]
     b.querySelector('span').className=net.status(a)[1]
     b.querySelector('small').textContent=fmt(a.last.depth)+' cm · '+fmt(a.last.exit)+' L/min'
     const edge=b.nextElementSibling
     if(edge)edge.style.color=a.exit>.5?'var(--cyan)':'var(--muted)'
   })
   syncControls(n);at('levels').title='High water limit · '+net.limit+' cm'
 }
 $$('.reading').forEach(el=>{
   const k=el.dataset.key,u={depth:'cm',inflow:'L/min',flow:'L/min',gap:'cm',rh:'%',temp:'°C',gas:'ADC'}[k]
   el.querySelector('b').innerHTML=number(r[k],u)
   const h=n.rows.slice(-36),values=h.map(a=>a[k]).filter(x=>x!=null)
   const lo=Math.min(...values)-.1,hi=Math.max(...values)+.1
   const d=graphPath(h,k,a=>105-(r.t-a.t)*3,v=>17-16*(v-lo)/(hi-lo))
   el.querySelector('.mini').innerHTML='<path d="'+d+'" stroke="currentColor" stroke-width="1.6" fill="none" vector-effect="non-scaling-stroke"/>'
 })
 if($('#plot')){$('#sampleTime').textContent=n.name+' · 1 Hz';chart(n)}
 if($('.plane'))redrawMap()
 if($('#areaList')){listRows();tasksHTML()}
 if($('#feed'))safeUpdate($('#feed'),eventHTML(net.events.slice(0,page==='Overview'?4:150)))
 if($('#cases'))safeUpdate($('#cases'),cases())
 if($('#signals'))updateInsights(n)
 if($('#details')){
    $('#details').parentElement.querySelector('[data-act=levels]').lastChild.textContent='Limit '+net.limit+' cm'
    const a=insight(n)
    $('#details').innerHTML='<h3>'+chooseLabel(n)+'</h3><p>'+n.asset.note+' '+why(n)+'</p><p>'+scenarioDescription(n)+'</p><div class="stats">'+[['10 s depth projection',fmt(a.forecast)+' cm'],['Model score',a.score==null?'—':Math.round(a.score*100)+' / 100'],['Downstream depth',fmt(r.tail)+' cm'],['Cumulative spill',fmt(n.spilled)+' L'],['Air gap',fmt(r.gap)+' cm'],['Illustrative depth',r.depth==null?'—':(r.depth*n.asset.design/50).toFixed(2)+' / '+n.asset.design+' m']].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')+'</div><p class="quiet">Illustrative depth uses the same fill fraction at a nominal asset height. Alarms use the bench readings.</p>'+button('sensor','Simulate sensor faults','','link')
 }
 if($('#history'))$('#history').innerHTML='<table><thead><tr><th>IST</th><th>Depth cm</th><th>Gap cm</th><th>In L/min</th><th>Out L/min</th><th>Block %</th><th>ADC</th><th>°C</th><th>RH %</th></tr></thead><tbody>'+n.rows.slice(-90).reverse().map(r=>'<tr><td>'+stamp(r.t)+'</td>'+[r.depth,r.gap,r.inflow,r.flow,r.block,r.gas,r.temp,r.rh].map(v=>'<td>'+(v??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 if($('#inbox'))safeUpdate($('#inbox'),cases()+eventHTML(net.events.slice(0,15)))
 if($('#expanded'))syncExpanded()
 updateOperations(n)
}
function detailCard(){return '<section class="card">'+head('Sensor analysis',button('levels','Limit '+net.limit+' cm','inbox','link'))+'<div id="details"></div></section>'}
let audioCtx,activeOverlay
function why(n){
 const r=n.last
 if(!n.link||!n.echo||r.depth==null||r.flow==null)return !n.link||r.flow==null?'Packets are missing. Current measurements are unknown.':'Echo missing. Depth rules are on hold.'
 const previous=net.events.find(e=>e.index===n.index&&e.tag==='block')
 const msg='Net inflow '+fmt(r.inflow-r.flow)+' L/min. '+(r.spill>0?'Channel at capacity. Spill rate '+fmt(r.spill)+' L/min.':r.inflow-r.flow>.3?'Water is accumulating above the screen.':r.inflow-r.flow<-.3?'Stored water is draining.':'The inflow and outlet rate are close.')
 return (n.cases.block?.body||n.cases.level?.body||(previous?.closed?'Flow recovered at '+stamp(previous.closed)+'.':'No sustained blockage detected.'))+' '+msg
}

function modal(title,body){
 activeOverlay?.();activeOverlay=null
 $('dialog h2').textContent=title
 $('#panel').innerHTML=body
 if(!dialogs.open)dialogs.showModal()
 dialogs.scrollTop=0
}
function closePanel(){dialogs.close();activeOverlay?.();activeOverlay=null;$('#panel').replaceChildren()}
dialogs.addEventListener('cancel',e=>{e.preventDefault();closePanel()})

function settings(){
 modal('Simulation settings','<div class="prompts">'+button('levels','Maximum-level notifications','inbox')+button('theme','Switch theme','theme')+button('sensor','Sensor diagnostics','pulse')+'</div><hr><label class="toggle"><input id="globalAuto" type="checkbox" '+(net.auto?'checked':'')+'> Automatic debris across the network</label><p>Random debris and simulated clearance affect areas in automatic mode. Manual settings remain in effect until you change them. Rainfall and routing continue in either mode.</p><hr>'+button('about','How the model works','','link')+'<a href="replay/index.html">Open the 15-reading reference replay</a>')
 $('#globalAuto').onchange=e=>{
   net.auto=e.target.checked
   if(net.auto){net.next=net.t+6;net.focus=selected}
   else for(const n of net.nodes)if(n.auto&&(n.target>0||n.clearAt!=null))net.setBlock(n,0,true)
   update()
 }
}
function diagnostics(){
 const n=current()
 const set=(key,l)=>'<label class="toggle"><input type="checkbox" data-test="'+key+'" '+(n[key]?'checked':'')+'>'+l+'</label>'
 modal('Sensor diagnostics · '+n.id,'<p>Change the synthetic sensor feed. Hydraulic calculations and time continue in the background. No physical settings are changed.</p>'+set('link','Telemetry connected')+set('echo','Ultrasonic echo available')+set('gasTest','Simulate raw ADC excursion')+'<p>Offline incident after 30 s of missing packets. Screen animation shows the simulated water even if the sensor fails.</p>')
 $$('[data-test]').forEach(el=>el.onchange=()=>{n[el.dataset.test]=el.checked;net.record(n,'Sensor test changed','Updated simulated reading quality.');update()})
}
function about(){
 modal('Simulation model','<p>Each browser runs its own session. A new seed sets the runoff and debris timing on load. The model settles for 90 virtual seconds before logging starts. Only observations from this session are shown. No ESP32 data is collected here.</p><h3>Karnataka · 31 districts</h3><p>Six routes serve 30 Bengaluru Urban examples. Each other district has one independent chain of five assets. There are 36 chains and 180 simulated sites. Map positions, facilities, routes, rain and sensor values are fictional. District names do not establish the existence of a tunnel or drain.</p><p>Each chain connects a road culvert, manhole, tunnel sump, trunk drain and outfall. Their storage coefficients vary by type. Water depth, flow, charts and alerts use a 50 cm bench model. An illustrative full-size depth applies only the same percentage fill to a nominal design height.</p><h3>Water and debris</h3><p>Each site starts with a material preset. Change the material and select Block outlet, or use the obstruction slider for a partial blockage. At an already obstructed station, changing the material retains the current percentage. Material affects buildup, flow resistance and clearance. Water colour is illustrative. No physical sensor identifies the debris or measures turbidity.</p><h3>Water balance</h3><p>Each section has an upstream and a downstream store. Every 0.2 seconds, inflow adds water, screen flow transfers it, and discharge enters the next reach. Volume above the 50 cm crest becomes spill. Rainfall modifies local runoff. Downstream head reduces discharge.</p><p>Outlet capacity varies with depth and the remaining opening. Tracers and ripples are illustrative. This educational model is uncalibrated and cannot predict municipal flooding.</p><h3>Alarm logic</h3><p>Valid depth at or above the configured limit immediately triggers a high-water alarm. The blockage rule requires at least 5 cm rise and flow ≤ 1 L/min throughout 10 seconds. Clear after 5 seconds at flow ≥ 4 L/min and air gap ≥ 8 cm. Unknown data cannot clear these warnings.</p><p>The experimental forest uses three five-second samples. Forecasts extrapolate the most recent 10 seconds. Only sensor rules open incidents. The clock and charts use IST. History is held locally for up to five minutes.</p>')
}
function tasksHTML(){
 safeUpdate($('#tasks'),taskList.map((t,i)=>'<div class="issue"><b>'+chooseLabel(net.nodes[t.i])+'</b><time>'+t.date+'</time>'+button('done'+i,'Complete','check')+'</div>').join('')||'<p>No checks scheduled on this browser.</p>')
}
function schedule(){
 modal('Schedule a check','<p>'+chooseLabel(current())+' · saved in this browser</p><form id="schedule"><input type="date" required aria-label="Date" min="'+dayIST(net.t)+'"><button>Schedule</button></form>')
 $('#schedule').onsubmit=e=>{e.preventDefault();taskList.push({i:selected,date:$('#schedule input').value});pref('jobs',JSON.stringify(taskList));closePanel();tasksHTML()}
}
function showToast(){
 queue=queue.filter(e=>!e.closed||net.t-e.closed<6).sort((a,b)=>Number(!!a.closed)-Number(!!b.closed)||Number(b.index===selected)-Number(a.index===selected)||b.t-a.t)
 const el=$('#toast'),e=queue[0];el.hidden=!e
 if(!e)return
 const n=net.nodes[e.index]
 safeUpdate(el,'<div><b>'+e.name+' · '+siteName(n)+'</b><p>'+stamp(e.t)+' IST · '+e.body+(e.closed?' Recovered at '+stamp(e.closed)+'.':'')+'</p></div>'+button('inspect'+n.index,'Inspect')+iconBtn('dismiss','Mark seen','close'))
}
net.notify=recordAlarm
net.onRecovery=recordAlarm
function syncExpanded(){
 const n=current()
 $('#materialPercent').textContent=Math.round(n.block)+'% blocked · '+fmt(n.last.flow)+' L/min'
 $('#expanded .limitline').style.bottom=net.limit*2+'%'
 $('#expanded .gateLabel').textContent=Math.round(n.block)+'% blocked'
 $('#expanded .flowDir').textContent='Inflow '+fmt(n.last.inflow)+' L/min · Outlet '+fmt(n.last.flow)+' L/min · Depth '+fmt(n.last.depth)+' cm'
}
function toggleRail(visible){
 document.body.classList.toggle('navOpen',visible);$('.menu').setAttribute('aria-expanded',String(visible))
 if(innerWidth<=990)$('#rail').inert=!visible
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('navOpen')){toggleRail(false);$('.menu').focus()}})
window.addEventListener('resize',()=>{if(innerWidth>990)$('#rail').inert=false;else toggleRail(false)})
toggleRail(false)
function navigate(name){closePanel();page=name;draw();window.scrollTo(0,0)}
function choose(i){selected=i;zoom=1;navigate('Overview');showToast()}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]');if(!b)return
 const a=b.dataset.act,n=current()
 if(a==='menu'){toggleRail(!document.body.classList.contains('navOpen'));return}
 toggleRail(false)
 if(Object.hasOwn(pages,a)){navigate(a);return}
 if(a.startsWith('pick')){const same=page==='Overview'&&b.classList.contains('pin');choose(+a.slice(4));if(same&&innerWidth<800)$('.mainpanel').scrollIntoView({block:'start'});return}
 if(a.startsWith('inspect')){queue.shift();showToast();choose(+a.slice(7));return}
 if(a.startsWith('ack')){
    const ev=net.nodes.flatMap(n=>Object.values(n.cases)).find(k=>k.uid===+a.slice(3))
    if(ev?.journalId)localAcknowledge(ev.journalId)
    if(ev)net.acknowledge(net.nodes[ev.index],ev.tag)
    queue=queue.filter(k=>k.uid!==+a.slice(3));showToast();update();return
 }
 if(/^done\d+$/.test(a)){taskList.splice(+a.slice(4),1);pref('jobs',JSON.stringify(taskList));tasksHTML();return}
 switch(a){
  case 'storm':toggleStorm(n);break
  case 'night':pref('night',nightView()?'no':'yes');update();break
  case 'eta':ai('How long until overflow at '+n.id+'?');break
  case 'traffic':toggleTraffic();break
  case 'changeScene':scenePreferences.set(selected,!isStreet());draw();break
  case 'streetExample':scenePreferences.set(selected,true);navigate('Overview');break
  case 'resetList':areaQuery=assetFilter=zoneFilter='';draw();break
  case 'block':case 'clear':n.crewUntil=a==='clear'?net.t+12:0;net.setBlock(n,a==='block'?100:0);update();break
  case 'plus':case 'minus':zoom=clamp(zoom+(a==='plus'?.5:-.5),1,2.5);redrawMap();break
  case 'dismiss':queue.shift();showToast();break
  case 'settings':settings();break
  case 'about':about();break
  case 'sensor':diagnostics();break
  case 'schedule':schedule();break
  case 'theme':setTheme(document.documentElement.dataset.theme==='light'?'dark':'light');break
  case 'ai':ai();break
  case 'totals':explainTotals();break
  case 'explain':ai('Explain '+n.id+' readings');break
  case 'scores':ai('Top model scores');break
  case 'priorities':ai('Which areas need attention?');break
  case 'resetChat':conversation=[];focusSite=selected;ai();break
  case 'home':zoom=1;redrawMap();break
  case 'prompt':$('#chat input').value=b.textContent;$('#chat').requestSubmit();break
  case 'levels':levels();break
  case 'leveltest':if(n.cases.level){mobilePopup('Already at the limit',chooseLabel(n)+' · Clear debris first and wait for the depth to fall to '+(net.limit-3)+' cm.');break}n.link=true;n.echo=true;net.setBlock(n,100);n.rain=95;choose(selected);break
  case 'logCSV':logCSV();break
  case 'inbox':modal('Notifications','<div class="prompts">'+button('levels','Mobile alerts','mobile','clear')+button('Alerts','Alert centre','inbox')+'</div><div id="inbox"></div>');update();break
  case 'close':closePanel();break
  case 'expandStreet':case 'expand':
   modal(chooseLabel(n),'<div id="expanded">'+stage(a==='expandStreet'||isStreet()).replace('id="flow"','id="largeFlow"')+'<div class="materialReadout"><strong>'+waterModes[n.water]+' · '+materials[n.material].label+'</strong><span id="materialPercent"></span></div>'+(a==='expandStreet'||isStreet()?'<div class="overlayTools">'+streetSwitch()+'</div>':'')+'</div>')
   activeOverlay=animateSection($('#largeFlow'),current);syncExpanded();break
  case 'report':modal('Live simulation report','<p>'+chooseLabel(n)+' · up to five minutes of timestamped synthetic observations. PDF includes hydraulic trends, incidents and the most recent 30 records.</p><div class="prompts">'+button('pdf','Download PDF','report','clear')+button('csv','Download CSV','report')+button('networkCSV','Network events','report')+'</div>');break
  case 'pdf':case 'csv':case 'networkCSV':downloadSimulation(net,n,a);break
 }
})
function tick(){
 const now=Math.floor(Date.now()/1000)
 if(now===net.t)return
 if(now-net.t>300||now<net.t){
    net.t=now-net.t>300?now-300:now-1
    for(const n of net.nodes){n.rows=[];n.seen=net.t}
    net.record(current(),'Session resumed','Clock change or long suspension. Resuming from the last state with up to five minutes of simulated catch-up.')
 }
 while(net.t<now)net.step()
 update();showToast()
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()})
window.addEventListener('resize',()=>{if($('#plot'))chart(current())})
window.addEventListener('hashchange',()=>{if(!openAlertHash())navigate(pageRoute())})
const initialAlertHash=location.hash
draw()
setInterval(tick,200)

initArchive();initMobile(initialAlertHash)
