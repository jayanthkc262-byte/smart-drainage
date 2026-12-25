'use strict'
// Render the simulated grate in local coordinates. Shapes and colours are illustrative.
const waterPalettes={
 clean:['#96f3e8','#18b7b5','#0b9196','#076b76','#064953','#bcfff9','#87d9e4','#bafff7','#1a8996'],
 clay:['#ffd598','#ca8554','#aa613e','#83432b','#5b3022','#ffe2bb','#e79a6a','#ffc78b','#974729'],
 brown:['#f4dfaf','#b58c54','#976936','#72502c','#4c331c','#ffefd0','#d2a575','#f5dab0','#987043'],
 dark:['#dbc99e','#917c57','#72603e','#544225','#3d2d1c','#f0e5be','#bba076','#dbc794','#776044'],
 sand:['#ffe6ad','#c7a377','#ae8050','#875d36','#5f4025','#fff3d0','#dfb98a','#ffdea9','#a07847']
}
function waterPalette(n){
 if(n.water==='clear')return waterPalettes.clean
 if(n.water==='clay')return waterPalettes.clay
 if(n.water==='sludge'||n.material==='silt'||n.rain>=70)return waterPalettes.dark
 return n.rain>=35||n.material==='rubble'?waterPalettes.brown:waterPalettes.sand
}
function createDebris(ctx){
 const tau=Math.PI*2,random=rng(70295)
 const particles=Array.from({length:164},()=>[random(),random(),random(),random()])
 const poly=(col,d,border='#30241f',width=1.2)=>{
   const path=new Path2D(d);ctx.fillStyle=col;ctx.fill(path)
   if(border){ctx.strokeStyle=border;ctx.lineWidth=width;ctx.stroke(path)}
 }
 function line(col,width,...coords){
   ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(coords[0],coords[1])
   for(let i=2;i<coords.length;i+=2)ctx.lineTo(coords[i],coords[i+1])
   ctx.stroke()
 }
 function oval(x,y,rx,ry,col,outline=null){
   ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,tau);ctx.fillStyle=col;ctx.fill()
   if(outline){ctx.lineWidth=1;ctx.strokeStyle=outline;ctx.stroke()}
 }
 function tyre(){
   ctx.lineWidth=10;ctx.strokeStyle='#101415';ctx.beginPath();ctx.arc(1,1,16,0,tau);ctx.stroke()
   ctx.strokeStyle='#404449';ctx.lineWidth=6;ctx.beginPath();ctx.arc(0,0,16,0,tau);ctx.stroke()
   for(let i=0;i<28;i++){ctx.rotate(tau/28);line('#171a1e',1.9,-1,-20,1,-17,0,-15)}
   ctx.lineWidth=1.7;ctx.strokeStyle='#858989';ctx.beginPath();ctx.arc(0,0,20,3.5,5.8);ctx.stroke()
   ctx.lineWidth=1;ctx.strokeStyle='#899392';ctx.beginPath();ctx.arc(0,0,12,.2,2.7);ctx.stroke()
 }
 function bottle(col){
   poly('#b5d7d3','M-15 -6H3Q7 -6 10 -3L15 -3V3H10Q7 6 3 6H-15Q-19 5 -17 0Q-19 -4 -15 -6Z','#34454c')
   ctx.fillStyle=col;ctx.fillRect(-8,-5.8,10,11.6);ctx.fillRect(14,-3.6,4,7.2)
   line('#fff9',1.8,-15,-3,4,-3,7,-2);line('#4f797b',1.2,-14,4,5,4)
 }
 function sack(col,plastic){
   poly(col,'M-10 -8Q-6 -12 0 -11L5 -16 9 -14 8 -8Q16 0 11 9Q0 14 -12 10Q-15 1 -10 -8Z')
   line('#35282089',1.8,-11,7,-5,9,9,7);line('#ffffff90',2,-9,3,-7,-5,-1,-8)
   line('#251d1b99',1.5,5,-7,0,-2,2,4)
   if(!plastic){line('#a23929',2.2,-9,-6,0,-5,9,-6);line('#653122',1.1,0,-10,8,-8)}
 }
 function log(){
   poly('#83512b','M-31 -6L28 -7 30 6 -27 7 -33 2Z')
   line('#bc8354',2,-26,-3,24,-4)
   line('#482f1c',1.6,-25,3,-11,1,22,3)
   poly('#80512d','M-7 -4L-19 -16 -17 -19 0 -5','#42291b')
   oval(27,0,4.5,6.5,'#e0b779','#593619');oval(27,0,2,4,'#b88455','#8d5d34')
 }
 function brick(col){
   poly(col,'M-16 -6L10 -9 16 -4 15 6 -12 9 -17 5Z')
   poly('#ffffff50','M-16 -6L10 -9 16 -4 -11 -1Z',null)
   poly('#160a0644','M-16 -6L-11 -1 -12 9 -17 5Z',null)
   line('#190f0c88',1.3,4,-7,1,-3,5,2,2,6)
 }
 // A pile starts against the bed. Loose pieces arrive on the water surface as the screen closes.
 return function draw(W,H,gate,ob,n,phase,level,reduced){
   if(ob<.003)return
   const material=n.material,s=H/100,screen=gate-Math.max(2,W*.004)
   const wide=Math.min(W*.202,H*(material==='silt'?2:1.46))
   const clearing=n.block>n.target+.2,forming=n.target>n.block+.2
   const floating=['timber','plastic','leaves'].includes(material)
   const body=['#3a2e22','#60442c','#815b3f','#584530','#b28352']
   const bagColors=['#ede1ba','#c27647','#8f8060','#cfb779']
   ctx.save();ctx.beginPath();ctx.rect(0,0,screen+2,H);ctx.clip()
   const stackWidth=wide*(.36+.64*ob)
   const left=screen-stackWidth
   const tall=ob*H
   const peak=material==='silt'?.7:1
   const top=H-tall*peak
   ctx.beginPath();ctx.moveTo(left,H)
   for(let i=0;i<=24;i++){
     const a=i/24
     ctx.lineTo(left+a*stackWidth,H-tall*peak*(a**.65)*(.96+.045*Math.sin(i*4)))
   }
   ctx.lineTo(screen,H);ctx.closePath()
   const base=ctx.createLinearGradient(0,top,0,H)
   base.addColorStop(0,material==='silt'?'#b89659':'#735439');base.addColorStop(1,'#3a281c')
   ctx.fillStyle=base;ctx.fill()
   ctx.save();ctx.clip()
   particles.forEach(([a,b,c,d],i)=>{
     const x=left+a*stackWidth,y=H-b*tall*peak
     ctx.save();ctx.translate(x,y);ctx.rotate(c*4)
     const r=(1+d*5)*s
     if(material==='leaves'){
       oval(0,0,r*1.9,r*.8,['#ab5f28','#ae8c2c','#808029','#53622b','#da9632'][i%5],'#433323')
       line('#ffdf8caa',s,-r,0,r,0)
     }else oval(0,0,r*1.33,r*.88,body[i%5])
     ctx.restore()
   })
   ctx.restore()
   if(material==='silt'){
     const extent=Math.min(W*.54,wide*2.2)
     for(let j=0;j<5;j++){
       ctx.beginPath();ctx.moveTo(screen,H);ctx.lineTo(screen-extent,H)
       for(let i=0;i<=32;i++){
         const a=i/32
         ctx.lineTo(screen-extent+a*extent,H-(a**2.6*(.95-j*.19)+.018*Math.sin(a*36+j))*tall)
       }
       ctx.lineTo(screen,H);ctx.fillStyle=['#c6a474','#9d7844','#8d663e','#755638','#59422d'][j];ctx.fill()
     }
     for(const [a,b,c,d] of particles){
       const x=screen-extent*(1-a),y=H-a**2.6*tall*(.8+b*.21)
       oval(x,y,(.8+4*c)*s,(.5+2.7*d)*s,body[Math.floor(c*5)])
     }
   }
   function piece(x,y,angle,size,kind,color){
     ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(size,size)
     if(kind==='tyre')tyre()
     if(kind==='log')log()
     if(kind==='brick')brick(color)
     if(kind==='bottle')bottle(color)
     if(kind==='sack'||kind==='bag')sack(color,kind==='bag')
     if(kind==='steel'){
       poly('#9e6650','M-29 -5L-5 -6 5 0 26 -2 28 3 5 7 -6 0 -30 2Z')
       line('#d0b498',1.4,-28,-4,-6,-5,4,2,24,0)
     }
     ctx.restore()
   }
   const types={
     plastic:['bag','bottle','bag','bottle','bottle','bag','bottle','bag','bottle'],
     tyre:['tyre','steel','tyre','steel','tyre'],
     rubble:Array(13).fill('brick'),
     timber:['log','log','log','log','log','log'],
     fabric:Array(10).fill('sack')
   }[material]||[]
   for(let i=0;i<types.length;i++){
     const kind=types[i],p=i/types.length
     if(ob<=p)break
     const q=clamp((ob-p)*types.length,0,1)
     const [a,b,c]=particles[i]
     const size=Math.min(s,wide/85)*(kind==='tyre'?1.1:kind==='log'?1.18:.94+.34*a)
     let x=screen-(.21+(i%2)*.30*(1-p)+.09*a)*wide
     let y=H*(.89-.79*p)+s*(b-.5)*9
     let angle=(c-.5)*(material==='timber'?2.25:1.4)
     if(kind==='brick'){
       x=screen-wide*(.15+(.24+.6*(1-p))*((i*5)%7)/7)
       angle+=.17*Math.sin(i*6.12)
     }
     if(kind==='tyre'){
       x=screen-wide*[.31,0,.63,0,.263][i]
       y=H*[.78,0,.51,0,.245][i]
     }
     if(material==='timber'){y=H*(.88-.77*p);x-=.07*wide}
     if(!reduced&&forming){
       const travel=(1-q)**2
       x-=travel*W*.34
       y+=(floating?H-level-y:H-11*s-y)*travel
       angle-=travel*3
     }
     ctx.globalAlpha=Math.min(1,q*3)
     if(clearing)y+=(1-q)*H*.12
     const col=kind==='brick'?['#be5f3e','#afa899','#a8442c','#8b8173'][i%4]:
        kind==='bottle'?['#c53b23','#1272ae','#d8711b','#008c79'][i%4]:
        kind==='bag'?['#ece9d7','#435868','#d6e0cb','#458d7d'][i%4]:bagColors[i%4]
     piece(x,y,angle,size,kind,col)
   }
   ctx.globalAlpha=1
   if(floating&&level>3){
     for(let i=0;i<3;i++){
       const r=clamp(ob*4-i*.8,0,1)
       if(!r)continue
       const x=screen-wide*(.24+i*.30)-(!reduced&&forming?(1-r)*W*.29:0)
       const y=H-level+Math.sin(phase*2+i*1.4)*s*1.5
       ctx.globalAlpha=r
       if(material==='leaves')oval(x,y,8*s,3*s,'#bda241','#614e1c')
       else piece(x,y,.3*Math.sin(i*2+phase*.65),Math.min(s,wide/100),material==='timber'?'log':i===1?'bag':'bottle',['#d34d30','#efe9df','#1b8fa7'][i])
     }
   }
   ctx.restore()
 }
}
