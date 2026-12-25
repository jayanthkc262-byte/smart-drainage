'use strict'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const paths={
 Overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 Network:'M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3v15m6-12v15',
 Incidents:'M10 4Q12 1 14 4L22 19Q23 21 20 21H4Q1 21 2 19ZM12 9v4m0 4v.2',
 Analytics:'M3 3v18h18M7 17v-4m5 4V8m5 9V4',
 ai:'M10 5Q10 13 2 14q8 0 8 8 0-8 8-8-8-1-8-9ZM18 2v7m-3.5-3.5h7',
 settings:'M10 2h4l.8 2.8 2 .8 2.5-1.1 2 3.5-2 2v4l2 2-2 3.5-2.5-1.1-2 .8L14 22h-4l-.8-2.8-2-.8-2.5 1.1-2-3.5 2-2v-4l-2-2 2-3.5 2.5 1.1 2-.8ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 inbox:'M5 10a7 7 0 0 1 14 0v5l2 3H3l2-3ZM10 21q2 2 4 0',
 theme:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',
 pin:'M19 10q0 5-7 12-7-7-7-12a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 replay:'M6 4v16l14-8z',pause:'M6 5h4v14H6zM14 5h4v14h-4z', report:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 restart:'M3 4v6h6M3 10a9 9 0 1 1 1 7',step:'M5 5v14l10-7ZM19 5v14',close:'M5 5l14 14M5 19 19 5',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
 depth:'M2 7q2 2 5 0t5 0 5 0 5 0M2 12q2 2 5 0t5 0 5 0 5 0M2 17q2 2 5 0t5 0 5 0 5 0',
 flow:'M2 8h11a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M2 16h10a3 3 0 1 1-3 3',
 gas:'M8 18a5 5 0 0 1-1-10 6 6 0 0 1 11 2 4 4 0 0 1 0 8z',temp:'M9 14V5a3 3 0 1 1 6 0v9a5 5 0 1 1-6 0ZM12 10v7',
 rh:'M12 2Q4 11 4 15a8 8 0 0 0 16 0Q20 11 12 2ZM9 18l6-6M9 12v.1m6 6v.1',
 pulse:'M2 12h5l3-9 4 18 3-9h5',check:'M4 12l5 5L20 6',plus:'M4 12h16M12 4v16',minus:'M4 12h16'
}
function ico(k,size=18){return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="'+(['replay','pause'].includes(k)?'currentColor':'none')+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'}
const button=(a,label,icon='',cl='')=>'<button class="'+cl+'" data-act="'+a+'">'+(icon?ico(icon):'')+label+'</button>'
const iconBtn=(a,title,k=a)=>'<button aria-label="'+title+'" title="'+title+'" class="flat icon" data-act="'+a+'">'+ico(k)+'</button>'
function pref(k,v){try{if(v===undefined)return localStorage.getItem('dw2-'+k);localStorage.setItem('dw2-'+k,v)}catch{}}
let selected=3,now=10,playing=false,speed=4,page='Overview',ack=null,metric='depth',zoom=1,focusMap=false
let all,state,clock,baseTime,baseSecond,auto=pref('pause')!=='no',pausedOnce=false
const channels={depth:['Water depth','cm','blue'],flow:['Flow rate','L/min','teal'],gas:['Gas sensor','ADC','violet'],temp:['Temperature','°C','orange'],rh:['Humidity','%','sky']}
const titles={Overview:'Network overview',Network:'Drainage network',Incidents:'Incident history',Analytics:'Sensor analytics'}
const pin=[[41,17],[16,34],[62,33],[46,55],[22,73],[74,65],[53,83],[85,23]]
const at=a=>$('[data-act="'+a+'"]')
$('nav').innerHTML=Object.keys(titles).map(t=>button(t,t,t,'flat')).join('')
for(const k of ['settings','inbox','close'])at(k).innerHTML=ico(k,20)
at('ai').innerHTML=ico('ai')+'<span>Ask AI</span>'
at('report').innerHTML=ico('report')+'Report'
at('replay').innerHTML=ico('replay',15)+'Replay obstruction'
$('#node').innerHTML=nodes.map(n=>'<option value="'+n.i+'">'+n.id+' · '+n.name+'</option>').join('')
function theme(mode){document.documentElement.dataset.theme=mode;pref('surface',mode);at('theme').innerHTML=ico(mode==='light'?'moon':'theme',20)}
theme(pref('surface')==='dark'?'dark':'light')
const badge=s=>'<span class="badge '+s.kind+'"><i></i>'+s.status+'</span>'
const card=(title,body,extra='',cl='')=>'<section class="card '+cl+'"><div class="cap"><h2>'+title+'</h2>'+extra+'</div>'+body+'</section>'
const section=()=>'<div class="scene"><img alt="Illustrative cutaway of a road above a concrete storm drain" src="../culvert.png"><div class="channel"><div class="water"><div class="wave"></div></div><div class="threshold"></div><div class="beam"></div><span class="measure"></span><span class="rate"></span></div></div>'
function hero(){
 return card('<span id="nodeName"></span><span id="status"></span>',section()+
 '<div class="controls">'+iconBtn('play','Play replay','replay')+iconBtn('restart','Restart')+iconBtn('step','Step to next reading')+'<time></time><input type="range" aria-label="Seek replay" min="0" max="115" value="'+now+'"><select id="speed" aria-label="Playback speed">'+[1,2,4,8].map(v=>'<option '+(v===speed?'selected':'')+' value="'+v+'">'+v+'×</option>').join('')+'</select></div>',
 '<span class="muted">Longitudinal section</span>'+iconBtn('expand','Expand cross-section'),'hero')
}
function map(){
 return card('Network map','<div class="map"><div class="plane"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M16 34L41 17 62 33 85 23 74 65 53 83 22 73 16 34 46 55 62 33M22 73L46 55 74 65M46 55L53 83M41 17L46 55"/></svg>'+
 nodes.map((n,i)=>'<button class="dot" style="left:'+pin[i][0]+'%;top:'+pin[i][1]+'%" data-act="node'+i+'" title="'+n.id+' · '+n.name+'"><i></i><b>'+n.id+'</b></button>').join('')+
 '</div><div class="zoom">'+iconBtn('plus','Zoom in')+iconBtn('minus','Zoom out')+'</div></div><div class="legend"></div>',button('Network','View nodes','','flat link'),'geo')
}
function metrics(){
 return '<div class="metrics">'+Object.entries(channels).map(([k,[name,u,c]])=>'<button class="card metric '+c+'" data-act="metric'+k+'"><span>'+ico(k)+name+'</span><strong></strong><div class="spark"></div></button>').join('')+'</div>'
}
function line(points,key,w,h,min,max,start,end,fill=false){
 const x=r=>(r.t-start)*w/(end-start||1),y=r=>h-(r[key]-min)*h/(max-min||1)
 let chunks=[],chunk=[],last
 for(let r of points){
   if(r[key]==null||last&&r.t-last.t>10){if(chunk.length)chunks.push(chunk);chunk=[]}
   if(r[key]!=null)chunk.push(x(r)+','+y(r))
   last=r
 }
 if(chunk.length)chunks.push(chunk)
 return chunks.map(p=>(fill?'<polygon points="'+p[0].split(',')[0]+','+h+' '+p.join(' ')+' '+p.at(-1).split(',')[0]+','+h+'" fill="currentColor" opacity=".09"/>':'')+'<polyline fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2" vector-effect="non-scaling-stroke" points="'+p.join(' ')+'"/><circle fill="currentColor" cx="'+p.at(-1).split(',')[0]+'" cy="'+p.at(-1).split(',')[1]+'" r="2.6"/>').join('')
}
function trend(){
 return card('Sensor timeline','<div class="series"></div><div class="plot"></div><div class="caption muted">Elapsed time · negative times show the simulated baseline</div>',
 '<select id="metric" aria-label="Timeline channel">'+Object.entries(channels).map(([k,[n]])=>'<option '+(metric===k?'selected':'')+' value="'+k+'">'+n+'</option>').join('')+'</select>','trend')
}
function chart(){
 const [label,unit,color]=channels[metric],rows=state.rows, vals=rows.map(r=>r[metric]).filter(x=>x!=null)
 const mn=Math.max(0,Math.floor(Math.min(...vals)-1)),mx=Math.ceil(Math.max(...vals)+1)
 const start=rows[0].t, end=Math.max(now,0)
 $('.series').innerHTML='<span class="'+color+'"><i></i>'+label+' ('+unit+')</span><span class="muted">'+rows.length+' readings</span>'
 $('.plot').innerHTML=Array.from({length:5},(_,i)=>'<div class="gridline" style="top:'+i*25+'%"><small>'+num(mx-(mx-mn)*i/4)+'</small></div><small style="left:'+i*25+'%">'+formatTime(Math.round(start+(end-start)*i/4))+'</small>').join('')+
 '<svg class="'+color+'" viewBox="0 0 640 150" preserveAspectRatio="none">'+line(rows,metric,640,150,mn,mx,start,end,true)+'</svg><output hidden></output>'
 $('.plot').onpointermove=e=>{
    const f=(e.clientX-e.currentTarget.getBoundingClientRect().left)/e.currentTarget.clientWidth
    const t=Math.round(start+(end-start)*f),r=rows.reduce((a,b)=>Math.abs(a.t-t)<Math.abs(b.t-t)?a:b)
    const o=$('output');o.hidden=false;o.style.left=Math.min(65,Math.max(0,100*f))+'%'
    o.textContent=Math.abs(r.t-t)>5?formatTime(t)+' · no sample':formatTime(r.t)+' · '+num(r[metric])+' '+unit
 }
 $('.plot').onpointerleave=()=>$('output').hidden=true
}
function eventList(s,limit=80){
 return s.events.slice(0,limit).map(e=>'<div class="entry '+e.kind+'">'+ico(e.kind==='bad'?'Incidents':e.kind==='ok'?'check':'pulse')+'<div><b>'+e.name+'</b><p>'+e.body+'</p></div><time>'+formatTime(e.t)+'</time></div>').join('')
}
function draw(){
 $('#node').value=selected;$('h1').textContent=titles[page];document.title=projectName
 for(const b of $$('nav button'))b.classList.toggle('selected',b.dataset.act===page)
 $('#subtitle').innerHTML=ico('pin',16)+'Bengaluru &nbsp; · &nbsp; 8 fictional nodes'
 let wide='<div class="wide">',end='</div>'
 const feed=card('Recent events','<div class="events"></div>',button('Incidents','View all','','flat link'))
 const insight=card(ico('ai',21)+'DrainWatch AI','<div id="insight"></div>',button('ai','Ask AI','','flat link'))
 $('#content').innerHTML={
 Overview:wide+hero()+meter()+end+metrics()+wide+trend()+map()+end+wide+feed+insight+end,
 Network:wide+card('Nodes','<div id="list"></div>','<input id="search" type="search" aria-label="Search nodes" placeholder="Search nodes">')+map()+end+card('Maintenance schedule','<div id="tasks"></div>',button('schedule','Schedule check','plus')),
 Incidents:wide+card('Event log','<div class="events"></div>',button('evidence','Inspect evidence'))+insight+end,
 Analytics:metrics()+wide+trend()+insight+end+card('Observation history','<div id="history"></div>',button('csv','CSV','report'))
 }[page]
 if($('#search'))$('#search').oninput=nodeList
 if($('#metric'))$('#metric').onchange=e=>{metric=e.target.value;chart()}
 if($('#speed'))$('#speed').onchange=e=>{speed=+e.target.value;rebase()}
 if($('[type=range]'))$('[type=range]').oninput=e=>{pause();now=+e.target.value;update()}
 update()
}
function update(){
 all=nodes.map(n=>analyze(n,now,n.i===3?ack:null));state=all[selected]
 const s=state,r=s.last,d=all[3]
 at('inbox').classList.toggle('notify',d.kind!=='ok')
 const alert=$('#alert')
 alert.innerHTML=d.kind!=='ok'||d.recovered?'<div class="banner '+d.kind+'">'+ico(d.kind==='ok'?'check':'pulse')+'<b>DN-04 · '+(d.kind==='ok'?'Recovered':d.status)+'</b><span>'+(d.off?'Last packet at 01:05':d.active?(d.acknowledged?'Acknowledged':'Review sustained low flow and rising water'):d.recovered?'Blockage warning cleared at 00:55':'Watching for a sustained change')+'</span>'+button('evidence','Inspect evidence','','flat link')+'</div>':''
 updateAlarm();if($('.hero')){gauge(s);
   $('#nodeName').textContent=s.node.id;$('#status').innerHTML=badge(s)
   $('.water').style.height=(s.off||r.depth==null?0:r.depth*2)+'%'
   $('.water').style.setProperty('--speed',Math.min(20,25/r.flow)+'s')
   $('.channel').classList.toggle('lost',s.off||r.depth==null)
   $('.measure').textContent=s.off?'Offline':r.depth==null?'No echo':r.depth+' cm'
   $('.rate').innerHTML=ico('flow',16)+(s.off?'—':num(r.flow))+' L/min'
   const range=$('[type=range]');range.value=now;range.style.setProperty('--progress',now/115*100+'%')
   $('.controls time').innerHTML=formatTime(now)+'<span> / 01:55</span>'
   at('play').innerHTML=ico(playing?'pause':'replay',17);at('play').setAttribute('aria-label',playing?'Pause replay':'Play replay')
   at('play').title=playing?'Pause':'Play';at('step').disabled=now===115
 }
 if($('.plane')){
  $('.plane').style.transformOrigin=pin[selected].join('% ')+'%'
  $('.plane').style.transform='scale('+zoom+')'
  $$('.dot').forEach((b,i)=>{b.className='dot '+all[i].kind+(i===selected?' current':'');b.setAttribute('aria-label',nodes[i].id+' '+nodes[i].name+' '+all[i].status)})
  at('plus').disabled=zoom>=2;at('minus').disabled=zoom<=1
  $('.legend').innerHTML='<span class="ok"><i></i>'+all.filter(a=>a.kind==='ok').length+' normal</span><span class="warn"><i></i>'+all.filter(a=>['warn','bad'].includes(a.kind)).length+' attention</span><span class="muted">Schematic</span>'
 }
 $$('.metric').forEach((b,i)=>{
   const k=Object.keys(channels)[i],v=s.rows.map(x=>x[k]).filter(x=>x!=null)
   b.querySelector('strong').innerHTML=(s.off?'—':num(r[k]))+' <small>'+channels[k][1]+'</small>'
   b.querySelector('.spark').innerHTML='<svg viewBox="0 0 100 38" preserveAspectRatio="none">'+line(s.rows,k,100,36,Math.min(...v)-.3,Math.max(...v)+.3,-60,now)+'</svg>'
 })
 if($('.plot'))chart()
 if($('.events'))$('.events').innerHTML=eventList(s,page==='Overview'?3:80)
 if($('#list')){nodeList();taskList()}
 if($('#insight'))$('#insight').innerHTML='<h3>'+s.node.id+' · '+s.status+'</h3><p>'+answer('why blockage',all,s)+'</p><hr><h3>10-second depth projection</h3><p>'+(s.forecast==null?'Insufficient recent readings':s.forecast+' cm · linear extrapolation, capped at 50 cm.')+'</p><h3>Experimental model</h3><p>'+(s.score==null?'Insufficient data or model unavailable.':Math.round(100*s.score)+' / 100 obstruction score. Synthetic training only.')+' Rules govern warnings.</p>'+button('about','View methodology','','flat link')
 if($('#history'))$('#history').innerHTML='<div class="scroll"><table><thead><tr><th>Time</th><th>Gap cm</th><th>Depth cm</th><th>Flow L/min</th><th>Raw ADC</th><th>°C</th><th>RH %</th></tr></thead><tbody>'+s.rows.slice().reverse().map(r=>'<tr><td>'+formatTime(r.t)+'</td>'+[r.gap,r.depth,r.flow,r.gas,r.temp,r.rh].map(x=>'<td>'+num(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function nodeList(){
 const q=$('#search').value.trim().toLowerCase()
 $('#list').innerHTML=all.filter(s=>(s.node.id+' '+s.node.name).toLowerCase().includes(q)).map(s=>'<button class="row flat" data-act="choose'+s.node.i+'"><b>'+s.node.id+'</b><span>'+s.node.name+'</span><span class="reading">'+(s.off?'—':num(s.last.flow))+' L/min</span>'+badge(s)+'</button>').join('')||'<p>No matching nodes</p>'
}
let tasks=[]
try{tasks=JSON.parse(pref('tasks')||'[]').filter(t=>nodes[t.i]&&/^\d{4}-\d\d-\d\d$/.test(t.date))}catch{}
function taskList(){
 $('#tasks').innerHTML=tasks.map((t,i)=>'<div class="entry"><b>'+nodes[t.i].id+' · Sensor check</b><time>'+t.date+'</time>'+button('done'+i,'Complete','check')+'</div>').join('')||'<p>No checks scheduled on this browser.</p>'
}
function pause(){playing=false;clearInterval(clock);if($('.controls')){at('play').innerHTML=ico('replay');at('play').setAttribute('aria-label','Play replay')}}
function rebase(){baseTime=performance.now();baseSecond=now}
function play(){
 if(now>=115){now=0;ack=null;pausedOnce=false}
 pause();playing=true;rebase();update()
 clock=setInterval(()=>{
   const t=Math.min(115,baseSecond+Math.floor((performance.now()-baseTime)*speed/1000))
   if(t===now)return
   if(auto&&!pausedOnce&&now<35&&t>=35){now=35;pausedOnce=true;pause();choose(3);evidence();return}
   now=t;if(now===115)pause();update()
 },80)
}
function modal(title,contents){
 pause();$('dialog h2').textContent=title;$('#panel').innerHTML=contents
 if(!$('dialog').open)$('dialog').showModal()
 $('#panel').scrollTop=0
}
function closePanel(){$('dialog').close()}
function evidence(){
 const d=all[3]
 modal('DN-04 · Evidence','<div class="pair">'+badge(d)+'<b>'+formatTime(now)+'</b></div><p>Three valid samples spanning at least 10 s must show flow ≤ 1 L/min and a depth increase of at least 5 cm within 15 s. A missing echo suspends evaluation.</p><div class="evidence">'+d.rows.filter(r=>r.t>=0&&(r.t>=now-15||r.t>=25&&r.t<=35)).map(r=>'<div><time>'+formatTime(r.t)+'</time><b>'+num(r.flow)+' L/min</b><span>'+num(r.depth)+' cm depth</span></div>').join('')+'</div>'+
 (d.active&&!d.acknowledged?button('ack','Acknowledge','check','primary'):d.acknowledged?'<p class="ok">Acknowledged at '+formatTime(ack)+'</p>':'')+' '+(now<115?button('resume','Resume replay','replay'):'')+eventList(d,6))
}
function assistant(){
 modal('DrainWatch AI','<p>Ask about the replay through '+formatTime(now)+'. Answers use local readings and rules.</p><div class="chips">'+['Why did DN-04 alert?','Which nodes stopped reporting?','Show readings before recovery','Highest overflow risk?','Current flow?','Maintenance priorities?','Maximum level alerts?'].map(q=>button('prompt',q)).join('')+'</div><div id="response" role="status"></div><form id="chat"><input required maxlength="280" aria-label="Question" placeholder="Ask about your network…"><button class="primary">Ask</button></form>'+button('report','Generate monitoring report','report','flat link'))
 $('#chat').onsubmit=e=>{e.preventDefault();$('#response').textContent=answer($('#chat input').value,all,state)}
}
function settings(){
 modal('Replay settings',button('levels','Maximum-level notifications','inbox')+'<label><input type="checkbox" id="auto" '+(auto?'checked':'')+'> Pause at the first blockage warning</label><hr><h3>Scenario settings</h3><p>50 cm mounting height · 5 s samples · 30 s offline threshold. The scenario uses fixed thresholds for reproducibility.</p>'+button('theme','Toggle theme','theme')+' '+button('reset','Reset replay','restart')+'<p>Reset returns to DN-04 at 00:00 and clears the replay acknowledgement. Scheduled checks are kept.</p>')
 $('#auto').onchange=e=>{auto=e.target.checked;pref('pause',auto?'yes':'no')}
}
function navigate(name){closePanel();page=name;draw();window.scrollTo(0,0)}
function choose(i){selected=i;zoom=1;navigate('Overview')}
$('#node').onchange=e=>{selected=+e.target.value;zoom=1;draw()}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]');if(!b)return
 const a=b.dataset.act
 if(Object.hasOwn(titles,a)){navigate(a);return}
 if(a.startsWith('node')||a.startsWith('choose')){choose(+a.at(-1));return}
 if(a.startsWith('metric')){metric=a.slice(6);navigate('Analytics');return}
 if(/^done\d+$/.test(a)){tasks.splice(+a.slice(4),1);pref('tasks',JSON.stringify(tasks));taskList();return}
 switch(a){
 case 'theme':theme(document.documentElement.dataset.theme==='light'?'dark':'light');break
 case 'replay':now=0;ack=null;pausedOnce=false;choose(3);play();break
 case 'play':playing?(pause(),update()):play();break
 case 'resume':closePanel();choose(3);play();break
 case 'restart':case 'reset':pause();now=0;ack=null;pausedOnce=false;if(a==='reset'){speed=4;metric='depth';choose(3)}else update();break
 case 'step':pause();now=([...scenario.map(x=>x[0]),95].sort((a,b)=>a-b).find(t=>t>now)??115);update();break
 case 'plus':case 'minus':zoom=Math.min(2,Math.max(1,zoom+(a==='plus'?.5:-.5)));update();break
 case 'close':closePanel();break
 case 'expand':modal(state.node.name+' · '+formatTime(now),$('.scene').outerHTML+'<p>'+state.status+' · '+(state.off?'Last packet '+formatTime(state.last.t):'Air gap '+num(state.last.gap)+' cm · 50 cm assumed mounting height')+'</p>');break
 case 'evidence':evidence();break
 case 'ack':ack=now;update();evidence();break
 case 'ai':assistant();break
 case 'prompt':$('#chat input').value=b.textContent;$('#chat').requestSubmit();break
 case 'settings':settings();break
 case 'levels':levelSettings();break
 case 'enable':enableBrowser(b);break
 case 'test':{
    const ok=pref('desktop')==='yes'&&await notifyLevel('Test only. Browser alerts are working.',true)
    if($('#delivery'))$('#delivery').textContent=ok?'Test submitted to this browser.':'In-page test received. Enable browser notifications for a system alert.'
    break}
 case 'leveltest':levelSeen=null;now=35;speed=1;ack=null;pausedOnce=true;choose(3);play();break
 case 'silence':silenced=true;updateAlarm();break
 case 'inbox':modal('Notifications',button('levels','Maximum-level settings','inbox')+'<p>DN-04 · Synthetic replay log</p>'+button('evidence','Inspect evidence')+eventList(all[3]));break
 case 'report':modal('Monitoring report','<p>'+state.node.id+' · '+state.node.name+' through '+formatTime(now)+'<br>'+state.rows.length+' synthetic observations, including baseline. Export includes events and acknowledgements through the current replay time.</p>'+button('pdf','Download PDF','report','primary')+' '+button('csv','Download CSV','report'));break
 case 'pdf':case 'csv':downloadReport(state,a);break
 case 'about':modal('Data & methodology','<h3>Fictional Bengaluru network</h3><p>All locations, roads and links are schematic. The street cutaway is an AI-generated illustration. No municipal or physical measurements are shown.</p><h3>Replay</h3><p>DN-04 uses 15 synthetic observations over 115 seconds. Negative times are generated baseline samples. Seven other nodes are simulated. After 30 seconds of silence, current readings disappear. The final packet restores communication.</p><h3>Evidence and uncertainty</h3><p>Depth = 50 cm minus air gap. A gap below 5 cm suggests overflow risk. Raw gas ADC above 2500 signals an uncalibrated anomaly. No gas concentration or safety assessment is available.</p><p>Blockage requires ≥ 3 low-flow readings (≤ 1 L/min) spanning 10–15 s with ≥ 5 cm net rise. Recovery requires flow ≥ 4 L/min and gap ≥ 8 cm over two samples at least 5 s apart. Acknowledgement records review only.</p><h3>Analytics</h3><p>The experimental classifier uses three-sample features learned from synthetic scenarios. Scores are illustrative. The projection extends the last 10 s of change by another 10 s. Neither is validated for flood prediction.</p>');break
 case 'schedule':
 modal('Schedule a sensor check','<p>'+state.node.id+' · '+state.node.name+'<br>Saved in this browser only.</p><form id="schedule"><input aria-label="Check date" type="date" required><button class="primary">Schedule</button></form>')
 $('#schedule').onsubmit=e=>{e.preventDefault();tasks.push({i:selected,date:$('#schedule input').value});pref('tasks',JSON.stringify(tasks));closePanel();taskList()};break
 }
})
$('dialog').addEventListener('close',()=>{$('#panel').innerHTML=''})
if(+pref('limit')>=25&&+pref('limit')<=50)maxDepth=+pref('limit')
draw()
