
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
function setup(){
 const root=['R'],a=['R','自动分类/边缘计算'],b=['R','边缘计算']
 const s={path:a,topics:[a,b,['R','XT已分类']],step:5,blocked:[],
  papers:[{doi:'10.2/a',authors:[],title:'An edge computing paper',abstract:'Edge computing data collection',rank:'核心',paths:[a]}],
  personal:[{path:a,entries:[{kind:'笔记',title:'retained'}],level:1}],
  batches:[{path:a,refs:['10.2/a'],name:'batch'}],suggestions:[{kind:'problem',path:a,name:'why',status:'已采纳',ids:['10.2/a']}]}
 const data=new Map()
 const c={s,crypto,structuredClone,send:async()=>{},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}}
 for(const f of ['workspace','detail','library'])vm.runInNewContext(fs.readFileSync('src/'+f+'.js','utf8'),c)
 c.snapshotData(s)
 return {s,c,root,a,b,data}
}
test('organizer preview is isolated, commits once and restores linked records',async()=>{
 const {s,c,a,b}=setup(),before=c.mapSnapshot(s)
 const items=c.mapAudit(s).filter(x=>x.from[1]===a[1])
 assert.equal(items.length,1)
 const preview=c.organizeMap(s,items)
 assert.equal(c.mapSnapshot(s),before)
 for(const x of [preview.personal[0],preview.batches[0],preview.suggestions[0]])assert.deepEqual([...x.path],b)
 assert.equal(preview.personal[0].entries[0].title,'retained')
 let saves=0
 c.send=async()=>{saves++}
 await c.commitMap({kind:'organize',items,expected:before})
 assert.equal(saves,1)
 assert.equal(s.path[1],b[1])
 await c.commitMap({kind:'restoreMap'})
 assert.equal(c.mapSnapshot(s),before)
 await assert.rejects(c.commitMap({kind:'restoreMap'}))
})
test('conflicts, stale preview and failed writes leave original backup intact',async()=>{
 const {s,c,a,b,data}=setup(),expected=c.mapSnapshot(s)
 assert.throws(()=>c.organizeMap(s,[{from:a,to:b},{from:b,to:a}]))
 const op={kind:'organize',items:[{from:a,to:b}],expected}
 await assert.rejects(c.commitMap({...op,expected:'stale'}))
 data.set('atlas.map.restore','old')
 c.send=async()=>{throw Error('disk')}
 await assert.rejects(c.commitMap(op),/disk/)
 assert.equal(data.get('atlas.map.restore'),'old')
 assert.equal(c.mapSnapshot(s),expected)
})
test('AI review rejects invented evidence and invalid targets',async()=>{
 const {s,c,a,b}=setup()
 const row={ref:1,level:'无关',from:1,target:2,add:[],why:'topic',quote:'Edge computing'}
 const group=c.mapReviewGroups(s)[0]
 const items=await c.reviewMapGroup(group,[a,b],async prompt=>{
  assert.doesNotMatch(prompt,/retained/)
  return JSON.stringify([{...row,quote:'invented text'},{...row,target:50},row])
 })
 assert.equal(items.length,1)
 assert.equal(c.organizeMap(s,items).papers[0].paths[0][1],b[1])
})

test('draft combines folder and paper edits without modifying the original',()=>{
 const {s,c,a,b}=setup()
 const to=['R','Privacy']
 const next=c.organizeMap(s,[{from:a,to:b},{id:s.papers[0].doi,from:a,to}])
 assert.equal(next.papers[0].paths[0][1],'Privacy')
 assert.equal(next.personal[0].path[1],b[1])
 assert.equal(s.papers[0].paths[0][1],a[1])
 assert.equal(c.mapBranchRows(next)[0].papers.length,1)
})

