const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const {JSDOM}=require('jsdom')
const c={DOMParser:new JSDOM('').window.DOMParser,Blob,TextDecoder,DecompressionStream,structuredClone,crypto}
for(const name of ['detail','library'])vm.runInNewContext(require('fs').readFileSync(__dirname+'/../src/'+name+'.js','utf8'),c)
function workbook(parts){
 const data=[],index=[]
 let offset=0
 for(const [key,text] of Object.entries(parts)){
  const name=Buffer.from(key),zip=require('zlib').deflateRawSync(text)
  const header=Buffer.alloc(30),entry=Buffer.alloc(46)
  header.writeUInt32LE(0x04034b50);header.writeUInt16LE(8,8)
  header.writeUInt32LE(zip.length,18);header.writeUInt32LE(Buffer.byteLength(text),22);header.writeUInt16LE(name.length,26)
  entry.writeUInt32LE(0x02014b50);header.copy(entry,6,4);entry.writeUInt32LE(offset,42)
  data.push(header,name,zip);index.push(entry,name);offset+=30+name.length+zip.length
 }
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(index.length/2,10);end.writeUInt32LE(offset,16)
 return new Blob([...data,...index,end])
}
test('Excel shared and inline text, sparse Chinese headers, import preferences and duplicates',async()=>{
 const file=workbook({'xl/sharedStrings.xml':'<sst><si><t>标题</t></si></sst>','xl/worksheets/sheet1.xml':'<worksheet><row><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>标签</t></is></c></row><row><c r="A2" t="inlineStr"><is><t>Example paper</t></is></c><c r="C2"><v>FedAvg</v></c></row></worksheet>'})
 const rows=await c.excelPapers(file)
 assert.equal(rows[0].title,'Example paper')
 const state={papers:[],blocked:[]}
 const first=c.intakePlan(state,rows,'Excel').next
 assert.equal(first.intake[0].paper.tags[0],'FedAvg')
 c.localStorage={getItem:()=>'off'}
 assert.equal(c.intakePlan(state,rows,'Excel').next.intake[0].paper.tags.length,0)
 const repeat=c.intakePlan(first,rows,'Excel')
 assert.equal(repeat.added,0)
 assert.equal(repeat.next.intake[0].paper.tags[0],'FedAvg')
 await assert.rejects(c.excelPapers(new Blob(['invalid'])),/工作簿/)
})
