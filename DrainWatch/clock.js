// The clock is independent of the chart window and sensor packet time.
const indiaDate=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric'})
const indiaTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
const whenIST=sec=>sec==null?'—':indiaDate.format(sec*1000)+' · '+indiaTime.format(sec*1000)+' IST'
function paintClock(){
 const now=new Date(),el=document.querySelector('#clock')
 el.dateTime=now.toISOString()
 el.innerHTML='<span>'+indiaDate.format(now)+'</span> '+indiaTime.format(now)+' IST'
}
paintClock()
setInterval(paintClock,500)
document.addEventListener('visibilitychange',paintClock)
