'use strict'
// Functional descriptions follow hardware/DrainNode/Config.h in the downloadable project.
const partList=[
 ['esp','ESP32 development board','Controller','Collects sensor samples, updates the display and sends a JSON record over USB about every five seconds.','USB serial · 115200 baud','The supplied sketch targets a classic ESP32 Dev Module. The optional HTTPS sender needs separate configuration.'],
 ['echo','Ultrasonic sensor','Water depth','Times a returning sound pulse to measure the air gap above the water. Depth equals mounting height minus this gap.','Trigger 5 · Echo 18','The reader needs a verified echo and measured mounting height before it can report water depth.'],
 ['flow','Pulse flow sensor','Outlet flow','Counts pulses from water moving through the sensor. A calibrated pulses-per-litre value converts the count to L/min.','Pulse input · GPIO 36','A zero count alone cannot distinguish stopped flow from missing pulses. The hydraulic simulation knows the computed flow directly.'],
 ['mq','MQ-series sensor','Gas signal','Records a raw analogue value. An unusual signal can trigger a separate warning.','ADC input · GPIO 39','The module model and calibration are unconfirmed. Raw counts cannot identify a gas or establish its concentration.'],
 ['dht','DHT11','Temperature and humidity','Reports air temperature in degrees Celsius and relative humidity as a percentage for context.','Data · GPIO 19','These two channels provide environmental context. They do not determine whether a drain is blocked.'],
 ['lcd','16 × 2 LCD','Local display','Shows measurements and local status on two lines at the device, even when a dashboard is unavailable.','RS 13 · EN 12 · D4–D7 14, 27, 26, 25','The local maximum depth is configured in the sketch. Changing a browser alert does not update the board.']
]
function partArt(k){
 const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
 const box=(x,y,w,h,c,r=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" rx="'+r+'"/>'
 const disc=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
 const solder=(x,y)=>disc(x,y,3.2,'#c99442')+disc(x,y,1.7,'#1d2730')
 const steel='url(#metal-'+k+')',dark='url(#chip-'+k+')'
 const board=(x,y,w,h,col)=>box(x,y+3,w,h,'#102f2c',5)+box(x,y,w,h,col,5)+[x+6,x+w-6].map(X=>[y+6,y+h-6].map(Y=>solder(X,Y)).join('')).join('')
 const pins=(x,y,n)=>repeat(n,i=>box(x+i*10,y,3.3,14,steel)+box(x-1+i*10,y,5.3,6,'#2c3334'))
 let a=''
 if(k==='esp'){
   a=board(23,15,136,71,'#21383a')
   a+=repeat(15,i=>solder(32+i*8.4,22)+solder(32+i*8.4,79))
   a+=box(32,29,69,43,'#1a2021')+box(43,29,55,43,steel,2)+box(42,30,2,40,'#a2a9ab')
   a+='<path d="M40 32h-7v5h6v5h-6v5h6v5h-6v5h6v5h-6v6" stroke="#caa46e" stroke-width="1.7" fill="none"/>'
   a+='<text x="70" y="53" fill="#495557" font-size="9" font-weight="bold" text-anchor="middle">ESP32</text>'
   a+=box(109,42,15,16,dark)+repeat(6,i=>box(108+i*3,39,1.6,3,steel)+box(108+i*3,58,1.6,3,steel))
   a+=box(142,42,21,17,steel,2)+box(158,44,6,13,'#596269')
   for(const y of [28,64])a+=box(134,y,12,10,steel)+disc(140,y+5,3.4,'#242629')
   a+=box(113,31,4,3,'#ff7049')
 }else if(k==='echo'){
   a=board(20,20,140,60,'#185f95')+pins(74,79,4)
   for(const x of [53,127]){
     a+=disc(x,51,25,'#183549')+disc(x,48,24,steel)+disc(x,48,20,'#435365')+disc(x,48,18,'#1f2d37')
     a+=repeat(9,i=>{const d=i*3.6-14.4,R=Math.sqrt(275-d*d);return box(x-R,48+d,2*R,.8,'#88979a')+box(x+d,48-R,.8,2*R,'#748486')})
   }
   a+=box(83,39,14,20,'#163648')+box(84,40,12,17,steel,5)
 }else if(k==='flow'){
   a=box(16,40,148,29,dark)+box(45,35,90,39,dark)
   a+=repeat(7,i=>box(17+i*3.4,40,1.5,29,'#4b565d')+box(141+i*3.4,40,1.5,29,'#4b565d'))
   a+=disc(90,55,38,'#172126')+disc(90,52,35,dark)+disc(90,52,26,'#9f2d22')+disc(90,50,23,'#d74834')
   for(const p of [[90,23],[65,65],[115,65]])a+=disc(p[0],p[1],3,steel)
   a+='<path d="M77 50h25m-8 -7 8 7 -8 7" fill="none" stroke="white" stroke-width="3"/>'
   a+=['#d53f29','#e9ad3d','#223139'].map((c,i)=>'<path d="M108 '+(25+i*3)+' Q118 '+(3+i*3)+' 144 '+(9+i*3)+'" fill="none" stroke="'+c+'" stroke-width="2.6"/>').join('')
 }else if(k==='mq'){
   a=board(28,21,117,60,'#23578a')+disc(65,54,28,'#103254')+disc(65,46,27,steel)+disc(65,46,22,'#4e4a43')
   a+=repeat(13,i=>{const d=i*3-18,R=Math.sqrt(405-d*d);return box(65-R,46+d,2*R,1.1,'#a5a8a2')+box(65+d,46-R,1.1,2*R,'#bfc6c3')})
   a+=box(104,34,21,18,'#2798ce')+disc(114,43,6,steel)+box(109,42,10,2,'#364657')+box(105,58,16,9,dark)
   a+=repeat(4,i=>box(140,34+i*10,18,3.5,steel)+box(138,32+i*10,8,7,dark))
 }else if(k==='dht'){
   a=pins(73,75,4)+box(62,13,57,66,'#136293',4)+box(61,10,56,65,'#35aad5',4)
   a+=repeat(5,i=>repeat(6,j=>box(66+9.6*i,15+j*8.1,6.8,5.1,'#14597c')))
   a+=box(65,65,48,3,'#2392b9')
 }else{
   a=board(12,16,156,70,'#126553')+box(24,25,132,53,dark,3)+box(32,31,116,40,'#718d3e')+box(33,32,114,37,'#b7d56f')
   a+=repeat(16,i=>disc(37+i*6.9,21,1.9,'#d8b65f'))
   a+='<g font-family="Mono,monospace" font-size="10" fill="#324823"><text x="41" y="48">DRAIN MONITOR</text><text x="41" y="62">WAITING FOR USB</text></g>'
 }
 return '<svg viewBox="0 0 180 100" aria-hidden="true" class="partArt"><defs><linearGradient id="metal-'+k+'" x2=".65" y2="1"><stop stop-color="#9ba7ac"/><stop offset=".44" stop-color="#edf3f3"/><stop offset=".7" stop-color="#b7c2c7"/><stop offset="1" stop-color="#808f99"/></linearGradient><linearGradient id="chip-'+k+'" x2="0" y2="1"><stop stop-color="#4b535b"/><stop offset=".5" stop-color="#202932"/><stop offset="1" stop-color="#11161c"/></linearGradient></defs><ellipse cx="90" cy="85" rx="65" ry="5" fill="#103d3511"/><g transform="rotate(-5 90 50)">'+a+'</g></svg>'
}
function projectPage(){
 const cards=partList.map(([key,name,role,description,port,note])=>`
   <article class="partCard">
     <div class="componentImg">${partArt(key)}</div>
     <div class="componentText"><span>${role}</span><h3>${name}</h3><p>${description}</p>
       <details><summary>Firmware details</summary><strong>${port}</strong><p>${note}</p></details>
     </div>
   </article>`).join('')
 return `<section class="projectIntro">
   <div class="introText"><span class="projectLabel">Project description</span>
   <h2>Detecting blockages beneath city streets</h2>
   <p>DrainWatch compares the water level before a drain screen with the flow through it. If the level rises while very little water passes through, the system flags a possible blockage. A separate high-water alarm can trigger even if flow data is missing.</p>
   <p>The dashboard simulates 180 sites across 31 Karnataka district scenarios. The ESP32 reader is separate and waits for a connected device.</p>
   <div><button class="clear" data-act="streetExample">${ico('pulse')}Run simulation</button>${button('Map','View map','Map')}</div></div>
   <figure id="projectScene"><figcaption><strong>Street simulation</strong>${streetSwitch()}</figcaption>
   ${stage(true).replace('id="flow"','id="projectFlow"')}
   <figcaption><span id="projectReading"></span>${button('expandStreet','Enlarge','expand','link')}</figcaption></figure>
   </section>
   <section class="parts"><div class="partsIntro"><h2>Components used</h2><p>Six parts supported by the prototype firmware. The diagrams show representative modules. Physical hardware has not been verified.</p></div>
     <div class="componentGrid">${cards}</div>
   </section>
   <section class="projectMethod card"><h2>How the simulation detects a blockage</h2>
   <div>
   <section><h3>Combine sensor readings</h3><p>In the 50 cm model, depth equals the channel height minus the air gap. A rise of at least 5 cm with outlet flow at or below 1 L/min for 10 seconds triggers a possible blockage.</p></section>
   <section><h3>Check the alert threshold</h3><p>The default maximum is 45 cm. The alarm opens on the first reading at or above the limit. A valid reading at least 3 cm below that limit resets it.</p></section>
   <section><h3>Review AI evidence</h3><p>A random forest trained on synthetic examples scores recent patterns. The assistant explains trends, compares sites and ranks results. The alarm rules work independently of that score.</p></section>
   </div>
   <p>Each site has a simulated blockage material. Debris type changes the rate of buildup, the resistance to flow and the time needed to clear the screen. Water appearance, rainfall, street activity and site positions are simulated. The sensors do not measure turbidity or identify debris. The current sketch has no active rain sensor, GPS or GSM module. The street animation is independent of sensor readings.</p>
   </section>`
}