test('branch scope restricts sources, permits global destinations and keeps unrelated memberships',async()=>{
 const {s,c,a,b}=setup()
 const sub=[...a,'nested'],other=['R','Other']
 s.papers[0].paths=[sub,other]
 s.papers.push({uid:'outside',title:'Unrelated paper',paths:[b]},{uid:'candidate',rank:'候选',title:'Candidate',paths:[a]})
 const groups=c.mapReviewGroups(s,a)
 assert.equal(groups.flat().length,1)
 const row={ref:1,action:'move',level:'无关',from:2,target:3,quote:'Edge computing',why:'topic',add:[]}
 const items=await c.reviewMapGroup(groups[0],[a,sub,b,other],async prompt=>{
  assert.doesNotMatch(prompt,/Unrelated paper|Candidate/)
  assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)).papers[0].allowedFrom,[2])
  return JSON.stringify([{...row,ref:0},{...row,from:4},{...row,add:['New']},row])
 },true)
 assert.equal(items.length,1)
 const next=c.organizeMap(s,items,a)
 assert.deepEqual(structuredClone(next.papers[0].paths),[other,b])
 assert.deepEqual(next.papers.slice(1),s.papers.slice(1))
 assert.throws(()=>c.organizeMap(s,[{from:a,to:b}],a))
 assert.throws(()=>c.organizeMap(s,[{from:other,id:'10.2/a',to:b}],a))
 assert.throws(()=>c.organizeMap(s,[{from:sub,id:'10.2/a',to:['R','new']}],a))
})

test('agent searches only scoped papers, removes one redundant link, records every decision',async()=>{
 const {s,c,a,b}=setup()
 s.papers[0].paths.push(b)
 s.papers.push({uid:'private',title:'private outside',paths:[b],abstract:'Edge computing'},
  {uid:'other',title:'Another work',paths:[a]})
 s.mapDefinitions=[{path:a,text:'primary task only'}]
 const group=c.mapReviewGroups(s,a)[0],trace=[],audit=[]
 let calls=0
 const items=await c.reviewMapGroup(group,[a,b],async prompt=>{
  assert.ok(!prompt.includes('private outside'))
  assert.ok(prompt.includes('primary task only'))
  if(!calls++)return JSON.stringify({tools:[{tool:'search',query:'Edge'},{tool:'save'}]})
  return JSON.stringify([{ref:1,from:1,target:2,action:'remove',level:'无关',quote:'Edge computing',why:'secondary method'}])
 },true,{state:s,trace,audit})
 assert.equal(calls,2)
 assert.equal(trace.length,1)
 assert.equal(audit[1].action,'未判断')
 assert.equal(audit[0].action,'移除归属')
 const next=c.organizeMap(s,items,a)
 assert.deepEqual(next.papers[0].paths,[b])
 assert.deepEqual(next.papers.slice(1),s.papers.slice(1))
 assert.equal(s.papers[0].paths.length,2)
 s.papers[0].abstract='Changed'
 assert.throws(()=>c.organizeMap(s,items,a),/摘要/)
 s.papers[0].paths=[a]
 assert.throws(()=>c.organizeMap(s,items,a),/保留/)
})
test('add keeps original, keep needs no edits, malformed tool calls cannot write',async()=>{
 const {s,c,a,b}=setup(),audit=[]
 s.papers.push({uid:'q',title:'Another',paths:[a]})
 const group=c.mapReviewGroups(s,a)[0]
 const items=await c.reviewMapGroup(group,[a,b],async()=>JSON.stringify([
  {level:'重要关联',from:1,target:2,ref:1,why:'cross-domain',quote:'Edge computing'},
  {action:'keep',ref:2,why:'relevant'}]),true,{audit})
 assert.equal(c.organizeMap(s,items,a).papers[0].paths.length,2)
 assert.equal(audit[1].action,'保留')
 await assert.rejects(c.reviewMapGroup(group,[a,b],async()=>'{"tools":[{"tool":"save"}]}'),/工具/)
})
test('definitions survive export, follow rename, support undo and inform import',async()=>{
 const {s,c,a,b}=setup()
 s.personal=[];s.suggestions=[];s.batches=[]
 await c.commitMap({kind:'definition',from:a,text:'primary task only'})
 assert.equal(c.unpack(c.portable(s)).mapDefinitions[0].text,'primary task only')
 assert.match(c.ordinaryClassificationPrompt(a,[a,b],s.papers,[],s),/primary task only/)
 await c.commitMap({kind:'rename',from:a,to:['R','Renamed']})
 assert.equal(s.mapDefinitions[0].path[1],'Renamed')
 await c.commitMap({kind:'undo'})
 assert.equal(s.mapDefinitions[0].path[1],a[1])
})

