const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const c={}
for(const f of ['library','detail','research'])vm.runInNewContext(fs.readFileSync('src/'+f+'.js','utf8'),c)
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
