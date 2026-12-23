// Minimal OOXML workbook. Inline strings keep user labels literal, including leading '='.
const encoder=new TextEncoder()
function zip(files) {
  const chunks=[],directory=[]
  let offset=0
  function header(size,fields) {
    const bytes=new Uint8Array(size), view=new DataView(bytes.buffer)
    for (const [at,value,width=2] of fields) {
      if (width===4) view.setUint32(at,value,true)
      else view.setUint16(at,value,true)
    }
    return bytes
  }
  for (const [path,xml] of Object.entries(files)) {
    const name=encoder.encode(path), bytes=encoder.encode(xml)
    let crc=-1
    for (const byte of bytes) {
      crc^=byte
      for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0)
    }
    const fields=[[4,20],[12,33],[14,~crc,4],[18,bytes.length,4],[22,bytes.length,4],[26,name.length]]
    chunks.push(header(30,[[0,0x04034b50,4],...fields]),name,bytes)
    directory.push(header(46,[[0,0x02014b50,4],[4,20],...fields.map(([i,...rest])=>[i+2,...rest]),[42,offset,4]]),name)
    offset+=30+name.length+bytes.length
  }
  const size=directory.reduce((n,b)=>n+b.length,0), count=directory.length/2
  return new Blob([...chunks,...directory,header(22,[[0,0x06054b50,4],[8,count],[10,count],[12,size,4],[16,offset,4]])],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
const escape=s=>String(s).split('').filter(c=>c.charCodeAt(0)>=32 || [9,10,13].includes(c.charCodeAt(0))).join('').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function workbook(sheets) {
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const relationships=body=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+body+'</Relationships>'
  const link=(i,type,target)=>`<Relationship Id="rId${i}" Type="${rel}/${type}" Target="${target}"/>`
  const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.'
  const files={'_rels/.rels':relationships(link(1,'officeDocument','xl/workbook.xml'))}
  let names='',links=link(1,'styles','styles.xml'),types=''
  sheets.forEach(([name,rows],i)=>{
    const path='worksheets/sheet'+(i+1)+'.xml'
    names+=`<sheet name="${escape(name)}" sheetId="${i+1}" r:id="rId${i+2}"/>`
    links+=link(i+2,'worksheet',path)
    types+=`<Override PartName="/xl/${path}" ContentType="${mime}worksheet+xml"/>`
    const body=rows.map((row,j)=>'<row>'+row.map(v=>Number.isFinite(v)
      ? '<c s="2"><v>'+v+'</v></c>'
      : '<c t="inlineStr" s="'+(j?0:1)+'"><is><t>'+escape(v??'')+'</t></is></c>').join('')+'</row>').join('')
    files['xl/'+path]=`<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="${rows[0].length}" width="25" customWidth="1"/></cols><sheetData>${body}</sheetData></worksheet>`
  })
  files['xl/styles.xml']=`<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FF2454AC"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf xfId="0" fontId="0"/><xf xfId="0" fontId="1" applyFont="1"/><xf xfId="0" numFmtId="4" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  files['xl/workbook.xml']=`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${names}</sheets></workbook>`
  files['xl/_rels/workbook.xml.rels']=relationships(links)
  files['[Content_Types].xml']=`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${mime}styles+xml"/>${types}</Types>`
  return zip(files)
}
