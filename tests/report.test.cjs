const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={crypto,structuredClone}
for(const f of ['workspace','library','detail','scholars','lenses','research','concepts'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const path=['R','FL'],quote='Participants must be online.'
const [a,b,d,candidate,outside]=[1,2,3,4,5].map(i=>({title:'Study '+i,doi:'10.1/'+i,year:2019+i,authors:['Lee'],paths:[path,[...path,'Sub']],abstract:quote+' '+i,rank:'相关'}))
candidate.rank='候选'
outside.paths=[['R','CV']]
d.abstract=''
b.concepts={problem:['Q'],method:['M']}
const s=c.ensureIds({path,step:5,topics:[],blocked:[],papers:[a,b,d,candidate,outside]})
a.analysis={model:'test',key:c.paperKey(a),at:'today',fields:[
 {label:'关键假设',status:'已采纳',basis:'作者明示',text:'Online',quote},
 {label:'主要局限',status:'已忽略',basis:'AI 推断',reason:'reason',text:'hidden',quote},
 {label:'核心思想',status:'待审',text:'pending',quote},
 {label:'研究问题',status:'已采纳',text:'Q',quote}]}
const entry={id:'id',kind:'待解问题',title:'Test',body:'draft',next:'verify',stage:'待验证',created:'today',updated:'today',opportunityRef:'saved',refs:[a._id,b._id],questionEvidence:[a,b].map(p=>({id:p._id,stamp:c.paperKey(p),quote}))}
s.personal=[{path,level:1,entries:[entry]}]
const report=(state=s)=>c.directionReport(state,path,[...state.papers,state.papers[0]])
const r=report()
assert.deepEqual([r.papers.length,r.abstracts.length,r.analyzed.length,r.cited.length],[3,2,1,2])
assert.equal(r.index.problem[0].node.papers.size,2)
assert.equal(r.bounds.length,1)
assert.equal(r.findings.length,0)
assert.equal(r.questions.length,1)
const copy=c.unpack(c.portable(s))
assert.equal(report(copy).questions.length,1)
assert.equal(report(copy).bounds.length,1)
assert.equal(c.directionReport(s,path,[a]).questions.length,0)
assert.equal(c.directionReport(s,path,[]).cited.length,0)
copy.papers.shift()
assert.equal(report(copy).questions.length,0)
assert.equal(report(copy).bounds.length,0)
b.versionDois=[a.doi]
assert.equal(report().questions.length,0)
delete b.versionDois
entry.stage='已验证'
assert.equal(report().questions.length,0)
entry.stage='待验证'
a.abstract+=' updated'
const changed=report()
assert.equal(changed.outdated.length,1)
assert.equal(changed.bounds.length+changed.questions.length+changed.analyzed.length,0)
assert.equal(changed.index.problem[0].node.papers.size,1)
assert.equal(changed.excluded,1)
console.log('PASS report scope, evidence, approval, stale data and restore')
