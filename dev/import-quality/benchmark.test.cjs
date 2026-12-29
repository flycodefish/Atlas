const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const c={structuredClone,crypto}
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
vm.runInNewContext(fs.readFileSync('src/assistant.js','utf8'),c)
vm.runInNewContext(fs.readFileSync('dev/import-quality/benchmark.js','utf8'),c)
test('blind import benchmark isolates labels, measures both modes and leaves library unchanged',async()=>{
 const source={path:tree[1],topics:tree,papers:[
  {...papers[0],uid:'one',paths:[tree[1]]},
  {...papers[1],uid:'two',paths:[tree[2]]},
  {...papers[2],rank:'候选',paths:[tree[1]]}],
  suggestions:[{kind:'field',status:'已采纳',path:tree[0],name:'Networking',added:['two'],ids:['two']}]}
 const before=JSON.stringify(source),sample=c.importSample(source)
 assert.equal(sample.length,1)
 let calls=0
 const results=await c.evaluateImports(source,sample,async prompt=>{
  calls++
  const input=JSON.parse(prompt.split('\n').at(-1))
  assert.deepEqual(input.papers[0].paths,[])
  assert.deepEqual(input.papers[0].routes,[])
  assert.doesNotMatch(prompt,/private-note|Graph mixing/)
  if(calls===2)return JSON.stringify({papers:[{ref:1,query:''}]})
  if(calls===3)return JSON.stringify({reviews:[{id:1,keep:true}]})
  const target=input.tree.find(x=>x[1][1]==='Learning')[0]
  const row={target,add:[],why:'topic',evidence:[first]}
  return JSON.stringify([row,row,{...row,evidence:[second]}])
 })
 assert.equal(calls,3)
 assert.equal(results[0].duplicates,1)
 assert.equal(results[0].audit.valid,2)
 assert.equal(results[0].audit.total,3)
 assert.equal(results[1].duplicates,0)
 assert.ok(results.every(r=>r.hits[0]))
 assert.match(c.importReport('demo',sample,results),/100%/)
 await assert.rejects(c.evaluateImports(source,sample,async()=>{throw Error('offline')}),/offline/)
 assert.equal(JSON.stringify(source),before)
})

test('benchmark resumes after a deep request timeout and invalidates changed prompts',async()=>{
 const source={path:tree[0],topics:tree,papers:[{...papers[0],uid:'fixed',paths:[tree[1]]}]}
 const sample=c.importSample(source),steps=[]
 let calls=0
 const request=async()=>{
  calls++
  if(calls===2)throw Error('timeout')
  if(calls===3||calls===6)return JSON.stringify({papers:[{ref:1,query:''}]})
  if(calls===4||calls===7)return JSON.stringify({reviews:[]})
  return '[]'
 }
 await assert.rejects(c.evaluateImports(source,sample,request,steps),/按需复核.*timeout/)
 assert.equal(steps.length,1)
 await c.evaluateImports(source,sample,request,steps)
 assert.equal(calls,4)
 source.papers[0].title+=' changed'
 await c.evaluateImports(source,sample,request,steps)
 assert.equal(calls,7)
})

test('management folders cannot be benchmark labels',()=>{
 const folder=['root','XT已分类'],legacy=['root','自动分类/模型压缩']
 const data={...state,papers:[{...papers[0],paths:[folder,legacy]}]}
 assert.equal(c.importSample(data)[0].refs.length,1)
 assert.equal(c.importSample(data)[0].refs[0][1],legacy[1])
})

