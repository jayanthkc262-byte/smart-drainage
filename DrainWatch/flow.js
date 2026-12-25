// Procedural section animation follows the two hydraulic stores. The rendering
// exaggerates surface ripples and tracer speed for visibility at projector scale.
function animateSection(canvas,getNode){
 const ctx=canvas.getContext('2d'),random=rng(40684)
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)')
 const rain=canvas.closest('.scene').querySelector('.sky canvas'),sky=rain.getContext('2d')
 const roadway=canvas.closest('.scene').querySelector('.roadCanvas')
 const traffic=roadway?cityTraffic(roadway):null
 const drops=Array.from({length:400},()=>({x:random(),y:random(),v:1.4+random()*1.4}))
 const motes=Array.from({length:290},()=>({x:random(),z:random(),size:.3+random()*1.2,seed:7*random()}))
 const drawDebris=createDebris(ctx)
 const suspended=Array.from({length:145},()=>[random(),random(),random(),random()])
 let then=0,phase=0,motion=[0,0],fromH,fromK,fromBlock,prev,raf=0
 function frame(ts){
    if(!canvas.isConnected)return
    raf=requestAnimationFrame(frame)
    if(ts-then<(reduce.matches&&(!traffic||streetPaused)?300:25)||document.hidden)return
    const n=getNode(),dt=Math.min(.1,(ts-then)/1000)
    then=ts
    const rect=canvas.getBoundingClientRect(),W=rect.width,H=rect.height
    if(W<1||H<1||rect.bottom<0||rect.top>innerHeight)return
    traffic?.()
    const px=Math.min(2,window.devicePixelRatio||1)
    if(canvas.width!==Math.round(W*px)||canvas.height!==Math.round(H*px)){
      canvas.width=Math.round(W*px);canvas.height=Math.round(H*px)
    }
    ctx.setTransform(px,0,0,px,0,0);ctx.clearRect(0,0,W,H)
    if(n!==prev||reduce.matches){fromH=n.h;fromK=n.k;fromBlock=n.block;prev=n}
    const alpha=1-Math.exp(-6*dt)
    fromH+=(n.h-fromH)*alpha;fromK+=(n.k-fromK)*alpha;fromBlock+=(n.block-fromBlock)*alpha
    const gate=W*.707,ob=fromBlock/100,gateWidth=Math.max(4,W*.011)
    const h1=H*fromH/50,h2=H*fromK/50
    if(!reduce.matches)phase+=dt
    const rw=Math.round(W/.815),rh=Math.round(H*1.57)
    if(rain.width!==rw||rain.height!==rh){rain.width=rw;rain.height=rh}
    sky.clearRect(0,0,rw,rh)
    if(n.rain>0){
       sky.fillStyle='rgba(14,45,67,'+(n.rain/480)+')'
       sky.fillRect(0,0,rw,rh*.84)
       sky.lineWidth=.85;sky.strokeStyle='rgba(190,227,252,'+(.19+n.rain*.002)+')'
       sky.beginPath()
       for(let i=0;i<n.rain*4;i++){
         const drop=drops[i],y=(drop.y+phase*drop.v)%1
         const x=((drop.x+.98-.055*y)%1)*rw
         sky.moveTo(x,y*rh*.82);sky.lineTo(x-1.8,y*rh*.82+drop.v*3.2)
       }
       sky.stroke()
    }
    surfaceEffects(sky,rw,rh,n,phase,!!roadway)
    const palette=waterPalette(n),mud=n.water!=='clear'
    const ripple=Math.min(2,H/46)
    function yAt(x,back=0){
      const d=x<gate?h1:h2
      const u=x/W
      return H-d+Math.min(1,d/6)*ripple*(.55*Math.sin(48*u-phase*4+back)+.33*Math.cos(123*u-phase*5)+.44*Math.sin(19*u-phase*3)+.18*Math.sin(202*u-phase*8))
    }
    function water(x0,x1,d){
      const top=H-d
      const surface=new Path2D()
      for(let x=x0;x<=x1+2;x+=2){
         const xx=Math.min(x1,x)
         surface.lineTo(xx,yAt(xx))
      }
      const fill=new Path2D(surface)
      fill.lineTo(x1,H);fill.lineTo(x0,H);fill.closePath()
      const grad=ctx.createLinearGradient(0,top,0,H+1)
      ;[0,.09,.34,.78,1].forEach((z,i)=>grad.addColorStop(z,palette[i]))
      ctx.fillStyle=grad;ctx.fill(fill)
      if(d<1)return
      ctx.save();ctx.clip(fill)
      for(let i=0;i<27;i++){
         const x=x0+((i/27+phase*.025)%1)*(x1-x0)
         const glow=ctx.createLinearGradient(x,top,x-13,H)
         glow.addColorStop(0,palette[5]+'32');glow.addColorStop(1,palette[8]+'00')
         ctx.fillStyle=glow;ctx.beginPath();ctx.moveTo(x,top-2);ctx.lineTo(x+4,top-2);ctx.lineTo(x-5,H);ctx.lineTo(x-38,H);ctx.fill()
      }
      for(let i=0;i<7;i++){
        ctx.beginPath()
        for(let x=x0;x<=x1;x+=4)ctx.lineTo(x,top+d*(.08+i*.125)+Math.sin(x*.09-phase*5+i)*2+Math.sin(x*.025-phase*6+i*4)*2)
        ctx.strokeStyle=i<2?palette[5]+'66':palette[6]+'58';ctx.lineWidth=1;ctx.stroke()
      }
      if(mud){
        for(const [a,b,c,f] of suspended){
          const x=x0+((a+phase*(.028+.033*f))%1)*(x1-x0)
          const y=top+d*b+1.4*Math.sin(phase*2.1+c*15)
          ctx.fillStyle=b<.16?'#fff3d48a':c<.47?'#492b168a':'#e1b57a88'
          ctx.beginPath();ctx.ellipse(x,y,.7+1.8*c,.27+.8*f,.1,0,2*Math.PI);ctx.fill()
        }
      }
      ctx.restore()
      ctx.shadowColor=palette[8];ctx.shadowBlur=3;ctx.lineWidth=1.5;ctx.strokeStyle=palette[7];ctx.stroke(surface);ctx.shadowBlur=0
    }
    water(0,gate-.1,h1);water(gate,W,h2)
    // The screen and deposits are drawn independently of the water palette.
    const steel=ctx.createLinearGradient(gate-gateWidth,0,gate+gateWidth,0)
    for(const [f,c] of [[0,'#36434b'],[.35,'#a7bdca'],[.58,'#49596b'],[.8,'#1f303d'],[1,'#6b7c83']])steel.addColorStop(f,c)
    ctx.fillStyle=steel;ctx.fillRect(gate-gateWidth,0,gateWidth*2,H)
    ctx.fillStyle='#061422'
    for(let y=2;y<H;y+=5)ctx.fillRect(gate-gateWidth*.72,y,gateWidth*1.5,2.6)
    for(const m of motes){
      const left=m.x<.707
      const rate=left?(n.inflow*(1-m.x/.707)+n.flow*m.x/.707):n.exit
      const speed=clamp(rate/Math.max(2,n.base),0,2.8)
      if(!reduce.matches)m.x+=dt*speed*(.12+.20*m.z)
      if(left&&m.x>.70&&random()<ob){m.x=random()*.2;continue}
      if(m.x>=1)m.x=0
      let x=m.x*W,d=x<gate?h1:h2
      if(d<2)continue
      let y=H-d+m.z*(d-2)+Math.sin(phase*5+m.seed+x*.08)*1.6
      const len=Math.min(27,speed*m.size*12)
      if(x<gate&&x>gate-30&&ob>.4)y-=Math.sin((gate-x)/30*Math.PI)*m.z*ob*9
      if(y<yAt(x)+1)continue
      ctx.lineWidth=m.size;ctx.strokeStyle=m.z<.28?palette[5]+'9a':palette[6]+'72'
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(Math.max(x-len,0),y+Math.sin(x*.03+phase)*1.4);ctx.stroke()
    }
    // Carry flow indicators only through openings with positive flow.
    for(const [lo,hi,d,q] of [[0,gate-gateWidth-ob*W*.11,h1,n.flow],[gate+gateWidth,W,h2,n.exit]]){
      if(q<.3||d<10||reduce.matches)continue
      const spacing=Math.min(110,W*.21)
      const rate=clamp(q/n.base,.1,2.3)
      const size=Math.min(4.3,d/5)
      ctx.save();ctx.lineWidth=1.5;ctx.strokeStyle=palette[5]
      const side=lo===0?0:1
      motion[side]=(motion[side]+dt*80*rate)%spacing
      for(let x=lo+motion[side];x<hi-size;x+=spacing){
         const y=H-d*.5
         ctx.globalAlpha=Math.min(.8,(hi-x)/22,(x-lo)/22)
         ctx.beginPath();ctx.moveTo(x-size,y-size);ctx.lineTo(x+size*.3,y);ctx.lineTo(x-size,y+size);ctx.stroke()
      }
      ctx.restore()
    }
    drawDebris(W,H,gate,ob,n,phase,h1,reduce.matches)
    // Ultrasonic cone and the measured surface at the transducer.
    const x=W/2,echo=H-h1
    if(n.echo&&n.link){
       const radar=ctx.createLinearGradient(0,0,0,Math.max(1,echo))
       radar.addColorStop(0,'#73ffeb66');radar.addColorStop(1,'#12f4ec0b')
       ctx.fillStyle=radar;ctx.beginPath();ctx.moveTo(x-5,0);ctx.lineTo(x+5,0);ctx.lineTo(x+echo*.3,echo);ctx.lineTo(x-echo*.3,echo);ctx.fill()
       ctx.strokeStyle='#97fff3';ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,echo);ctx.stroke();ctx.setLineDash([])
       ctx.beginPath();ctx.ellipse(x,echo,11,2,0,0,Math.PI*2);ctx.stroke()
    }
    if(n.flow>1&&n.h-n.k>4){
       ctx.fillStyle=palette[5]+'ba'
       for(let i=0;i<42;i++){
         const s=(i/42+phase*1.1)%1
         ctx.beginPath();ctx.arc(gate+gateWidth+s*W*.11,H-h2-Math.sin(s*3.14)*(7+Math.sin(i*4)*6),i%3*.65+.34,0,Math.PI*2);ctx.fill()
       }
    }
 }
 raf=requestAnimationFrame(frame);return ()=>cancelAnimationFrame(raf)
}
