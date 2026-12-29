const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const c={}
for(const f of ['library','detail','research','scholars'])vm.runInNewContext(fs.readFileSync('src/'+f+'.js','utf8'),c)
const tree=[['root'],['root','Learning'],['root','Networking']]
const papers=[
 {title:'Distributed optimization',abstract:'a'.repeat(1300)+' Evidence about topology.',paths:[tree[0]],concepts:{method:['Graph mixing']},notes:'private-note'},
 {title:'Adaptive exchange',abstract:'We study message costs.',paths:[tree[0]]},
 {title:'Communication cost',paths:[tree[0]]}
]
const state={papers,suggestions:[{kind:'problem',status:'已采纳',name:'Existing?',path:tree[1]}]}
const first={ref:1,quote:'Evidence about topology.'},second={ref:2,quote:'We study message costs.'}
const question={name:'How does topology affect costs?',basis:'AI 推测',why:'compare mechanisms',target:3,evidence:[first,second]}
function check(q,field=false){return c.checkedSuggestions(JSON.stringify([q]),field,papers,tree,state)}
test('both prompts include full abstracts, routes, prior questions and only whitelisted metadata',()=>{
 for(const field of [true,false]){
  const text=c.libraryPrompt(field,tree[0],tree,papers,state.suggestions)
  const data=JSON.parse(text.split('\n').at(-1))
  assert.equal(data.papers[0].abstract,papers[0].abstract)
  assert.deepEqual(data.tree[2],[3,tree[2]])
  assert.deepEqual(data.papers[0].routes,['Graph mixing'])
  assert.ok(text.includes('Existing?')&&!text.includes('private-note'))
 }
})
test('questions require matching evidence and a valid target, speculative ones require multiple papers',()=>{
 assert.deepEqual(check(question)[0].path,tree[2])
 for(const patch of [{evidence:[first]},{evidence:[first,first]},{target:99},{name:'Existing'},{evidence:[first,{ref:2,quote:first.quote}]}])assert.equal(check({...question,...patch}).length,0)
 assert.equal(check({...question,basis:'论文明示',evidence:[first]}).length,1)
})
test('title alone may match an existing branch but cannot add a direction or question',()=>{
 const q={target:3,why:'cost',add:[],evidence:[{ref:3,quote:papers[2].title}]}
 assert.equal(check(q,true)[0].evidence[0].source,'标题')
 assert.equal(check({...q,add:['New']},true).length,0)
 assert.equal(check({...question,basis:'论文明示',evidence:q.evidence}).length,0)
 assert.equal(check({...q,add:['New'],evidence:[first]},true).length,1)
})

vm.runInNewContext(fs.readFileSync('src/assistant.js','utf8'),c)
const prior={uid:'old',title:'Graph topology',authors:['Someone'],paths:[tree[2]],abstract:'Topology reduces traffic.',notes:'secret-notes'}
const batch={field:true,current:tree[0],tree,rows:papers,excluded:new Set(),preferences:[],
 state:{papers:[...papers,prior,{...prior,uid:'pending',rank:'候选',title:'Candidate topology'}],suggestions:[]}}
