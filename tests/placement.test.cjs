const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const path=['Research'],s={path,topics:[['Research','AI','FL'],['Research','Networks','FL']],personal:[{path:['Research','Notes'],entries:[{body:'private'}]}],papers:[],blocked:[]}
const c={s,crypto,structuredClone,send:async()=>{}}
for(const n of ['workspace','library'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
const parse=rows=>c.planLibrary(c.parseLibrary(JSON.stringify(rows)).rows,s)
;(async()=>{
 const plan=parse([{title:'Paper-A',year:2024},{title:'Paper A',doi:'https://doi.org/10.1/A',abstract:'body'},{title:'Other title',doi:'10.1/a'},{title:'Paper-A',doi:'10.1/b',year:2024}])
 assert.equal(plan.result.length,2)
 assert.equal(plan.duplicates,2)
 assert.equal(plan.possible.length,1)
 assert.equal(plan.result[0].abstract,'body')
 await c.commitImport(plan.result,path,[],'zotero')
 const more=parse([{title:'New',doi:'10.1/A'},{title:'Paper-A',year:2020}])
 assert.equal(more.matches.length,1)
 assert.equal(more.possible.length,1)
 assert.equal(more.result[1].existing,null)
 const tree=c.libraryTree(s)
 assert(!JSON.stringify(tree).includes('private'))
 const target=tree.findIndex(p=>p[1]==='AI'&&p[2]==='FL')+1

 const suggest=(list)=>c.fieldSuggestions(JSON.stringify(list),s.batches[0].refs,tree,s)
 const existing={target,add:[],refs:[1,1]}
 const child={target,add:['DFL','Topology'],refs:[2]}
 assert.throws(()=>suggest([{...existing,target:999}]))
 assert.throws(()=>suggest([{...child,refs:[3]}]))
 const qs=suggest([existing,child,existing])
 assert.equal(qs.length,2)
 assert.equal(qs[0].ids.length,1)
 assert.equal(qs[1].path.join('/'),'Research/AI/FL/DFL')
 s.suggestions=qs.map((q,id)=>({...q,id,kind:'field'}))
 assert.equal(suggest([child]).length,0)
 await c.reviewSuggestions([s.suggestions[0],{...s.suggestions[1],path:['Research','Networks','FL']}],'已采纳')
 assert.equal(s.papers[0].paths[1].join('/'),'Research/AI/FL')
 assert.equal(s.papers[1].paths[1].join('/'),'Research/Networks/FL/Topology')
 assert.equal(suggest([existing]).length,0)
 console.log('PASS hierarchy, reassignment, repeated proposals and duplicate imports')
})()
