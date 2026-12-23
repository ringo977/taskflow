import {workbook} from './budgetExcel.js'
import {clock} from './sheetMath.js'

export function excelReport({name,month,dates,rows,summary,sign,tr}){
  const matrix=[[name,month,...dates.map(d=>d.date),tr('Totale ore','Total hours')]]
  for(const [label,detail,values] of rows){
    matrix.push([label,detail,...values.map(v=>v?v/60:''),values.reduce((s,n)=>s+n,0)/60])
  }
  matrix.push([], ...summary.map(([label,value])=>[label,value/60]),[],...sign.map(label=>[label,'______________________']))
  return workbook([['Timesheet',matrix]])
}

export async function downloadReport(report,pdf){
  const {name,month,dates,rows,summary,sign}=report
  const filename='Timesheet-'+name.replace(/[^\w-]+/g,'-')+'-'+month
  if(!pdf){
    const link=document.createElement('a')
    link.href=URL.createObjectURL(excelReport(report))
    link.download=filename+'.xlsx'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    return
  }
  const {jsPDF}=await import('jspdf')
  const doc=new jsPDF({orientation:'landscape',format:'a3',unit:'mm'})
  const width=290/dates.length
  let y
  function page(){
    doc.setTextColor('#203858').setFontSize(15).text('Timesheet   /   '+month+'   /   '+name,12,16)
    doc.setFontSize(10).text(summary.map(([k,v])=>k+' '+(v<0?'-':'')+clock(Math.abs(v))).join('     '),12,25)
    doc.setFillColor('#e5efff').rect(12,30,396,10,'F')
    doc.setFontSize(9).text('Progetto / WP',14,36)
    dates.forEach(({date},i)=>doc.text(date.slice(-2),100+(i+.5)*width,36,{align:'center'}))
    doc.text('Tot.',399,36,{align:'center'})
    y=40
  }
  page()
  for(const [label,detail,values] of rows){
    doc.setFontSize(8)
    const lines=doc.splitTextToSize([label,detail].filter(Boolean).join(' · '),83)
    const height=Math.max(9,lines.length*4+4)
    if(y+height>264){doc.addPage();page();doc.setFontSize(8)}
    doc.text(lines,14,y+5)
    values.forEach((v,i)=>{
      const x=100+i*width
      if(dates[i].off)doc.setFillColor('#eef5ff').rect(x,y,width,height,'F')
      if(v)doc.text(clock(v),x+width/2,y+5,{align:'center'})
    })
    doc.text(clock(values.reduce((s,n)=>s+n,0)),399,y+5,{align:'center'})
    y+=height
    doc.setDrawColor('#dce2ed').line(12,y,408,y)
  }
  sign.forEach((label,i)=>doc.setFontSize(10).text(label+'   ______________________________',14+i*195,282))
  doc.save(filename+'.pdf')
}
