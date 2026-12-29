const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
function setup(){
 const ctx={}
 for(const name of ['library','detail','agent','openPaper']){
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','src',name+'.js'),'utf8'),ctx)
 }
 return ctx
}
const quotes=['The model exchanges information with neighboring clients.','This procedure reduces the number of required updates.']
const body=quotes.join(' ').repeat(14)
const doc={body,url:'https://arxiv.org/html/2301.10001'}
const summary='This summary is generated from publicly available text.'
test('only exact repository ids and matching DOI',async()=>{
 const c=setup()
 assert.equal(c.openPaperId('https://arxiv.org/abs/2301.10001v2'),'2301.10001v2')
 assert.equal(c.openPaperId('https://arxiv.org.evil/abs/2301.10001'),undefined)
 assert.equal(c.openPaperId('https://pmc.ncbi.nlm.nih.gov/articles/PMC123/'),'PMC123')
 c.academic=async()=>({doi:'10.1000/wrong',ids:{pmcid:'PMC123'}})
 assert.equal(await c.resolveOpenPaper({doi:'10.1000/right'}),undefined)
})
test('rejected hallucinations, separate evidence and original takes priority',async()=>{
 const c=setup()
 const ask=q=>async()=>JSON.stringify({summary,quotes:q})
 assert.equal(await c.summarizeOpenPaper(doc,'mock',ask([quotes[0],'Invented passage that is not supported by the paper'])),undefined)
 const paper={doi:'10.1000/a',...await c.summarizeOpenPaper(doc,'mock',ask(quotes))}
 const sources=[{key:paper.doi}]
 const result=c.attachPaperEvidence(sources,[paper])[0]
 assert.equal(result.aiSummary,summary)
 assert.equal(result.abstract,quotes.join('\n'))
 paper.abstract='Original'
 const next=c.attachPaperEvidence(sources,[paper])[0]
 assert.equal(next.abstract,'Original')
 assert.equal(next.aiSummary,undefined)
})
test('one paid generation per batch and no overwrite of concurrent edits',async()=>{
 const c=setup()
 const state={papers:[1,2,3].map(i=>({title:'Paper '+i,doi:'10.48550/arxiv.2301.1000'+i}))}
 const keys=new Set(state.papers.map(c.workId))
 c.send=async()=>'<mock/>'
 c.parseOpenPaper=(_,id)=>id.endsWith('1')?{abstract:'Public original'}:doc
 c.persistLibrary=async next=>Object.assign(state,next)
 let calls=0
 await c.completeOpenPapers(state,keys,()=>true,async()=>{
  calls++
  state.papers[0].abstract='Manual'
  return JSON.stringify({summary,quotes})
 },()=>{})
 assert.equal(calls,1)
 assert.equal(state.papers[0].abstract,'Manual')
 assert.equal(state.papers[1].aiAbstract.text,summary)
 assert.equal(state.papers[2].aiAbstract,undefined)
})

test('verified full text remains available alongside an abstract and citations resolve to sections',()=>{
 const c=setup(),dom=new (require('jsdom').JSDOM)('')
 c.document=dom.window.document
 vm.runInNewContext(fs.readFileSync('src/assistant.js','utf8'),c)
 const html='<h1 class="ltx_title_document">Exact Title</h1><div class="ltx_abstract">'+'Abstract. '.repeat(12)+'</div><section class="ltx_section"><h2 class="ltx_title">Methods</h2><p class="ltx_p">'+'We propose a new training method. '.repeat(26)+'</p></section>'
 const parse=(title,body)=>c.parseOpenPaper(html,'2301.10001',title,body)
 assert.ok(parse('Exact Title',false).abstract)
 assert.equal(parse('Different',true),undefined)
 const sections=c.paperSnippets(parse('Exact Title',true),'方法')
 const src={title:'Exact Title',authors:'',abstract:'',sections,key:'p'}
 const res=c.readAssistant(JSON.stringify({items:[{id:1,text:'方法',passage:'B1'},{id:1,text:'错误',passage:'B9'}]}),[src])
 assert.equal(res.items[0].section,'2301.10001 · Methods')
 assert.equal(res.skipped,1)
 dom.window.close()
})
test('PDF requires matching title, prioritizes experiments and stops at bibliography',()=>{
 const c=setup(),text=['My Paper','1 Introduction','Introduction text. '.repeat(50),'2 Experiments','Our evaluation uses matched samples. '.repeat(20),'References','Excluded reference. '.repeat(40)].join('\n')
 assert.equal(c.indexPaperText(text,'Unrelated','PDF'),undefined)
 const doc=c.indexPaperText(text,'My Paper','PDF')
 assert.ok(!JSON.stringify(doc).includes('Excluded'))
 assert.equal(c.paperSnippets(doc,'实验')[0].heading,'Experiments')
})

test('offline retrieval prefers already indexed records and bounds new lookups',async()=>{
 const c=setup(),lookups=[]
 c.indexedDB={}
 c.paperCache=async p=>p.uid==='last'?{origin:'PDF',sections:[{heading:'Methods',text:'local'}]}:undefined
 c.readPaperSections=async (p,q,online)=>{assert.equal(online,false);lookups.push(p.uid);return []}
 const result=await c.prepareReading(['first','second','last'].map(uid=>({uid})),'方法',false,2)
 assert.equal(result[0].key,'last')
 assert.deepEqual(lookups,['first'])
})

test('classification selects different sections even when introduction repeats',()=>{
 const c=setup()
 const sections=['Introduction','Introduction','Introduction','Methods','Experiments','Conclusion'].map(heading=>({heading,text:'We propose a contribution.'}))
 const result=c.paperSnippets({origin:'PDF',sections},'主要贡献 introduction contributions')
 assert.equal(result[0].heading,'Methods')
 assert.equal(new Set(result.map(x=>x.heading)).size,3)
 assert.ok(result.some(x=>x.heading==='Conclusion'))
})
