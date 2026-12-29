const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const c={structuredClone,URL}
vm.runInNewContext(['library','detail','scholars','maintenance'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n'),c)
const key='10.1234/a'
const seed=()=>({papers:[{doi:key,title:'Paper',authors:['Li'],paths:[],year:'2023'}],dossiers:[{id:'name:li',notes:'keep',follow:true}]})
const record=(id='A1',org='Tsinghua University')=>({meta:{id:'W1',source:'OpenAlex',at:'2026',authors:[{name:'Li',orgs:[org],id}]},citationCount:5})
const apply=(s,d=record())=>c.updateAcademic(s,key,d)
test('author link preserves notes and follow, same check creates no history',()=>{
 const first=apply(seed()),second=apply(first)
 assert.equal(second.dossiers[0].id,'A1')
 assert.equal(second.dossiers[0].notes,'keep')
 assert.equal(second.dossiers[0].follow,true)
 assert.equal(second.academicHistory,undefined)
 assert.equal(second.papers[0].audit.changed,first.papers[0].audit.changed)
})
test('do not split protected homonyms or overwrite manual signatures',()=>{
 const s=seed();s.papers.push({...s.papers[0],doi:key+'2'})
 assert.equal(apply(s).papers[0].audit.flags[0],'Li')
 s.papers[0].identityEdits=[{index:0,raw:'Li',id:'custom'}]
 assert.equal(apply(s).papers[0].scholarMeta,undefined)
})
test('changed institution saved once, stale restore refused and restored field protected',()=>{
 const next=apply(apply(seed()),record('A1','Other'))
 assert.equal(next.academicHistory.length,1)
 const row=next.academicHistory[0]
 const restored=c.restoreAcademic(next,row)
 assert.equal(apply(restored,record('A1','Other')).papers[0].scholarMeta.authors[0].orgs[0],'Tsinghua University')
 assert.throws(()=>c.restoreAcademic(restored,row))
 assert.equal(apply(next,record('A2')).papers[0].audit.flags[0],'Li')
})
test('alias, queue, candidates, retry and disabled history',()=>{
 const s=apply(seed())
 assert.equal(c.organizationDirectory(c.scholars(s.papers),[]).get('清华大学').people.size,1)
 s.maintenance={history:false}
 assert.equal(apply(s,record('A1','B')).academicHistory,undefined)
 s.papers.push({...s.papers[0],rank:'候选',doi:key+'2'})
 assert.equal(c.maintenanceQueue(s,Date.now()).length,0)
 assert.equal(c.maintenanceQueue(s,Date.now()+8*86400000).length,1)
 s.papers[0].audit.retry=Date.now()+10*86400000
 assert.equal(c.maintenanceQueue(s,Date.now()+8*86400000).length,0)
})
test('DOI response must match, failure falls back to Crossref',async()=>{
 const p=seed().papers[0]
 await assert.rejects(c.fetchAcademicRecord(p,async()=>({doi:'wrong',message:{}})))
 const result=await c.fetchAcademicRecord(p,async()=>({message:{DOI:key,author:[{family:'Li'}]}}))
 assert.equal(result.meta.source,'Crossref')
 assert.equal(apply(seed(),{...result,title:'unrelated'}).papers[0].scholarMeta,undefined)
})

test('follow history follows the verified identity and explicit choices win',()=>{
 const s=seed()
 s.observations={'author:name:li':{log:[{at:1}]}}
 const updated=apply(s)
 assert.equal(updated.observations['author:A1'].log.length,1)
 s.watchChoices=[{id:'name:li',author:'A2'}]
 assert.equal(apply(s).papers[0].scholarMeta,undefined)
})
test('same institution ordering and a different source date do not create versions',()=>{
 const d=record()
 d.meta.authors[0].orgs.push('Other')
 const first=apply(seed(),d)
 d.meta.at='2027'
 d.meta.authors[0].orgs.reverse()
 assert.equal(apply(first,d).academicHistory,undefined)
})
test('OpenAlex lookup with exact DOI fills a missing abstract and retains affiliation',async()=>{
 const p=seed().papers[0]
 const data=await c.fetchAcademicRecord(p,async()=>({doi:key,id:'W1',title:p.title,abstract_inverted_index:{Example:[0]},authorships:[{author:{display_name:'Li',id:'A1'},institutions:[{country_code:'CN',display_name:'Example University',id:'I1'}]}]}))
 const updated=apply(seed(),data).papers[0]
 assert.equal(updated.abstract,'Example')
 assert.equal(updated.scholarMeta.authors[0].institutions[0].id,'I1')
})
