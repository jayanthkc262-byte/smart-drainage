'use strict'
// Scene coordinates follow the 1860 by 846 illustration. Only the above-ground layer is decorative.
let streetPaused=pref('city-motion')==='off'||(!pref('city-motion')&&matchMedia('(prefers-reduced-motion: reduce)').matches)
let elapsedStreet=0,lastStreet=performance.now()
function streetTime(){
 const now=performance.now()
 if(!streetPaused&&!document.hidden)elapsedStreet+=Math.min(.2,(now-lastStreet)/1000)
 lastStreet=now
 return elapsedStreet
}
function streetSwitch(){
 return '<button class="streetToggle" data-act="traffic" aria-label="'+(streetPaused?'Play street':'Pause street')+'" title="Street animation only">'+ico(streetPaused?'replay':'pause',15)+(streetPaused?'Play street':'Pause street')+'</button>'
}
function toggleTraffic(){
 streetTime();streetPaused=!streetPaused;pref('city-motion',streetPaused?'off':'on')
 $$('.streetToggle').forEach(el=>{
   const text=streetPaused?'Play street':'Pause street'
   el.innerHTML=ico(streetPaused?'replay':'pause',15)+text
   el.setAttribute('aria-label',text)
 })
}
function cityTraffic(canvas){
 const c=canvas.getContext('2d'),pi=Math.PI,tau=2*pi
 let prev=-1
 const fill=(color,d)=>{c.fillStyle=color;c.fill(new Path2D(d))}
 const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
 const oval=(x,y,w,h,color)=>{
   c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill()
 }
 const stroke=(col,width,...p)=>{
   c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(p[0],p[1])
   for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
   c.stroke()
 }
 function paint(y,end,colors){
   const g=c.createLinearGradient(0,y,0,end)
   colors.forEach((a,i)=>g.addColorStop(i/(colors.length-1),a))
   return g
 }
 const shade=(x,y,w,h)=>{
   c.save();c.translate(x,y);c.scale(w,h)
   const shadow=c.createRadialGradient(0,0,0,0,0,1)
   shadow.addColorStop(0,'#0b1015c0');shadow.addColorStop(.77,'#0b101575');shadow.addColorStop(1,'#0b101500')
   oval(0,0,1,1,shadow);c.restore()
 }
 function wheel(x,r,travel){
   c.save();c.translate(x,-r)
   oval(0,0,r,r,'#101318');oval(0,0,r*.86,r*.86,'#1f242b')
   oval(0,0,r*.65,r*.65,'#a8b5c1');oval(0,0,r*.55,r*.55,'#323f46')
   c.rotate(travel/r)
   for(let i=0;i<6;i++){stroke('#d1d9d9',2.45,0,0,0,-r*.57);c.rotate(pi/3)}
   oval(0,0,3,3,'#798487');c.restore()
 }
 const coatings=[
 ['#eff9ff','#dce1e3','#ffffff','#8a9da8','#d1dadd','#5b6c76'],
 ['#47bfb3','#217b7c','#2b9795','#0b5156','#15706d','#092b2f'],
 ['#fc9171','#ca3829','#ee4d3c','#9d1c18','#cb3025','#600c0f'],
 ['#e1edff','#5c8dae','#729dbd','#295175','#426687','#203750']
 ]
 function car(col,d){
   const glass=paint(-78,-35,['#94b6bf','#476576','#16232f'])
   rect(-95,-22,191,11,'#191e24')
   fill(paint(-81,-7,coatings[col]),'M-101 -13 L-105 -22 -102 -39 -95 -45 -93 -65 -97 -69 Q-58 -79 2 -76 Q25 -76 62 -47 L93 -40 Q103 -36 105 -25 L104 -14 89 -11 C87 -45 44 -45 43 -11 L-41 -11 C-42 -45 -86 -46 -87 -11Z')
   fill('#17252f','M-88 -64 Q-47 -75 3 -72 Q23 -72 56 -46 L-84 -46 Z')
   fill(glass,'M-84 -62 L-65 -65 -63 -49 -80 -49Z M-59 -65 Q-31 -69 -16 -69 L-16 -49 -56 -49Z M-9 -69 Q18 -71 48 -49 L-9 -49 Z')
   fill('#e0f1f74a','M-58 -65L-21 -69 -46 -49 -56 -49Z M-8 -68L6 -68 14 -65 -5 -49 -9 -49Z')
   stroke('#14212a88',1,-13,-45,-12,-17,38,-17,41,-44)
   stroke('#f6ffff92',1.5,-85,-44,43,-44,88,-39)
   stroke('#273944',3,-39,-12,42,-12);stroke('#ccd0ce',2,-36,-15,38,-15)
   for(const x of [-46,-4])stroke('#253e42',2.4,x,-39,x+8,-39)
   fill('#faf7e4','M86 -39 L100 -35 102 -29 93 -30Z')
   fill('#a31611','M-101 -40H-84L-92 -32H-102Z')
   stroke('#fab258',2.4,-100,-35,-94,-35)
   stroke('#242d37',4,98,-17,105,-17);stroke('#242d37',4,-104,-16,-96,-16)
   oval(40,-47,6,3.3,'#132737')
   wheel(-64,17,d);wheel(66,17,d)
 }
 function rickshaw(d){
   fill(paint(-100,-53,['#ffdb5b','#f5ac0b','#dd7000']),'M-68 -46V-79Q-66 -98 -51 -98H24Q41 -98 45 -81L54 -52Z')
   fill('#162d2f','M-63 -80L-49 -89H23Q34 -89 39 -79L48 -53 25 -47 -61 -48Z')
   fill('#9bbed0','M29 -85L37 -78 45 -55 35 -55Z')
   fill('#333c3e','M-62 -65H29V-23H-63Z')
   fill('#a5ced9','M-57 -78H-34V-57H-57Z M-28 -78H-4V-57H-28Z')
   oval(17,-67,6,7,'#6f3926');oval(17,-72,6,4,'#141819')
   stroke('#e6d7ab',10,13,-59,9,-38);stroke('#c89262',4,13,-56,27,-48,36,-49)
   fill(paint(-57,-10,['#29a353','#087446','#07512d']),'M-67 -53H-19V-28H28L33 -51H54L61 -17H-66Z')
   stroke('#fceab4',3,-66,-52,-20,-52);stroke('#22292d',4,-61,-16,51,-16)
   oval(54,-40,5,5,'#fdf7cc');rect(-67,-40,5,11,'#c62911')
   wheel(-40,14,d);wheel(50,14,d)
   fill('#079154','M30 -17Q49 -44 69 -18L65 -18Q51 -34 34 -16Z')
 }
 function goods(d){
   rect(-118,-36,235,23,'#242729')
   rect(-122,-106,155,81,paint(-106,-25,['#da743a','#ae4528','#8c2b14']))
   for(let i=-118;i<32;i+=12){rect(i,-99,3,65,'#7e2f1f');rect(i+3,-99,2,65,'#e68458')}
   for(const y of [-106,-32])rect(-123,y,157,4,'#f39b4d')
   fill(paint(-92,-17,['#ffe7a5','#ffc52c','#efa10e','#cf6a00']),'M37 -16L36 -96H83Q89 -96 94 -86L110 -56 119 -53 121 -17Z')
   fill(paint(-91,-55,['#afced3','#1d333e']),'M44 -86H79L89 -56H44Z M84 -86L90 -82 104 -56H95Z')
   stroke('#57422b',2,40,-50,89,-50);rect(47,-47,9,3,'#161b23')
   rect(112,-35,9,8,'#fcf8c9');rect(99,-22,26,7,'#303336')
   stroke('#141a1f',4,-121,-20,-100,-20)
   rect(-37,-22,63,12,'#8c9495');rect(-33,-20,55,5,'#b8c2bf')
   wheel(-79,20,d);wheel(78,20,d)
 }
 function vehicle(x,y,dir,size,d,model){
   if(x< -155||x>2010)return
   c.save();c.translate(x,y);c.scale(dir*size,size)
   shade(0,-.8,model==='auto'?82:132,7)
   if(model==='auto')rickshaw(d/size)
   else if(model==='truck')goods(d/size)
   else car(model,d/size)
   c.restore()
 }
 const clothes=['#b73f34','#164f88','#e5a022','#0c8275','#7a3776','#f3ece4']
 function person(x,y,dir,size,phase,shirt,front=false,away=false){
   const skin='#a46240',hair='#21191b',coat=clothes[shirt],pants=shirt===1?'#74503a':'#273342'
   const hip=-39-Math.cos(phase*2)*1.1,stride=front?.14:1
   c.save();c.translate(x,y);c.scale(dir*size,size)
   shade(-2,0,20,3.5)
   function limb(side){
     const p=phase+(side===1?0:pi),s=Math.sin(p),v=Math.cos(p)
     const ax=side*(front?4.5:0)+stride*v*13,ay=-2-7*Math.max(0,-s)
     const hx=front?4*side:0,D=Math.hypot(ax-hx,ay-hip)
     const kink=Math.sqrt(Math.max(0,21.4**2-D**2/4))*stride
     const kx=(ax+hx)/2+(ay-hip)*kink/D,ky=(ay+hip)/2-(ax-hx)*kink/D
     stroke(side>0?pants:'#202532',6.2,hx,hip,kx,ky,ax,ay-2)
     stroke('#141718',4,ax-1,ay,ax+(front?2:5),ay)
     const sx=front?side*8:2,ex=sx-stride*v*7,ey=hip-7,wx=sx+stride*(4-v*13),wy=hip+4-4*Math.abs(v)
     stroke(skin,4.6,ex,ey,wx,wy);oval(wx,wy,2.6,3.1,skin)
     stroke(side===1?coat:'#344355',6.1,sx,hip-20,ex,ey)
   }
   limb(-1)
   rect(-2,hip-28,6,11,skin)
   const b=front?10:7
   fill(coat,'M'+(-b)+' '+(hip+1)+'l1 -20q'+(b-1)+' -8 '+(2*b-2)+' 0l2 20Z')
   stroke('#11182732',2,-b+2,hip-18,-b+1,hip)
   if(shirt%2===0)fill(coat,'M-6 '+(hip-7)+'l-5 19 21 0 -4 -19Z')
   limb(1)
   oval(2,hip-31,6,7.4,skin)
   oval(1,hip-35,6.9,4.6,hair)
   if(away)oval(2,hip-32,6.4,7,hair)
   else if(!front){oval(-2,hip-32,3.3,5.4,hair);oval(8,hip-30,1.4,1.6,skin);oval(5.8,hip-32,.65,.8,'#221711')}
   if(shirt%2===0)oval(-4,hip-29,3.4,5,hair)
   if(shirt===1&&!front)stroke('#27363f',7,-5,hip-19,-8,hip-6)
   c.restore()
 }
 const homes=[319,778,1273,1654],floor=390
 function doorway(x,u){
   if(u<=0)return
   c.save();c.translate(x,floor)
   rect(-25,-88,50,88,paint(-88,0,['#211511','#38251b','#6f4931']))
   rect(6,-58,6,28,'#957253')
   const w=50*(1-u*.83)
   fill('#824219','M-25 -88L'+(w-25)+' '+(-88+7*u)+'V'+(-7*u)+'L-25 0Z')
   rect(-23,-84,w*.16,81,'#5c3017')
   oval(w-28,-38,1.6,2.6,'#e0af54');c.restore()
 }
 // Two households have independent schedules. Door swing, stair traversal and gait have distinct phases.
 function resident(t,a,b,shirt){
   const start=homes[a],end=homes[b],walk=Math.abs(start-end)/67,done=walk+3.25
   const q=t%(done+6.5),u=clamp((q-1.65)/walk,0,1)
   const swing=z=>clamp(Math.min(z/.38,(1.9-z)/.4),0,1)
   doorway(start,swing(q));doorway(end,swing(done+.3-q))
   if(q<.39||q>done-.08)return
   const h=clamp(Math.min((q-.39)/1.26,(done-.08-q)/1.52),0,1)
   const x=start+(end-start)*u,y=floor+40*h
   c.save();c.globalAlpha=clamp(Math.min(q-.39,done-.08-q)*5,0,1)
   person(x,y,Math.sign(end-start),.94+.13*h,q*5.9,shirt,u===0||u===1,u===1);c.restore()
 }
 return ()=>{
   const t=streetTime(),W=canvas.clientWidth
   if(!W)return
   const size=Math.min(1860,Math.max(920,Math.round(W*devicePixelRatio)))
   if(prev===t&&size===canvas.width)return
   prev=t
   if(size!==canvas.width){canvas.width=size;canvas.height=Math.round(size*548/1860)}
   c.setTransform(size/1860,0,0,canvas.height/548,0,0);c.clearRect(0,0,1860,548)
   c.lineCap='round';c.lineJoin='round'
   resident(t+1.1,0,1,2);resident(t+5.3,3,2,3)
   person(((t*68+1020)%1980)-55,437,1,1.07,t*5.82,1)
   person(1910-((t*75+730)%1975),435,-1,1.05,t*6.23,4)
   const far=[0,'auto',3,2],near=['auto',1,'truck',0]
   const lane=(items,v,dir,start,y,size,space)=>{
     const d=t*v
     items.forEach((model,i)=>{
       const pos=((d+start+i*space)%(space*items.length))-156
       vehicle(dir>0?pos:1860-pos,y,dir,size,d,model)
     })
   }
   lane(far,285,1,470,483,1,1040)
   lane(near,334,-1,1120,533,1.1,1280)
 }
}
