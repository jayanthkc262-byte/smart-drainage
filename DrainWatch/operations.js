'use strict'
paths.Alerts=paths.inbox
paths.Forecast='M3 20V4M3 20h18M6 15l5-6 4 3 6-9M16 3h5v5'
const nightView=()=>pref('night')==='yes'
function estimate(n,limit){
 const r=n.last
 const rows=n.rows.slice(-11)
 const valid=n.link&&n.echo&&r.depth!=null&&r.flow!=null
 const complete=valid&&rows.length===11&&rows.every((v,i)=>v.depth!=null&&v.flow!=null&&v.t===r.t+i-10)
 const invalid={slope:null,limit:null,full:null,source:valid?'Collecting 11 readings':'Sensor data missing',quality:'Insufficient data',score:null}
 if(!valid)return invalid
 if(!complete)return {...invalid,limit:r.depth>=limit?0:null,full:r.depth>=50?0:null}
 // Least-squares depth change and stability of the last ten seconds.
 const slope=rows.reduce((sum,v,i)=>sum+(i-5)*v.depth,0)/110
 const centre=rows.reduce((a,b)=>a+b.depth,0)/11
 const error=Math.sqrt(rows.reduce((s,v,i)=>s+(v.depth-centre-slope*(i-5))**2,0)/11)
 const rise=slope>=.06&&r.depth>rows[5].depth&&r.inflow>r.flow
 const eta=height=>r.depth>=height?0:rise&&error<1.2&&(height-r.depth)/slope<=60?Math.ceil((height-r.depth)/slope):null
 return {slope,limit:eta(limit),full:eta(50),source:rise?(error<1.2?'Rising':'Variable trend'):slope<-.06?'Falling':'No sustained rise',quality:error<.25?'Steady trend':error<1.2?'Variable trend':'Unstable trend',score:insight(n).score}
}
const etaText=v=>v==null?'No estimate':v===0?'Reached':'~'+v+' s'
function riskClass(n,p){
 if(n.last.depth==null||!n.link||!n.echo||n.last.flow==null)return 'dim'
 if(n.last.depth>=net.limit||n.cases.spill||n.cases.level)return 'bad'
 if(n.cases.block||p.limit!=null||n.last.depth>=.75*net.limit)return 'warn'
 return 'ok'
}
const trendText=v=>v==null?'—':(v>0?'+':'')+v.toFixed(2)+' cm/s'
function projectionText(n){
 const p=estimate(n,net.limit)
 return chooseLabel(n)+' · '+p.source+'. Depth '+fmt(n.last.depth)+' cm. Rate '+trendText(p.slope)+'. Limit ('+net.limit+' cm) · '+etaText(p.limit)+'. Capacity (50 cm) · '+etaText(p.full)+'. A linear estimate uses 11 consecutive samples and assumes the recent trend continues for up to 60 seconds. It is not a measured flood probability.'
}
function forecastPage(n){
 return '<div class="switchArea">'+selector(n)+button('Overview','Open station','pulse','clear')+'</div><section class="card forecastPanel">'+head('Water level outlook',button('eta','Ask AI','ai','link'))+'<div id="outlook"></div></section><section class="card forecastPanel">'+head('Network watch','<select aria-label="Forecast area" id="watchArea"><option value="all">All Karnataka</option><option value="area">Selected district</option></select>')+'<p>Ranked by current level and time to limit. Missing signals are listed separately.</p><div id="watchRanking"></div></section>'
}
function renderForecast(n){
 const p=estimate(n,net.limit)
 const r=n.last
 const status=riskClass(n,p)
 const samples=n.rows.slice(-31)
 const x=row=>190-(r.t-row.t)*6,y=d=>126-2.14*d
 const actual=graphPath(samples,'depth',x,y)
 const offset=p.slope>0?Math.min(30,(50-r.depth)/p.slope):p.slope<0?Math.min(30,r.depth/-p.slope):30
 const extend=p.slope!=null&&p.quality!=='Unstable trend'
 const projection=extend?'<path d="M190 '+y(r.depth)+' L'+(190+6*offset)+' '+y(r.depth+p.slope*offset)+'" stroke="var(--amber)" stroke-width="2.5" stroke-dasharray="5 4"/>':''
 const plot='<svg viewBox="0 0 386 155" role="img" aria-label="Past thirty seconds of depth with a dotted linear projection"><rect x="190" y="10" width="180" height="116" fill="var(--small)"/>'+[0,10,20,30,40,50].map(k=>'<path stroke="var(--line)" d="M10 '+y(k)+'h360"/>').join('')+'<path d="M10 '+y(net.limit)+'h360" stroke="var(--bad)" stroke-dasharray="3 3"/><path d="'+actual+'" stroke="var(--teal)" stroke-width="2.6" fill="none"/>'+projection+'<path stroke="var(--muted)" opacity=".55" d="M190 10V126"/><g font-size="12" fill="var(--muted)"><text x="10" y="145">−30 s</text><text x="190" y="145" text-anchor="middle">Now</text><text x="370" y="145" text-anchor="end">+30 s</text></g></svg>'
 $('#outlook').innerHTML='<div class="fGrid"><div><div class="outcome '+status+'"><b>'+fmt(r.depth)+' cm</b> · '+p.source+'</div><div class="stats">'+[['Time to '+net.limit+' cm',etaText(p.limit)],['Time to 50 cm',etaText(p.full)],['Depth change',trendText(p.slope)],['Blockage score',p.score==null?'—':Math.round(p.score*100)+'/100']].map(([label,v])=>'<div>'+label+'<b>'+v+'</b></div>').join('')+'</div><p>'+p.quality+' · '+(p.slope==null?'Waiting for valid flow and depth.':fmt(r.inflow)+' L/min in and '+fmt(r.flow)+' L/min out.')+'</p></div><div>'+plot+'<div class="legend"><span class="cyan"><i></i>Depth</span><span class="amber"><i></i>Projection</span><span class="bad"><i></i>Limit</span></div></div></div><p class="fine">The projection extends a 10-second trend. Times are shown only for a sustained rise within 60 seconds or a level already reached. The experimental blockage score is trained on synthetic data. Neither estimate triggers alarms.</p>'
 const scope=$('#watchArea').value==='area'?inDistrict():net.nodes
 const ranked=scope.map(a=>({n:a,p:estimate(a,net.limit)}))
 const missing=ranked.filter(a=>riskClass(a.n,a.p)==='dim')
 const valid=ranked.filter(v=>!missing.includes(v)).sort((a,b)=>(a.p.limit??100)-(b.p.limit??100)||b.n.last.depth-a.n.last.depth)
 const row=({n:a,p:q})=>'<button class="watchRow" data-act="pick'+a.index+'"><i class="'+riskClass(a,q)+'"></i><span>'+chooseLabel(a)+'</span><b>'+fmt(a.last.depth)+' cm</b><span>'+etaText(q.limit)+'</span></button>'
 safeUpdate($('#watchRanking'),'<div class="watchRow watchKey"><span></span><span>Station</span><span>Depth</span><span>To limit</span></div>'+valid.slice(0,8).map(row).join('')+'<h3>Signal checks · '+missing.length+'</h3>'+(missing.map(row).join('')||'<p>All '+scope.length+' sites have valid depth and flow readings.</p>'))
}
function weatherTools(){
 return '<div class="weatherTools"><button class="flat" data-act="storm">'+ico('rain',16)+'Monsoon</button><button class="flat" data-act="night">'+ico('moon',16)+'Night</button></div>'
}
function toggleStorm(n){
 const group=net.lines[n.zoneIndex]
 const off=group.some(a=>a.baseRain!=null)
 for(const a of group){
   if(off){a.rain=a.baseRain??a.rain;delete a.baseRain}
   else {a.baseRain=a.rain;a.rain=95}
 }
 net.record(n,off?'Rain restored':'Monsoon scenario',off?'Previous rainfall restored along this route.':'95 mm/h at all five connected sites.')
 update()
}
function updateOperations(n){
 if($('#outlook'))renderForecast(n)
 if($('#stationState')){
  at('storm').setAttribute('aria-pressed',String(n.baseRain!=null))
  at('night').setAttribute('aria-pressed',String(nightView()))
 }
 if($('#etaNote')){
  const p=estimate(n,net.limit)
  $('#etaNote').textContent='To limit · '+etaText(p.limit)
 }
}
// A visible surface pool for the illustrative overflow. This visual state never alters sensor data.
function surfaceEffects(g,w,h,n,t,road){
 const dark=nightView(),crest=n.pond||0
 if(dark){
  g.fillStyle='rgba(13,29,58,.54)';g.fillRect(0,0,w,h)
  for(const u of [.08,.31,.58,.83]){
   const lamp=g.createRadialGradient(w*u,h*.69,0,w*u,h*.69,w*.095)
   lamp.addColorStop(0,'#ffdf8b53');lamp.addColorStop(1,'#ffcb6d00')
   g.fillStyle=lamp;g.fillRect(0,0,w,h)
  }
 }
 if(crest>.002){
  g.save();g.beginPath()
  const x=w*(road?.59:.5),y=h*(road?.83:.88),rx=w*.60*Math.sqrt(crest),ry=h*crest*(road?.13:.1)
  for(let i=0;i<=100;i++){
   const a=i/100*Math.PI*2,scale=1+.05*Math.sin(7*a+t*2)+.035*Math.sin(13*a-t)
   const xx=x+Math.cos(a)*rx*scale,yy=y+Math.sin(a)*ry*scale
   if(i)g.lineTo(xx,yy);else g.moveTo(xx,yy)
  }
  g.closePath();const water=g.createLinearGradient(0,y-ry,0,y+ry)
  water.addColorStop(0,dark?'#304054bb':'#907c5db8');water.addColorStop(.66,dark?'#495968cc':'#705639bf');water.addColorStop(1,dark?'#2c3242df':'#ad956dcf')
  g.fillStyle=water;g.strokeStyle='#f1dba58c';g.lineWidth=1.5;g.fill();g.stroke();g.clip()
  for(let i=0;i<72;i++){
   const u=((.123*i+t*.045)%1)*2-1,v=(i*.513%1)*2-1
   g.fillStyle=i%3?'#eee1ba79':'#543e286b'
   g.fillRect(x+rx*u,y+ry*v+Math.sin(t*2+i),rx*(.02+.03*Math.cos(i)),1.5)
  }
  g.restore()
 }
 if(road&&n.crewUntil>net.t){
  g.save();g.translate(w*.65,h*.746);g.scale(w/1000,w/1000)
  const line=(color,size,x,y,xx,yy)=>{g.strokeStyle=color;g.lineWidth=size;g.beginPath();g.moveTo(x,y);g.lineTo(xx,yy);g.stroke()}
  for(const x of [-35,40]){
   line('#343a37',4,x-6,1,x+6,1);line('#ef631a',6,x,-1,x,-10);line('#fff',1.8,x-3,-6,x+3,-6)
  }
  for(const x of [-13,16]){
   g.save();g.translate(x,0);if(x>0)g.scale(-1,1)
   line('#233044',4,-3,-13,-6,0);line('#233044',4,2,-13,5,0)
   g.fillStyle='#e96d24';g.fillRect(-5,-28,10,16);g.fillStyle='#fff7b4';g.fillRect(-5,-19,10,2)
   line('#512d1f',7,0,-30,0,-34);line('#ffb124',7,0,-35,0,-37);line('#ffb124',2,-4,-34,6,-34)
   line('#f88a2b',3,0,-25,8,-15+Math.sin(t*3)*3)
   line('#53514c',2,4,-25,13+Math.sin(t*3)*2,0);g.restore()
  }
  g.restore()
 }
}
