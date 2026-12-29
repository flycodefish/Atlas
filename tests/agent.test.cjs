const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const c = {}
for (const file of ['library','detail','scholars','assistant','memory','agent','openPaper']) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','src',file+'.js'),'utf8'), c)
}

const papers = Array.from({length:7}, (_,i) => ({
  title:'Paper number '+i, year:2000+i, authors:['A'], notes:'PRIVATE',
  paths:[[i ? 'Other' : '拓扑']], abstract:i ? 'Initial evidence' : 'Ring topology'
}))
const sources = c.assistantSources(papers,'Initial')
function run(actions, prompts=[], scope=papers) {
  return c.runResearchAgent({
    papers:scope, scope:'local', question:'Initial', history:[], sources,
    request:async prompt => {
      prompts.push(prompt)
      assert.ok(actions.length)
      return JSON.stringify(actions.shift())
    }
  })
}
const answer = quote => ({items:[{text:'analysis',id:1,quote}]})
for (const [tool,query] of [['search','topology'],['direction','拓扑']]) {
  test(tool+' expands local candidates and remaps final evidence IDs',async () => {
    const prompts = []
    const result = await run([{tool,query},{tool:'read',ids:[7]},answer('Ring topology')],prompts)
    assert.equal(result.items[0].title,'Paper number 0')
    assert.equal(prompts.length,3)
    assert.ok(!prompts.join('').includes('PRIVATE'))
    assert.ok(!prompts[0].includes('Paper number 0'))
    assert.ok(!prompts[1].includes('Ring topology'))
    assert.ok(!prompts[2].includes('Initial evidence'))
  })
}
test('scope excludes other papers and empty selection stops',async () => {
  const prompts=[]
  await assert.rejects(run([{tool:'direction',query:'拓扑'},{tool:'read',ids:[]}],prompts,papers.slice(1)),/未找到/)
  assert.ok(!prompts.join('').includes('Paper number 0'))
  assert.equal(prompts.length,2)
})
test('unknown tools, invalid IDs and repeated lookups fall back within budget',async () => {
  const lookup={tool:'search',query:'topology'}
  for(const steps of [[{tool:'delete'}],[{tool:'read',ids:[99]}],[lookup,lookup]]) {
    const prompts=[]
    const result=await run([...steps,answer('Initial evidence')],prompts)
    assert.match(result.trace.join(''),/初选/)
    assert.ok(prompts.length<=3)
  }
})
test('rejects fabricated quotes',async () => {
  await assert.rejects(run([{tool:'read',ids:[1]},answer('Invented evidence')]),/引文/)
})

test('three different lookups, selection and answer stay within five calls',async () => {
  const prompts=[]
  await run(['first','second','topology'].map(query=>({tool:'search',query})).concat([
    {tool:'read',ids:[7]},answer('Ring topology')
  ]),prompts)
  assert.equal(prompts.length,5)
})

test('streams only answer text and retains complete JSON for citation checks',()=>{
  const frames=[]
  const stream=c.createAssistantStream(text=>frames.push(text))
  const raw=JSON.stringify(answer('Initial evidence'))
  stream.accept(JSON.stringify({choices:[{delta:{reasoning_content:'hidden'}}]}))
  for(const content of raw)stream.accept(JSON.stringify({choices:[{delta:{content}}]}))
  assert.ok(frames.includes('anal'))
  assert.equal(frames.at(-1),'analysis')
  assert.equal(stream.finish().choices[0].message.content,raw)
  stream.accept('invalid')
  assert.throws(()=>stream.finish())
})

test('history navigation starts empty, restores blank and protects manual edits',()=>{
  const room={inputs:['first','second'],draft:''}
  for(const [key,value] of [['Up','second'],['Up','first'],['Down','second'],['Down','']]){
    assert.ok(c.recallAssistantInput(room,'Arrow'+key))
    assert.equal(room.draft,value)
  }
  room.cursor=null
  room.draft='edited'
  assert.equal(c.recallAssistantInput(room,'ArrowUp'),false)
  assert.equal(room.draft,'edited')
})
test('Chinese DFL and topology questions rank English matches ahead of recent VFL',()=>{
  const library=Array.from({length:9},(_,i)=>({title:'Vertical Federated Learning '+i,authors:[],abstract:'Image benchmarks',year:2026}))
  library.push({title:'D-Cliques: Compensating for Data Heterogeneity with Topology in Decentralized Federated Learning',authors:[],abstract:'Grouping nodes. Reduces gradient bias.',year:2022})
  for(const q of ['本地文献库中关于去中心化联邦学习的论文','改变网络拓扑结构来缓解数据异构问题','去中心化联邦学习有哪些主要技术路线']){
    const rows=c.assistantSources(library,q)
    assert.match(rows[0].title,/D-Cliques/)
    assert.ok(c.researchAnswerPrompt('scope',q,[],rows).includes('"S2":"Reduces gradient bias."'))
    const data=JSON.stringify({items:[{text:'有效',id:1,passage:'S2'},{text:'错引',id:2,passage:'S2'},{text:'伪造',id:1,passage:'constructor'}]})
    const result=c.readAssistant(data,rows)
    assert.equal(result.items[0].quote,'Reduces gradient bias.')
    assert.equal(result.skipped,2)
  }
})

