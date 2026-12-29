const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
test('manual placements survive repeat imports, later DOI matches, and workspace export',async()=>{
 const s={step:5,path:['Root'],topics:[],papers:[],blocked:[]}
 const c={s,structuredClone,crypto,send:async op=>assert.equal(op,'save')}
 for(const file of ['workspace','library','detail','scholars','concepts'])vm.runInNewContext(fs.readFileSync('src/'+file+'.js','utf8'),c)
 const rows=c.parseLibrary(JSON.stringify([{title:'Paper A',DOI:'10.1/a',author:[{family:'Chen',ORCID:'0000-0000-0000-0001'},{family:'Li'}]},{title:'Paper B',DOI:'10.1/b',author:'Lee'}])).rows
 rows[0].referenceDois=['10.1/b','10.1/unknown']
 const add=(row,marks)=>c.commitImport(c.planLibrary([row],s).result,['Root'],[],'test',{0:marks})
 const marks={paths:[['Root','Edge'],['Root','ML']],problem:['Cost?'],method:['Compression']}
 await add(rows[0],marks)
 assert.equal(s.papers[0].citationLinks,undefined)
 await add(rows[1],{...marks,paths:[['Root','ML']]})
 await add(rows[0],marks)
 const saved=c.unpack(c.portable(s))
 assert.equal(saved.papers.length,2)
 const [a,b]=saved.papers
 assert.equal(a.paths.length,2)
 assert.equal(a.concepts.problem.length,1)
 assert.equal(a.concepts.method.length,1)
 assert.equal(a.citationLinks.length,1)
 assert.equal(a.citationLinks[0].source,'Crossref')
 const edges=JSON.parse(c.snapshotData(saved)).entityEdges
 assert.deepEqual(edges.filter(e=>e[2]==='cites'),[[a._id,b._id,'cites']])
 assert.equal(edges.filter(e=>e[2]==='authored').length,3)
 assert.equal(edges.filter(e=>e[2]==='evidence').length,2)
 assert.equal(c.scholars(saved.papers).works[0].ids.size,2)
})
test('two-level questions and multiple route groups round-trip independently of labels',()=>{
 const c={structuredClone,crypto}
 for(const f of ['library','workspace'])vm.runInNewContext(fs.readFileSync('src/'+f+'.js','utf8'),c)
 const base={step:5,path:['R'],topics:[],papers:[],blocked:[]}
 assert.equal(c.unpack(c.portable(base)).labelCatalog,undefined)
 let catalog=c.editLabelGroups([],'problem','Drift',['Data'])
 catalog=c.editLabelGroups(catalog,'method','Sampling',['Data','Optimization','data'])
 assert.equal(c.labelGroups(catalog,'method','sampling').length,2)
 assert.throws(()=>c.editLabelGroups(catalog,'problem','Drift',['Data','FL']))
 assert.throws(()=>c.editLabelGroups(catalog,'problem','Drift',['drift']))
 const restored=c.unpack(c.portable({...base,labelCatalog:catalog}))
 assert.equal(c.labelGroups(restored.labelCatalog,'problem','DRIFT')[0],'Data')
 assert.equal(c.editLabelGroups(catalog,'method','Sampling',[]).length,1)
 assert.throws(()=>c.unpack(c.portable({...base,labelCatalog:[{kind:'problem',name:'A',groups:[1]}]})))
})
test('advice only uses existing directions and needs abstract for method or problem',()=>{
 const c={}
 vm.runInNewContext(fs.readFileSync('src/library.js','utf8'),c)
 const raw=JSON.stringify({paths:[0,1,2,3,77],method:['Mixing','mixing'],problem:['Drift']})
 const tree=[['R','ML'],['R','已分类']]
 const result=c.importAdvice(raw,tree,false)
 assert.equal(result.paths.length,1)
 assert.equal(result.problem.length+result.method.length,0)
 assert.equal(c.importAdvice(raw,tree,true).method.length,1)
})
