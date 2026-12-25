// Derived synthetic replay [second, air gap, rate, ADC, temperature, humidity].
const scenario=[[0, 35, 11, 550, 27, 65], [5, 35, 12, 550, 27, 65], [10, 34, 12, 550, 27, 65], [15, 29, 8, 550, 27, 65], [20, 22, 4, 550, 27, 65], [25, 15, 1, 550, 27, 65], [30, 10, 0.6, 550, 27, 65], [35, 6, 0.5, 550, 27, 65], [40, 4, 0.3, 2700, 27, 65], [45, null, 0.3, 2700, 27, 65], [50, 9, 4, 2700, 27, 65], [55, 20, 9, 550, 27, 65], [60, 29, 11, 550, 27, 65], [65, 35, 12, 550, 27, 65], [115, 35, 12, 550, 27, 65]];
const nodes=['Hebbal','Yeshwanthpur','Indiranagar','Koramangala','Jayanagar','Bellandur','HSR Layout','Whitefield'].map((name,i)=>({id:'DN-0'+(i+1),name,i}))
const formatTime=t=> (t<0?'−':'')+String(Math.floor(Math.abs(t)/60)).padStart(2,'0')+':'+String(Math.abs(t)%60).padStart(2,'0')
const num=x=>x==null?'—':Number(x.toFixed(1)).toString()
function synth(i,t){
  const wave=k=>Math.sin(1.02*t+7*k+i)*.55+Math.sin(t*10.9+k*5+i)*.45
  const range=i===5?2:0
  return [t,Math.round(35-i%3+wave(1)*2-range),+(11+i%4+wave(2)*2).toFixed(1),Math.round(550+wave(3)*60+i*20),+(27+wave(4)*.5).toFixed(1),Math.round(65+wave(5)*2)]
}
for(const n of nodes){
  n.rows=Array.from({length:12},(_,j)=>synth(n.i,(j-12)*5)).concat(n.i===3?scenario:Array.from({length:24},(_,j)=>synth(n.i,j*5)))
    .map(([t,gap,flow,gas,temp,rh])=>({t,gap,depth:gap==null?null:50-gap,flow,gas,temp,rh}))
}