const plan={papers:[{ref:1,query:'topology',method:'routing'},{ref:3,method:'invented-title-method'}]}
const proposal={target:3,add:[],why:'match topology',evidence:[first]}
function simulateImport(answers,options={},prompts=[]){
 return c.runImportReview({...batch,...options,request:async prompt=>{
  prompts.push(prompt)
  assert.ok(answers.length)
  return JSON.stringify(answers.shift())
 }})
}
test('retrieval compares confirmed papers only; approval targets the imported paper alone',async()=>{
 const before=JSON.stringify(batch.state),prompts=[]
 const result=await simulateImport([[proposal],plan,{reviews:[{id:1,keep:true,compare:'C1',quote:prior.abstract,difference:'Different topology'}]}],{},prompts)
 assert.equal(prompts.length,3)
 assert(!prompts.join('').match(/secret-notes|private-note|Candidate topology|invented-title-method/))
 const data=JSON.parse(prompts[2].split('\n').at(-1))
 assert.equal(data.comparisons.length,1)
 assert.equal(data.comparisons[0].title,prior.title)
 assert.equal(result[0].comparison.quote,prior.abstract)
 assert.equal(result[0].status,'待审')
 assert.deepEqual(Array.from(result[0].ids),[c.workId(papers[0])])
 assert.equal(JSON.stringify(batch.state),before)
})
test('unchecked or rejected proposals and invented excerpts cannot pass verification',async()=>{
 for(const reviews of [[],[{id:99,keep:true}],[{id:1,keep:false}],[{id:1,keep:'yes'}]]){
  assert.equal((await simulateImport([[proposal],plan,{reviews}])).length,0)
 }
 const [q]=await simulateImport([[proposal],plan,{reviews:[{id:1,keep:true,compare:'C1',quote:'fabricated text',difference:'wrong'}]}])
 assert.equal(q.comparison,undefined)
 assert.equal((await simulateImport([[{...proposal,evidence:[{ref:'C1',quote:prior.abstract}]}],plan,{reviews:[]}])).length,0)
 await assert.rejects(simulateImport([[proposal],plan,{}]),/复核/)
})
test('problem synthesis keeps two primary abstracts even with comparisons',async()=>{
 const [q]=await simulateImport([plan,[question],{reviews:[{id:1,keep:true}]}],{field:false})
 assert.equal(q.evidence.length,2)
 assert.equal(q.basis,'AI 推测')
 assert.equal((await simulateImport([plan,[{...question,evidence:[first]}]],{field:false})).length,0)
})
test('preference opt-in excludes paused memories, research experience and unrelated preferences',()=>{
 assert.equal(c.importPreferences(false,papers).length,0)
 c.readMemories=()=>({enabled:true,items:[{kind:'研究经历',text:'归类 secret'},{kind:'偏好',text:'按方法分类'},{kind:'偏好',text:'写作简洁'},{kind:'偏好',text:'方向命名',paused:true}]})
 assert.deepEqual(Array.from(c.importPreferences(true,papers)),['按方法分类'])
})
test('a previously accepted question cannot become a field target',()=>{
 const stateWithProblem={...state,suggestions:[{kind:'problem',status:'已采纳',path:tree[0],name:'Networking'}]}
 assert.equal(c.checkedSuggestions(JSON.stringify([proposal]),true,papers,tree,stateWithProblem).length,0)
})

test('reviewed evidence is rechecked after the document changes',()=>{
 const q=check(question)[0]
 c.checkImportApproval(q,papers.slice(0,2))
 assert.throws(()=>c.checkImportApproval(q,[papers[0],{...papers[1],abstract:'changed'}]),/已变化/)
})
test('import feedback keeps manual corrections and only directly relevant dismissals',()=>{
 const rows=[
  {kind:'field',status:'已采纳',name:'New',original:'Old',path:tree[0],ids:[]},
  {kind:'field',status:'已忽略',name:'Ignored',path:tree[0],ids:[c.workId(papers[0])]},
  {kind:'field',status:'已忽略',name:'Unrelated',path:tree[0],ids:['elsewhere']}]
 const feedback=c.importFeedback(rows,papers,tree)
 assert.equal(feedback.length,2)
 assert.equal(feedback[0].accepted,'New')
 assert.equal(feedback[1].proposed,'Ignored')
})

test('one invalid quote cannot remove another paper or supply fake evidence',()=>{
 const result=check({...proposal,evidence:[first,{ref:2,quote:'fabricated text'}]},true)
 assert.equal(result.length,2)
 assert.deepEqual(Array.from(result[0].ids),[c.workId(papers[0])])
 assert.equal(result[1].manualCheck,true)
 assert.equal(result[1].evidence.length,0)
 assert.equal(check({...proposal,add:['New'],evidence:[first,{ref:2,quote:'fabricated text'}]},true).length,1)
})
test('management folders cannot be targets',()=>{
 const folder=['root','XT已分类'],legacy=['root','自动分类/模型压缩']
 assert.equal(c.checkedSuggestions(JSON.stringify([proposal]),true,papers,[tree[0],legacy,folder],state).length,0)
})
test('deep review repairs an omitted paper using its own quote',async()=>{
 const prompts=[]
 const out=await simulateImport([[proposal],plan,{reviews:[{id:1,keep:false}],additions:[{...proposal,evidence:[second]}]}],{},prompts)
 assert.equal(out.length,1)
 assert.equal(out[0].ids[0],c.workId(papers[1]))
 assert.equal(JSON.parse(prompts[2].split('\n').at(-1)).candidates[0].ref,1)
})
test('parent-only corrections inform later classifications without exposing notes',()=>{
 const feedback=c.importFeedback([{kind:'field',originalPath:tree[1],path:tree[2],original:'X',name:'X',status:'已采纳',ids:[],notes:'secret'}],papers,tree)
 assert.equal(feedback[0].previousParent,2)
 assert.equal(feedback[0].parent,3)
 assert.ok(!JSON.stringify(feedback).includes('secret'))
})