for(const [question,limit] of [['去中心化联邦学习有哪些技术路线',18],['比较不同拓扑',12],['查找相关工作',10]]){
 test('expanded search and multi-paper support: '+question,async()=>{
  const library=Array.from({length:30},(_,i)=>({
   title:(i<12?'Decentralized topology':'Caching')+' study '+i,year:2020,authors:[],
   abstract:'Evidence '+i+'. '+ 'local data '.repeat(200),notes:'PRIVATE'
  }))
  const prompts=[]
  const replies=[
   {queries:['Caching','topology','Caching']},
   {tool:'read',ids:Array.from({length:limit},(_,i)=>i+1)},
   {items:[{heading:'结论',text:'comparison',refs:[{id:1,passage:'S1'},{id:limit,passage:'S1'}]},
    {text:'bad',refs:[{id:1,passage:'S1'},{id:2,passage:'S99'}]}]}
  ]
  const result=await c.runResearchAgent({papers:library,question,scope:'local',history:[],
   sources:c.assistantSources(library,question),request:async p=>{prompts.push(p);return JSON.stringify(replies.shift())}})
  assert.equal(prompts.length,3)
  assert.ok(prompts[1].includes('Caching study'))
  assert.ok(!prompts.join('').includes('PRIVATE'))
  assert.equal(result.items[0].refs.length,2)
  assert.notEqual(result.items[0].refs[0].key,result.items[0].refs[1].key)
  assert.equal(result.skipped,1)
  assert.ok(result.trace.join('').includes('查阅 '+limit+' 篇'))
 })
}

test('inline citations use one link per paper without removing evidence',()=>{
 const refs=['b','a','a','a'].map((key,i)=>({key,quote:String(i)}))
 const links=c.assistantCitations({refs},['a','b','c'])
 assert.equal(links.map(r=>r.key).join(','),'a,b')
 assert.equal(refs.length,4)
 assert.equal(c.assistantCitations(refs[0],['b']).length,1)
})
test('only scoped question titles and approved research labels enter the index',()=>{
 const p={...papers[0],_id:'local',tags:['技术路线:拓扑分组']}
 const index=c.researchIndex([p],{
  suggestions:[{status:'待审',ids:[c.workId(p)],name:'PRIVATE'}],
  personal:[{entries:[{kind:'待解问题',title:'通信问题',refs:['local'],body:'PRIVATE'},
   {kind:'研究笔记',title:'PRIVATE',refs:['local']},{kind:'待解问题',title:'PRIVATE',refs:['other']}]}]
 })
 const text=JSON.stringify([...index.values()])
 assert.match(text,/通信问题/)
 assert.match(text,/拓扑分组/)
 assert.ok(!text.includes('PRIVATE'))
})

