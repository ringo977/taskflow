import { daysBetween, overviewTicks, ticks, addDays } from './timelineUtils'

const W=1440, L=360, R=1408, H=36, TOP=136
const blue='#2966c8', violet='#8252c7', ink='#192b43', green='#158265'
const fmt=s=>s.split('-').reverse().join('/')

function render(rows,opts,page,pages) {
  const {first,last,lang,base,project,today}=opts
  const it=lang==='it'
  const height=TOP+rows.length*H+56
  const canvas=document.createElement('canvas')
  const ratio=Math.min(2,15000/height,Math.sqrt(16000000/(W*height)))
  if(ratio<0.8) throw Error(it?'Troppe righe per PNG. Usa PDF.':'Too many rows for PNG. Use PDF.')
  canvas.width=Math.ceil(W*ratio)
  canvas.height=Math.ceil(height*ratio)
  const c=canvas.getContext('2d')
  c.scale(ratio,ratio)
  const rect=(x,y,w,h,color)=>{ c.fillStyle=color;c.fillRect(x,y,w,h) }
  const text=(s,x,y,color=ink,size=14,bold=false,max=W-x-26)=>{
    c.font=(bold?'600 ':'400 ')+size+'px Arial, sans-serif'
    c.fillStyle=color
    let label=String(s || '')
    if(c.measureText(label).width>max){
      label=label.slice(0,200)
      while(label && c.measureText(label+'…').width>max) label=label.slice(0,-1)
      label+='…'
    }
    c.fillText(label,x,y)
  }
  rect(0,0,W,height,'white')
  rect(0,0,W,5,blue)
  text(project?.name || 'Gantt',28,40,ink,25,true,980)
  text(fmt(first)+'  –  '+fmt(last),1160,39,ink,18,true)
  text('GANTT   /   '+fmt(today)+(base?'     M1 · '+base.slice(5,7)+'/'+base.slice(0,4):''),28,70,'#506278',14)
  text('◆  Milestone',940,70,blue)
  text('●  Deliverable',1060,70,violet)
  text(it?'■  Completata':'■  Completed',1195,70,green)
  const start=addDays(first,-1), span=daysBetween(first,last)+3
  const dw=(R-L)/span
  const x=d=>L+daysBetween(start,d)*dw
  rect(24,92,R-24,44,'#eaf0fa')
  text(it?'Piano di progetto':'Project plan',34,120,blue,15,true)
  const axis=base || dw<12 ? overviewTicks(start,span,dw,lang,base) : ticks(start,span,dw>65?0:1,lang)
  rows.forEach(({task,group},i)=>{
    rect(24,TOP+i*H,R-24,H-1,task?'#ffffff':group.wp?'#eaf2ff':'#f4f6fa')
    rect(24,TOP+(i+1)*H-1,R-24,1,'#e6ebf2')
  })
  for(const tick of axis){
    const left=L+tick.offset*dw
    rect(left,92,1,height-148,'#d7e0ef')
    if(R-left>33 && tick.step*dw>32) text(tick.label,left+5,120,ink,13,true,Math.min(tick.step*dw,R-left)-7)
  }
  rows.forEach(({task,group:g},i)=>{
    const y=TOP+i*H+H/2
    const ms=g.milestone
    const color=task?ink:g.deadline?violet:ms?.status==='achieved'?green:ms||g.wp?blue:ink
    const left=task||g.linked?50:34
    text(task?task.title:g.label,left,y+5,color,14,!task,L-left-10)
    const a=task?.startDate || task?.due || g.wp?.startDate
    const b=task?.due || g.wp?.dueDate
    if(task || g.wp){
      if(a || b){
        const width=Math.max(2,x(b||a)-x(a||b)+dw)
        rect(x(a||b),y-7,width,14,task?(task.done?green:task.due<today?'#d85b4b':project?.color || '#64748b'):'#bcd4ff')
        if(!task) rect(x(a||b),y-7,width*g.pct/100,14,blue)
      }
    }else if(ms || g.deadline){
      const d=ms?.targetDate || g.deadline?.dueDate
      if(!d){text(it?'Senza data':'Undated',L+8,y+5,color);return}
      const center=x(d)+dw/2
      c.save();c.translate(center,y);c.fillStyle=color
      if(ms){c.rotate(Math.PI/4);c.fillRect(-6,-6,12,12)}
      else{c.beginPath();c.arc(0,0,6,0,Math.PI*2);c.fill()}
      c.restore()
      text(fmt(d),center+(center>R-100?-92:13),y+5,color,13)
    }
  })
  if(today>=first && today<=last) rect(x(today)+dw/2,TOP,1,rows.length*H,'#eb6958')
  text('TaskFlow',28,height-21,blue,14,true)
  text(page+' / '+pages,R-78,height-21)
  return canvas
}

export async function exportGantt(opts) {
  const rows=opts.groups.flatMap(group=>[{group},...group.tasks.map(task=>({group,task}))])
  if(!rows.length) throw Error(opts.lang==='it'?'Nessuna riga visibile.':'No visible rows.')
  const name='Gantt-'+(opts.project?.name || 'TaskFlow').replace(/[^\p{L}\d_-]+/gu,'-')+'-'+opts.today
  if(opts.format==='PDF'){
    const {default:PDF}=await import('jspdf')
    const doc=new PDF({orientation:'landscape',unit:'pt',format:'a4'})
    const pages=Math.ceil(rows.length/22)
    for(let i=0;i<pages;i++){
      const canvas=render(rows.slice(i*22,i*22+22),opts,i+1,pages)
      if(i) doc.addPage()
      doc.addImage(canvas.toDataURL('image/png'),'PNG',16,14,810,810*canvas.height/canvas.width,undefined,'FAST')
    }
    doc.save(name+'.pdf')
  }else{
    const canvas=render(rows,opts,1,1)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
    if(!blob) throw Error('PNG')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=name+'.png'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
}