test('primary classification retains secondary memberships and definition is restored atomically',async()=>{
 const {s,c,a,b}=setup()
 s.papers[0].paths.push(b)
 const before=c.mapSnapshot(s),groups=c.mapReviewGroups(s,a)
 const def=await c.draftMapDefinition(a,groups,async prompt=>{
  assert.doesNotMatch(prompt,/retained/)
  return 'Core contributions only'
 })
 const items=await c.reviewMapGroup(groups[0],[a,b],async()=>JSON.stringify([
  {ref:1,level:'主要方向',from:1,target:1,quote:'Edge computing',why:'Main contribution'}
 ]))
 assert.equal(items[0].action,'primary')
 await c.commitMap({kind:'organize',scope:a,expected:before,items,definitions:[def]})
 assert.equal(s.papers[0].paths.length,2)
 assert.equal(s.papers[0].primaryPath[1],a[1])
 assert.equal(s.mapDefinitions[0].text,def.text)
 await c.commitMap({kind:'restoreMap'})
 assert.equal(c.mapSnapshot(s),before)
})
test('compare related decisions across batches, do not auto change either decision',async()=>{
 const {c,a,b}=setup()
 const groups=[[{id:'1',title:'Cross-lingual chain-of-thought reasoning',paths:[a,b],abstract:'Reasoning'}],
 [{id:'2',title:'Multilingual CoT reasoning in language models',paths:[a],abstract:'A study'}]]
 const audit=[{id:'1',action:'移除归属'},{id:'2',action:'保留'}]
 const items=[{id:'1',action:'remove',from:a,to:b}]
 const reviews=await c.checkMapConsistency(groups,audit,items,[],async prompt=>{
  assert.match(prompt,/Multilingual CoT/)
  assert.ok(!prompt.includes('移除归属'))
  assert.ok(!prompt.includes('remove'))
  assert.ok(!prompt.includes('target'))
  return JSON.stringify([{index:1,level:'弱关联',why:'same task'}])
 })
 assert.equal(reviews[0].decision,'建议保留')
 assert.equal(items[0].action,'remove')
 groups[1][0].title='Completely unrelated application'
 assert.equal(c.mapConflicts(groups,audit,items).length,0)
})

test('topic definition ignores workspace and sample-specific exclusions',async()=>{
 const {c}=setup()
 const result=await c.draftMapDefinition(['WrongRoot','逻辑推理'],[[{title:'PAL: Program-aided Language Models'},{title:'Chain-of-Thought Prompting'}]],async prompt=>{
  assert.ok(!prompt.includes('WrongRoot'))
  return '研究推理方法。排除 PAL。CoT 不属于该方向。'
 })
 assert.equal(result.text,'研究推理方法。')
})
test('cross-batch primary assignments and removals get independent evidence checks',async()=>{
 const {c}=setup(),from=['WrongRoot','逻辑推理'],to=['WrongRoot','大模型']
 const groups=['Multilingual reasoning chains','Cross-lingual reasoning methods'].map((title,id)=>[{title,id:String(id),paths:[from],abstract:''}])
 const audit=groups.flat().map(p=>({id:p.id,action:'主方向'}))
 const items=audit.map(x=>({id:x.id,from,to:from,action:'primary'}))
 assert.equal(c.mapConflicts(groups,audit,items).length,0)
 items[1].to=to
 assert.ok(c.mapConflicts(groups,audit,items).length)
 items[1].action='remove'
 const out=await c.checkMapConsistency(groups,audit,items,[],async prompt=>{
  assert.ok(!prompt.includes('WrongRoot'))
  assert.match(prompt,/evidence excerpt/)
  return '[{"index":1,"level":"主要方向","why":"直接贡献"}]'
 },async ids=>ids.map(key=>({key,sections:[{source:'PDF',heading:'Methods',text:'evidence excerpt'}]})))
 assert.equal(out[0].id,'1')
 assert.equal(out[0].reading[0],'PDF · Methods')
 assert.equal(out[0].decision,'建议保留')
})

test('retain weak and important links, repair only invalid citations in one call',async()=>{
 const {c,s,a,b}=setup()
 const group=['弱关联','重要关联','无关','无关'].map((level,i)=>({id:String(i),title:'Paper '+i,abstract:'Evidence for study '+i,paths:[a,b]}))
 const audit=[],trace=[]
 let calls=0
 const rows=await c.reviewMapGroup(group,[a,b],async prompt=>{
  if(++calls===1)return JSON.stringify(group.map((p,i)=>({ref:i+1,action:'remove',from:1,target:2,
   level:['弱关联','重要关联','无关','无关'][i],quote:i<2?p.abstract:'invented',why:'topic'})))
  assert.doesNotMatch(prompt,/Evidence for study 0/)
  return JSON.stringify([{ref:3,quote:'Evidence for study 2'},{ref:4,quote:'Evidence for study 2'}])
 },true,{audit,trace,state:s})
 assert.equal(calls,2)
 assert.equal(rows.length,1)
 assert.equal(rows[0].id,'2')
 assert.equal(audit[0].action,'保留')
 assert.equal(audit[1].action,'保留')
 assert.equal(audit[3].action,'未判断')
 assert.equal(trace.length,1)
})
test('an independent assessment cannot confirm an unsupported removal',async()=>{
 const {c,a,b}=setup()
 const groups=[['A','B'].map(id=>({id,title:'Shared reasoning method '+id,abstract:'test',paths:[a,b]}))]
 const items=[{id:'A',from:a,to:b,action:'remove',level:'无关'}]
 const audit=[{id:'A',why:'secret rationale'},{id:'B',action:'保留',level:'重要关联'}]
 const out=await c.checkMapConsistency(groups,audit,items,[],async prompt=>{
  assert.doesNotMatch(prompt,/secret rationale|移除归属/)
  return JSON.stringify([{index:1,level:'无关',why:'应用'},{index:2,level:'无关',why:'应用'}])
 })
 assert.equal(out[0].decision,'待核对')
})