test('unverified evidence requires explicit single approval for an existing academic path',async()=>{
 const scope={structuredClone}
 vm.runInNewContext(fs.readFileSync('src/library.js','utf8'),scope)
 const item={id:'q',kind:'field',name:'Networking',path:tree[0],manualCheck:true,status:'待审',ids:[c.workId(papers[0])]}
 scope.s={papers:[papers[0]],path:tree[0],topics:tree,suggestions:[item]}
 scope.persistLibrary=async next=>{scope.s=next}
 const verified={...item,confirmEvidence:true}
 await assert.rejects(scope.reviewSuggestions([item],'已采纳'),/逐篇/)
 await assert.rejects(scope.reviewSuggestions([verified,verified],'已采纳'),/逐篇/)
 await assert.rejects(scope.reviewSuggestions([{...verified,name:'New'}],'已采纳'),/已有/)
 await scope.reviewSuggestions([verified],'已采纳')
 assert.equal(scope.s.papers[0].paths.at(-1).at(-1),'Networking')
})
test('clear matches and explicit abstentions need only one call',async()=>{
 let calls=0
 const result=await c.classifyImportBatch({...batch,audit:{valid:0,total:0},request:async()=>{
  calls++
  return JSON.stringify([proposal,{ref:2,skip:'unrelated'}])
 }})
 assert.equal(calls,1)
 assert.equal(result.length,1)
})
test('review isolates omitted abstract and maps corrected evidence to original batch',async()=>{
 const answers=[[proposal],plan,{reviews:[],additions:[{...proposal,evidence:[{...second,ref:1}]}]}]
 const audit={valid:0,total:0}
 const result=await c.classifyImportBatch({...batch,audit,request:async prompt=>{
  if(answers.length<3)assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)).papers.map(p=>p.title),[papers[1].title])
  return JSON.stringify(answers.shift())
 }})
 assert.equal(result.length,2)
 assert.equal(result[1].evidence[0].ref,2)
 assert.equal(result[1].ids[0],c.workId(papers[1]))
 assert.match(audit.trace[2].join(),/引文匹配/)
})

test('only matching abstract excerpts can repair missing fields during review',async()=>{
 for(const valid of [false,true]){
  const audit={valid:0,total:0},prompts=[]
  const info={ref:1,problem:'traffic',method:'mixing',contribution:'analysis',quote:valid?first.quote:second.quote}
  const answers=[[proposal],{papers:[]},{reviews:[{id:1,keep:true}],profiles:[info]}]
  await simulateImport(answers,{rows:[papers[0]],audit},prompts)
  assert.equal(prompts.length,3)
  assert.deepEqual(JSON.parse(prompts[2].split('\n').at(-1)).gaps,[{ref:1,missing:['problem','method','contribution']}])
  assert.equal(audit.profiles.complete,Number(valid))
  assert.equal(audit.profiles.verified,Number(valid))
 }
})
test('duplicate labels are flagged without changing tree ids',()=>{
 const paths=[...tree,['root','Learning','learning','Edge']]
 const prompt=c.ordinaryClassificationPrompt(tree[0],paths,papers,[],state)
 const data=JSON.parse(prompt.split('\n').at(-1))
 assert.deepEqual(data.repeatedLevels,[4])
 assert.equal(data.tree[3][0],4)
 assert.equal(data.tree[3][1].at(-1),'Edge')
})