test('import preview and merge invariants use production functions',()=>{
 const results=c.importFixtures()
 assert.equal(results.length,5)
 assert.deepEqual(Array.from(results.filter(x=>!x[1]),x=>x[0]),[])
})
test('metadata probes transmit DOI only and cannot overwrite a record',async()=>{
 const source={papers:[{uid:'one',title:'Example',abstract:'Original',doi:'10.1234/demo',notes:'secret'}]}
 const before=JSON.stringify(source)
 const lines=await c.inspectInputs(source,[{id:'one'}],{check(){},progress(){},
  fetch:async p=>{assert.deepEqual(Object.keys(p),['doi']);return {abstract:'replacement'}},
  pdf:async()=>{throw Error('missing reader')}})
 assert.equal(JSON.stringify(source),before)
 assert.match(lines.join('\n'),/重新获取摘要 1\/1/)
 assert.match(lines.join('\n'),/读取异常 1/)
})
test('locked Zotero is not reported as failed extraction for every paper',async()=>{
 const sample=[{id:'x'},{id:'y'}],snapshot={papers:sample.map(x=>({uid:x.id,title:x.id}))}
 let attempts=0
 const lines=await c.inspectInputs(snapshot,sample,{check(){},progress(){},pdf:async()=>{attempts++;throw Error('database is locked')}})
 assert.equal(attempts,1)
 assert.match(lines.join('\n'),/数据库被占用/)
 assert.match(lines.join('\n'),/正文校验通过 无可测样本/)
})
test('two blind rounds save one local report, no production writes or model leakage',async()=>{
 const {JSDOM}=require('jsdom'),ts=require('typescript')
 const w=new JSDOM('<main></main>',{url:'https://atlas.test',runScripts:'outside-only',pretendToBeVisual:true}).window
 try{
  const read=f=>fs.readFileSync(f,'utf8')
  for(const lib of ['react','react-dom'])w.eval(read('node_modules/'+lib+'/umd/'+lib+'.production.min.js'))
  w.eval(['library','detail','assistant','research','scholars'].map(lib=>read('src/'+lib+'.js')).join('\n')+'\n'+read('dev/import-quality/benchmark.js')+'\n'+ts.transpile(read('dev/import-quality/panel.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020})+';window.Panel=ImportBenchmark')
  w.s={model:'mock',bound:'local',enabled:true,path:tree[0],topics:tree,papers:[
   {...papers[0],uid:'one',paths:[tree[1]]},
   {uid:'other',title:'Topology benchmark',abstract:'Study of topology',authors:['Lee'],paths:[tree[0]]}
  ]}
  const before=JSON.stringify(w.s),reports=new Map(),events=[]
  w.atlasChatLog=true;w.endpoint=()=>w.s.bound;w.structuredClone=structuredClone
  w.send=async(op,data)=>{assert.equal(op,'chat-log');const [id,body]=JSON.parse(data);reports.set(id,body);events.push(body)}
  let calls=0,fail=true
  w.chat=async prompt=>{
   assert.match(host.textContent,/评测进行中，已保存进度/)
   assert.doesNotMatch(host.textContent,/最终报告已保存/)
   assert.doesNotMatch(prompt,/private-note|Graph mixing|Lee/)
   const input=JSON.parse(prompt.split('\n').at(-1))
   if(calls===2&&fail){fail=false;throw Error('timeout secret-private-data')}
   calls++
   if(calls%3===2)return JSON.stringify({papers:[{ref:1,query:'topology',problem:'test',method:'test',contribution:'test',quote:first.quote}]})
   if(calls%3===0){assert.equal(input.comparisons[0].title,'Topology benchmark');return JSON.stringify({reviews:[{id:1,keep:true}]})}
   const match={target:input.tree.find(x=>x[1][1]==='Learning')[0],add:[],why:'topic',evidence:[first]}
   return JSON.stringify([match,match])
  }
  const host=w.document.querySelector('main')
  let task
  w.ReactDOM.render(w.React.createElement(w.Panel,{notify(){},mounted:{current:true},run:fn=>{task=fn()}}),host)
  host.querySelector('details').open=true
  await new Promise(r=>setTimeout(r,20))
  host.querySelector('button').click()
  await assert.rejects(task,/timeout/)
  assert.match(host.textContent,/评测中断，已保存部分进度/)
  assert.match(events.at(-1),/中断.*请求超时/)
  assert.doesNotMatch(events.at(-1),/secret-private-data/)
  host.querySelector('button').click()
  await task
  assert.equal(calls,6)
  assert.match(host.textContent,/两轮评测完成，最终报告已保存/)
  assert.equal(reports.size,1)
  assert.match(events.at(-1),/按需复核归类稳定性 1\/1/)
  assert.match(events.at(-1),/贡献齐全 1\/1/)
  assert.equal(w.localStorage.length,0)
  assert.equal(JSON.stringify(w.s),before)
 }finally{w.close()}
})
test('separate granularity, abstention and disagreement from exact matches',()=>{
 const child=[...tree[1],'Compression']
 assert.equal(c.placementVerdict([child],[tree[1]]),'父子方向')
 assert.equal(c.placementVerdict([tree[1]],[child]),'父子方向')
 assert.equal(c.placementVerdict([tree[2]],[child]),'方向分歧待核对')
 assert.equal(c.placementVerdict([], [child],['模型未找到匹配方向']),'主动拒分待核对')
 assert.equal(c.placementVerdict([child],[child]),'完整匹配')
})

test('ordinary matches share a single call and no profile step is required',async()=>{
 const source={path:tree[0],topics:tree,papers:[{...papers[0],uid:'fixed',paths:[tree[1]]}]}
 const sample=c.importSample(source)
 let calls=0
 const result=await c.evaluateImports(source,sample,async prompt=>{
  calls++
  const input=JSON.parse(prompt.split('\n').at(-1))
  return JSON.stringify([{target:input.tree.find(x=>x[1][1]==='Learning')[0],add:[],why:'topic',evidence:[first]}])
 })
 assert.equal(calls,1)
 assert.equal(result[1].calls,1)
 assert.equal(result[1].audit.reviewCount,0)
 assert.match(c.qualitySummary(sample,[result,result]).join(' '),/按需复核 0.*含初分 1 次调用/)
})