test('retained papers and isolated removals receive blind review with priority for instability',async()=>{
 const {c,a,b}=setup()
 const group=Array.from({length:10},(_,i)=>({id:String(i),title:'Paper '+i,abstract:'Study',paths:[a,b]}))
 const audit=group.map(p=>({...p,from:a,level:'主要方向',action:'保留',why:'private verdict'}))
 audit[0].action='移除归属'
 const reviews=await c.checkMapConsistency([group],audit,[{id:'0',action:'remove',from:a,to:b,level:'无关'}],[],async prompt=>{
  assert.doesNotMatch(prompt,/private verdict/)
  const {input}=JSON.parse(prompt.split('\n').at(-1))
  return JSON.stringify(input.map(x=>({index:x.index,level:'弱关联',why:'transferable method'})))
 },null,['9'])
 assert.equal(reviews.length,7)
 assert.ok(reviews.find(r=>r.id==='9').kept)
 assert.equal(reviews.find(r=>r.id==='0').decision,'建议保留')
 assert.equal(reviews.find(r=>r.id==='9').decision,'待核对')
})
test('quality report distinguishes incomplete results and changed targets from stability',()=>{
 const {c,a,b}=setup()
 const rows=['A','B','C'].map(id=>({id,title:id,from:a,target:a,level:'主要方向',action:'标注主方向'}))
 const repeat=[rows[0],{...rows[1],target:b}]
 const stats=c.mapComparison(rows,repeat)
 assert.equal(stats.compared,2)
 assert.equal(stats.levels,2)
 assert.equal(stats.operations,1)
 assert.equal(stats.changed.join(),'B')
 assert.equal(stats.unknown.join(),'C')
 const lines=c.mapQuality([rows],rows,[],repeat,rows).join('\n')
 assert.match(lines,/一致 1\/2 · 无法比较 1/)
 assert.match(lines,/一致 3\/3/)
})

test('same academic judgment gives identical operations regardless of model action',()=>{
 const {c,a,b}=setup()
 const paper={allowedFrom:[1],paths:[1,2],abstract:'Evidence found'}
 const decide=(level,action)=>c.mapDecision(paper,{from:1,target:2,level,action},[a,b]).action
 for(const action of ['keep','remove','primary','move',undefined]){
  assert.equal(decide('主要方向',action),'primary')
  assert.equal(decide('重要关联',action),'keep')
  assert.equal(decide('弱关联',action),'keep')
  assert.equal(decide('无关',action),'remove')
 }
 paper.primary=1
 assert.equal(decide('无关','remove'),'keep')
 paper.primary=2
 assert.equal(decide('主要方向','primary'),'keep')
})
test('evidence-checked analysis is reused across map and import and expires on edits',async()=>{
 const {c,s}=setup()
 let calls=0
 const run=()=>c.mapProfiles(c.mapReviewGroups(s)[0],s,async()=>{
  calls++
  return JSON.stringify({papers:[{ref:1,method:'routing',quote:'Edge computing'}]})
 },[])
 await run()
 assert.equal((await run())[0].method,'routing')
 assert.equal(calls,1)
 assert.equal(c.classificationInput(s.papers)[0].profile.method,'routing')
 assert.equal(c.cachedProfile({...s.papers[0],profileCache:false}),undefined)
 s.papers[0].abstract='Completely different evidence'
 assert.equal(c.cachedProfile(s.papers[0]),undefined)
 await run()
 assert.equal(calls,2)
 assert.equal(c.cachedProfile(s.papers[0]),undefined)
})