test('DOI enrichment validates identity, reuses saved data and protects edits',async()=>{
 const ctx={setTimeout,clearTimeout}
 for(const file of ['library','detail','agent'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','src',file+'.js'),'utf8'),ctx)
 const state={papers:Array.from({length:6},(_,i)=>({title:'p'+i,doi:'10.1000/'+i,rank:i===5?'候选':'核心'}))}
 const rows=state.papers.map(p=>({key:p.doi,abstract:''}))
 const calls=[]
 ctx.academic=async url=>{
  calls.push(url)
  const i=url.slice(-1)
  if(i==='1')state.papers[1].abstract='manual'
  return {message:{DOI:'10.1000/'+(i==='2'?'wrong':i),abstract:'Found '+i}}
 }
 ctx.persistLibrary=async next=>Object.assign(state,next)
 const load=()=>ctx.supplementResearchSources(rows,state,()=>true,()=>{},[])
 const first=await load()
 assert.equal(first[0].abstract,'Found 0')
 assert.equal(first[1].abstract,'manual')
 assert.equal(first[2].abstract,'')
 assert.equal(first[4].abstract,'')
 assert.equal(first[5].abstract,'')
 const n=calls.length
 const second=await load()
 assert.equal(second[4].abstract,'Found 4')
 assert.equal(calls.length,n+1)
 assert.equal(second[5].abstract,'')
 assert.equal(state.papers[0].abstractSource,'Crossref')
})

test('research follow-up uses scoped problem titles, requests counterexamples and preserves evidence',async()=>{
 const paper={...papers[0],_id:'one',tags:['技术路线:分组调度']}
 const state={papers:[paper],personal:[{entries:[
  {kind:'待解问题',title:'如何减少调度偏差？',refs:['one'],body:'PRIVATE'},
  {kind:'待解问题',title:'OUTSIDE',refs:['other']}
 ]}]}
 const history=[{question:'拓扑优化',items:[{key:c.workId(paper),text:'已讨论分组'}]}]
 const prompts=[]
 const replies=[{queries:['topology']},{tool:'read',ids:[1]},
   {items:[{heading:'待验证假设',text:'研究建议',refs:[{id:1,passage:'S1'}]}]}]
 const result=await c.runResearchAgent({question:'下一步优先验证什么？',scope:'拓扑',papers:[paper],state,history,
  sources:c.assistantSources([paper],'拓扑'),request:async prompt=>{prompts.push(prompt);return JSON.stringify(replies.shift())}})
 assert.match(prompts[0],/如何减少调度偏差/)
 assert.match(prompts[0],/分组调度/)
 assert.match(prompts[1],/否定建议/)
 assert.match(prompts[2],/什么结果会否定假设/)
 assert.doesNotMatch(prompts.join(''),/PRIVATE|OUTSIDE/)
 assert.equal(result.items[0].quote,'Ring topology')
})

test('concepts work without papers, local and offline requests remain scoped',async()=>{
 assert.equal(c.assistantRoute('Transformer 中的注意力机制为什么有效？'),'general')
 assert.equal(c.assistantRoute('帮我解释梯度偏差的产生原因。'),'general')
 assert.equal(c.assistantRoute('D-Cliques 的核心思想是什么？'),'local')
 assert.equal(c.assistantRoute('请联网查最新论文'),'web')
 assert.equal(c.assistantRoute('只查本地文献库中的最新论文',true),'local')
 assert.equal(c.assistantRoute('不要联网，什么是梯度？',true),'general')
 assert.equal(c.assistantRoute('最新模型发布'),'fresh')
 const result=await c.generalAnswer('什么是梯度？',[],[],async()=>JSON.stringify({items:[{text:'解释',url:'fake'}]}))
 assert.equal(result.items[0].refs.length,0)
 assert.equal(result.items[0].url,undefined)
})
test('web uses only the query, actual result links and verified quotes',async()=>{
 const ctx={window:{},modelResponse:async(base,op,value,saved)=>{
  assert.equal(base,'https://api.deepseek.com/v1')
  assert.equal(op,'assistant-search')
  assert.equal(saved,true)
  assert.equal(value,'查新闻')
  return [{title:'report',summary:'Actual verified snippet',url:'https://example.org/'}]},
  trialResults:r=>r}
 for(const f of ['assistant','memory','agent'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','src',f+'.js'),'utf8'),ctx)
 const result=await ctx.onlineAnswer('查新闻',async()=>JSON.stringify({items:[{text:'answer',id:1,passage:'S1',url:'fake'}]}),()=>{},'https://api.deepseek.com/v1')
 assert.equal(result.items[0].url,'https://example.org/')
 assert.equal(result.items[0].quote,'Actual verified snippet')
})

test('assistant search rejects unrelated API hosts and excludes stale or undated results',async()=>{
 const ctx={window:{},trialResults:r=>r,modelResponse:async(base,op,q)=>{
  assert.match(q,/after:/)
  return [0,Date.now()-100*86400000].map(date=>({date,summary:'old text'}))
 }}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','src','agent.js'),'utf8'),ctx)
 await assert.rejects(ctx.onlineAnswer('最近的工作',null,()=>{},'https://api.deepseek.com.example.org'),/官方接口/)
 await assert.rejects(ctx.onlineAnswer('最近的工作',null,()=>{},'https://api.deepseek.com'),/30 天/)
 assert.equal(ctx.assistantWebQuery('过去 2 周',Date.now()).days,14)
})

test('Chinese time window, topic continuity and scoped web comparison',()=>{
 const a=c.assistantWebQuery('最近三个月 arXiv 上',Date.now())
 assert.equal(a.days,90)
 assert.match(a.query,/site:arxiv.org/)
 const start=c.assistantFollowup('什么是客户端漂移？从数学角度解释它产生的原因。')
 const local=c.assistantFollowup('我的本地文献库中有哪些工作涉及这个问题？',start)
 assert.match(c.assistantFollowup('联网查一下最近有没有针对这个问题的新方法。',local).query,/client drift/)
 assert.equal(c.assistantFollowup('这个问题',{...local,personal:true}).query,'这个问题')
 const q='将刚才找到的新方法和我本地已有的工作进行比较'
 assert.equal(c.assistantFollowup(q,local).web.length,0)
 assert.equal(c.assistantFollowup(q,{route:'web',webSources:[{}]}).web.length,1)
})

test('drift follow-up rejects unrelated snippets and one-sided comparisons',async()=>{
 const ctx={window:{},trialResults:r=>r,modelResponse:async(_,op,q)=>{
  assert.match(q,/federated learning "client drift" after:/)
  return [{title:'FlexID',summary:'Enzyme design',date:Date.now(),url:'https://example.org/'}]
 }}
 for(const f of ['assistant','memory','agent'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','src',f+'.js'),'utf8'),ctx)
 const first=ctx.assistantFollowup('什么是客户端漂移？请从数学角度推导其产生原因，使用 LaTeX 公式。')
 const local=ctx.assistantFollowup('我的本地文献库中有哪些工作涉及这个问题？',{...first,personal:true,publicTopic:true})
 const web=ctx.assistantFollowup('联网查一下最近三个月有没有针对这个问题的新方法。',local)
 await assert.rejects(ctx.onlineAnswer(web.query,null,()=>{},'https://api.deepseek.com'),/客户端漂移/)
 assert.equal(ctx.driftEvidence('Federated learning with model compression'),false)
 assert.equal(ctx.driftEvidence('Reducing client drift'),true)
 assert.throws(()=>ctx.answerWithWeb({items:[{key:'local'}]},[{key:'web:x'}]),/双来源/)
})

test('web follows a library question across an older topic-less turn',()=>{
 const turns=['什么是客户端漂移？','它和梯度偏差有什么区别？','我的本地文献库中有哪些工作涉及上述问题？'].map(question=>({question}))
 const ask=()=>c.assistantFollowup('联网查找最近三个月针对这一问题的新方法。',c.conversationAnchor(turns))
 assert.match(ask().query,/client drift/)
 turns.unshift({question:'私人内容'})
 turns[2].personal=true
 assert.ok(ask().unresolved)
 turns.push({question:'我准备研究去中心化联邦学习中的数据异构问题。'},{question:'哪些工作涉及上述问题？'})
 assert.match(ask().query,/数据异构/)
})

function decide(question,proposal,opts={}){
 return c.planAssistantTurn({question,history:[],route:c.assistantRoute(question),agent:true,hasMemory:true,
  request:async()=>JSON.stringify(proposal),...opts})
}
test('planning respects local-only, web opt-in and memory boundaries',async()=>{
 const malicious={route:'web',memory:true}
 assert.equal((await decide('只查本地文献库',malicious)).route,'local')
 assert.equal((await decide('查证这个数据',malicious)).route,'fresh')
 assert.equal((await decide('不要联网，解释梯度',malicious)).route,'general')
 assert.equal((await decide('不参考个人记忆，提供建议',{route:'general',memory:true})).memory,false)
 assert.equal((await decide('根据我的经历给出建议',{route:'general',memory:true})).memory,true)
 assert.equal((await decide('给出建议',{route:'local',memory:true},{hasMemory:false})).memory,false)
 assert.equal((await decide('只用模型知识解释漂移',malicious)).memory,false)
})
test('planner separates hypotheses from evidence, rejects invalid actions and bounds queries',async()=>{
 assert.equal((await decide('如果从数据调度的角度考虑，有哪些可能的解决方案？',{route:'general'})).route,'general')
 const plan=await decide('我的本地文献库中有哪些工作涉及上述问题？',{route:'general',queries:['a','a',' b ',null,'c','d']})
 assert.equal(plan.route,'local')
 assert.deepEqual(Array.from(plan.queries),['a','b','c'])
 const invalid=await decide('什么是模型？',{route:'delete',memory:true})
 assert.equal(invalid.route,'general')
 assert.equal(invalid.memory,false)
})
test('empty local results retry once before returning insufficient evidence',async()=>{
 let calls=0
 const result=await c.runResearchAgent({papers,scope:'local',question:'本地工作',sources,history:[],
  plan:{queries:['gradient bias']},request:async()=>{calls++;return JSON.stringify({tool:'read',ids:[]})}})
 assert.equal(calls,2)
 assert.equal(result.insufficient,true)
 assert.equal(result.items[0].refs.length,0)
})
test('planned search recovers a paper outside initial candidates within five calls',async()=>{
 let calls=0
 const request=async prompt=>{
  calls++
  if(calls===1)return JSON.stringify({route:'local',queries:['topology']})
  if(calls===2)return JSON.stringify({tool:'read',ids:[7]})
  return JSON.stringify({items:[{text:'supported',id:1,passage:'S1'}]})
 }
 const plan=await decide('我的文献库中有哪些相关工作？',{}, {request})
 const result=await c.runResearchAgent({papers,scope:'local',question:'我的文献库中有哪些相关工作？',sources,history:[],plan,request})
 assert.equal(result.items[0].title,papers[0].title)
 assert.equal(calls,3)
})

test('academic providers isolate failures and deduplicate by DOI or normalized title',async()=>{
 const ctx={fetchNewsXML:async()=>[{title:'A paper',doi:'10.123/a'}],academic:async url=>{
  if(url.includes('openalex'))throw Error('offline')
  if(url.includes('crossref'))return [{title:'Another version',doi:'10.123/A'}]
  return {data:[{title:'A-paper'}]}
 },newsJSON:(_,rows)=>rows,newsItem:(_,title)=>({title})}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/agent.js'),'utf8'),ctx)
 const all=await ctx.academicLookup('client drift','2026-01-01',false)
 assert.equal(all.rows.length,3)
 assert.equal(ctx.uniquePapers(all.rows).length,1)
 assert.match(all.trace[1],/暂不可用/)
 assert.equal((await ctx.academicLookup('client drift','',true)).trace.length,1)
})
test('academic evidence avoids paid fallback when enough dated matching results exist',async()=>{
 const ctx={window:{},academic:()=>{},trialResults:r=>r}
 for(const f of ['assistant','agent'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src',f+'.js'),'utf8'),ctx)
 ctx.academicLookup=async()=>({rows:[1,2,3,4].map(n=>({title:'Study '+n,url:'https://example.org/'+n,summary:'Client drift in federated learning.',date:n===4?0:Date.now(),provider:'arXiv'})),trace:[]})
 const result=await ctx.onlineAnswer('联网查找最近三个月客户端漂移新方法',async p=>{
  assert(!p.includes('Study 4'))
  assert(p.includes('arXiv'))
  return JSON.stringify({items:[{id:1,passage:'S1',text:'test'}]})
 },()=>{},'https://api.deepseek.com')
 assert.equal(result.webSources.length,1)
})
test('development report contains visible answers and failures without configuration or drafts',()=>{
 const log=c.assistantLog({draft:'privateDraft',token:'privateConfig',test:{rows:[{q:'q1',issue:'failed'}]},turns:[
  {question:'secret sk-1234567890',items:[{text:'answer Bearer privateToken'}]}]})
 assert.match(log,/failed/)
 assert.match(log,/answer/)
 assert.doesNotMatch(log,/private|1234567890/)
})

test('a negative local finding is visible without promoting unsupported claims',()=>{
 const raw=JSON.stringify({items:[],missing:'unsupported details'})
 const turn={...c.readAssistant(raw,sources,true),route:'local'}
 assert.equal(turn.insufficient,true)
 assert.doesNotMatch(turn.items[0].text,/unsupported/)
 for(const n of [4,20])assert.equal(c.checkAssistantTurn(n,turn),'')
 assert.throws(()=>c.readAssistant(raw,sources,false))
 assert.throws(()=>c.readAssistant('{"items":[]}',sources,true))
 assert.throws(()=>c.readAssistant('{"items":[{"id":42,"text":"claim","passage":"S1"}]}',sources,true))
})

test('confirmed definitions are scoped to the referenced paper and act as retrieval hints',()=>{
 const p={uid:'sample',title:'A study',authors:[],paths:[['R','A','Sub']]}
 const state={mapDefinitions:[{path:['R','A'],text:'symbolic reasoning'},{path:['R','B'],text:'unrelated definition'}]}
 const index=c.researchIndex([p],state)
 assert.equal(index.get('sample').classificationOnly.length,1)
 assert.equal(index.get('sample').classificationOnly[0].criteria,'symbolic reasoning')
 assert.equal(c.researchTools([p],6,state).get('direction').run('symbolic').length,1)
 assert.equal(c.researchTools([p],6,state).get('direction').run('unrelated').length,0)
})
