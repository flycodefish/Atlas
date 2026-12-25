const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const path=['root'],s={papers:['10.1/a','10.1/b','','10.1/d'].map((doi,i)=>({title:'Title '+i,doi,authors:[],rank:'相关',paths:[path],abstract:i===3?'Existing':'',notes:'private'}))}
const c={s,crypto,structuredClone,send:async()=>{},academic:async url=>{
 if(url.includes('10.1%2Fa'))return {message:{DOI:'10.1/a',abstract:'<p>Found</p>'}}
 throw Error('offline')
}}
for(const n of ['workspace','library','detail','lenses','concepts'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
;(async()=>{
 const stats=c.coverage(s.papers)
 assert.equal(stats.pending.length,2)
 assert.equal(stats.complete,1)
 assert.equal(await c.fillMissing(stats.pending,()=>{},()=>false),0)
 assert.equal(await c.fillMissing(stats.pending,()=>{},()=>true),1)
 assert.equal(s.papers[0].abstract,'Found')
 assert.equal(s.papers[3].abstract,'Existing')
 assert(!JSON.stringify(c.classificationInput(s.papers)).includes('private'))
 s.suggestions=[{kind:'field',id:'x',path,ids:['10.1/a'],status:'待审',name:'Topology'}]
 assert.equal(c.libraryChildren(path).length,0)
 await c.reviewSuggestions(s.suggestions,'已采纳')
 assert.equal(c.libraryChildren(path)[0],'Topology')
 assert(![...c.conceptIndex(s.papers,s.suggestions,path,false).nodes.values()].some(n=>n.kind==='problem'))
 console.log('PASS scope, selective enrichment, classification')
})()
