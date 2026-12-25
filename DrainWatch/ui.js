'use strict'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const paths={
 Overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 Network:'M9 2h6v5H9zM2 17h6v5H2zM16 17h6v5h-6zM12 7v5M5 17v-5h14v5',
 home:'M3 10V3h7m4 0h7v7m0 4v7h-7m-4 0H3v-7M8 8h8v8H8z',
 book:'M12 6C10 3 5 3 2 4v15c3-1 8-1 10 2 2-3 7-3 10-2V4c-3-1-8-1-10 2v15',
 search:'M17 10.5A6.5 6.5 0 1 1 4 10.5a6.5 6.5 0 1 1 13 0ZM15.3 15.3 21 21',
 shrink:'M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6',
 Map:'M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3v15m6-12v15',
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
function hasGrant(){return 'Notification' in window&&Notification.permission==='granted'}
function tone(){
 try{
  if(!audioCtx)audioCtx=new AudioContext()
  audioCtx.resume()
  for(const d of [0,.3]){
    const osc=audioCtx.createOscillator(),gain=audioCtx.createGain(),t=audioCtx.currentTime+d
    osc.frequency.value=740;gain.gain.setValueAtTime(.045,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.2)
    osc.connect(gain).connect(audioCtx.destination);osc.start(t);osc.stop(t+.21)
  }
 }catch{}
}
Object.assign(paths,{
 mobile:'M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2ZM10 5h4M11 19h2',
 chip:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6m0-10v.5',
 file:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4',
 menu:'M3 6h18M3 12h18M3 18h18',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
 sites:'M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4m-7 4v-4h14v4',
 target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM12 1V4m0 16v3M1 12h3m16 0h3',
 layers:'M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5',
 down:'m6 9 6 6 6-6',
 tune:'M3 6h4m4 0h10M3 18h9m4 0h5M7 4h4v4H7zM12 16h4v4h-4z',
 rain:'M5 15a5 5 0 0 1 0-10 6 6 0 0 1 11 2 4 4 0 1 1 2 8M10 12l-2 6m7-6-3 9',
 lock:'M5 10h14v11H5ZM8 10V6a4 4 0 1 1 8 0v4m-4 5v2',
 unseal:'M5 10h14v11H5ZM8 10V6a4 4 0 0 1 8 0m-4 9v2',
 Analytics:'M3 3v18h18M6 14l5-6 4 4 6-7',
 ai:'M10 4.5C9 10 8 12 2 13.5 8 15 9 17 10 22c1.3-5 2.4-7 8-8.5C12.4 12 11.3 10 10 4.5ZM18 2v7m-3.5-3.5h7'
})
