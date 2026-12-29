const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const path=require('node:path')
const ts=require('typescript')
const {indexedDB}=require('fake-indexeddb')
const c={indexedDB,crypto:require('node:crypto')}
const src=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8')
for(const f of ['assistant.js','agent.js'])vm.runInNewContext(src(f),c)
const ui=src('Assistant.tsx')
vm.runInNewContext(ts.transpile(ui.slice(ui.indexOf('function newConversation(')),{target:ts.ScriptTarget.ES2020}),c)
const turn=i=>({question:'问题'+i,items:[{text:'答案'.repeat(7)+i}]})
test('more than 12 full turns, repeated compaction, privacy and intact archive',async()=>{
 const room=c.newConversation()
 room.turns=Array.from({length:35},(_,i)=>turn(i))
 room.turns.splice(5,0,{...turn('PRIVATE'),personal:true})
 let calls=0
 const request=async prompt=>{
  assert(!prompt.includes('PRIVATE'))
  if(calls)assert(prompt.includes('项目约束'))
  calls++
  return JSON.stringify({summary:'项目约束'+calls})
 }
 assert.equal((await c.conversationContext(room,request)).length,35)
 assert.equal(calls,0)
 const history=await c.conversationContext(room,request,500)
 assert.equal(history.at(-1).question,'问题34')
 assert.match(history[0].items[0].text,/项目约束/)
 const first=calls
 await c.conversationContext(room,request,500)
 assert.equal(calls,first)
 room.turns.push(...Array.from({length:50},(_,i)=>turn(i+35)))
 await c.conversationContext(room,request,500)
 assert(calls>first)
 assert.equal(room.turns.length,86)
 assert.equal(room.turns[0].question,'问题0')
})
test('compression failure keeps original and recent messages',async()=>{
 const room=c.newConversation({turns:Array.from({length:30},(_,i)=>turn(i))})
 const history=await c.conversationContext(room,async()=>{throw Error('offline')},500)
 assert(room.digest.fallback)
 assert.equal(history.at(-1).question,'问题29')
 assert.equal(room.turns.length,30)
})
test('persist sessions, restore active one, isolate scopes and delete',async()=>{
 const shelf={list:[]}
 await c.loadConversations('scope',shelf)
 const a=c.newConversation({turns:[turn(1)]})
 const b=c.newConversation({turns:[turn(2)],digest:{count:1,text:'memo'}})
 a.draft='secret'
 shelf.list=[a]
 c.saveConversations('scope',shelf,undefined,a)
 shelf.list=[b,a]
 c.saveConversations('scope',shelf,undefined,b)
 const loaded={}
 await c.loadConversations('scope',loaded)
 assert.equal(loaded.list[0].digest.text,'memo')
 assert.equal(loaded.list[1].draft,'')
 assert.equal(loaded.list[1].inputs[0],'问题1')
 const other={list:[]}
 await c.loadConversations('other',other)
 assert.equal(other.list.length,0)
 loaded.list.shift()
 c.saveConversations('scope',loaded,b.id)
 await c.loadConversations('scope',shelf)
 assert.equal(shelf.list.length,1)
 assert.equal(shelf.list[0].id,a.id)
})

test('all routes keep early context but external search only gets the query',async()=>{
 const history=Array.from({length:18},(_,i)=>turn(i))
 history[0].items[0].text='EARLY_CONSTRAINT'
 const request=async prompt=>{
  assert.match(prompt,/EARLY_CONSTRAINT/)
  return JSON.stringify({items:[{text:'answer',id:1,passage:'S1'}]})
 }
 await c.generalAnswer('继续',history,[],request)
 c.adviceIntent=()=>''
 assert.match(c.researchAnswerPrompt('scope','继续',history,[]),/EARLY_CONSTRAINT/)
 c.window={}
 c.modelResponse=async(base,op,q)=>{
  assert.equal(q,'public search')
  return [{title:'report',summary:'Verified evidence.',url:'https://example.org/'}]
 }
 c.trialResults=r=>r
 await c.onlineAnswer('public search',request,()=>{},'https://api.deepseek.com',history)
})

test('22 automatic questions run sequentially with simulated answers',async()=>{
 const questions=vm.runInNewContext('assistantChecks',c)
 const room={turns:[],draft:questions[0],test:{running:true,rows:[]}}
 let sent=0
 async function send(){
  const q=room.draft
  assert.equal(q,questions[sent++])
  const route=c.assistantRoute(q,undefined,room.turns.at(-1)?.route)
  if([1,2,3,7,8,9,10,11,12,13,14,18].includes(sent))assert.equal(route,'general')
  if(sent===5)assert.equal(route,'web')
  if(sent===4||sent===6)assert.equal(route,'local')
  room.turns.push({question:q,route,items:[{text:'联邦学习 客户端漂移 $x$ 拓扑 通信 中心 假设 '+(sent===22?'解除':''),refs:[{key:'p'},{key:'web:x',url:'x'}]}],trace:['近 90 天']})
 }
 for(let i=0;i<questions.length;i++)await Promise.all([c.runAssistantCheckStep(room,send),c.runAssistantCheckStep(room,send)])
 assert.equal(sent,22)
 assert.equal(room.test.running,false)
 assert.deepEqual(Array.from(room.test.rows,(row,i)=>row.issue?i+1:0).filter(Boolean),[14])
})
test('test queue stops on rate limit and skips comparison after failed web lookup',async()=>{
 const room={turns:[],test:{running:true,rows:[{},{},{},{}]}}
 await c.runAssistantCheckStep(room,async()=>{throw Error('无结果')})
 await c.runAssistantCheckStep(room,async()=>{throw Error('should skip')})
 assert.match(room.test.rows[5].issue,/跳过/)
 await c.runAssistantCheckStep(room,async()=>{throw Error('429')})
 assert.equal(room.test.running,false)
})

test('missing proposal remains in report and blocks the dependent check',async()=>{
 const room={turns:[],test:{running:true,rows:Array.from({length:6},()=>({}))}}
 await c.runAssistantCheckStep(room,async()=>{throw Error('timeout')})
 assert.equal(room.test.rows[6].missing,true)
 assert.equal(room.test.rows[6].issue,'Error: timeout')
 await c.runAssistantCheckStep(room,async()=>{throw Error('unexpected call')})
 assert.match(room.test.rows[7].issue,/跳过/)
 assert.equal(c.checkAssistantTurn(14,{items:[{text:'不改变拓扑，不使用中心服务器。通信开销限制已经取消。'}]}),'')
})

test('failed definition makes next question explicit and flags unresolved pronouns',async()=>{
 const room={turns:[],test:{running:true,rows:[{}]}}
 await c.runAssistantCheckStep(room,async()=>{throw Error('invalid response')})
 assert.match(room.draft,/客户端漂移和梯度偏差/)
 await c.runAssistantCheckStep(room,async()=>room.turns.push({items:[{text:'没有明确指代，若指客户端漂移'}]}))
 assert.match(room.test.rows[2].issue,/未正确承接/)
 assert.match(room.draft,/客户端漂移/)
})
test('prose and single-backslash TeX are recovered without relaxing action parsing',async()=>{
 const raw=String.raw`{"items":[{"text":"$\nabla f=\frac{1}{2}\eta$"}]}`
 assert.equal(c.parseResearchAction(raw),null)
 for(const response of [raw,JSON.stringify({items:[{text:String.raw`$\nabla f=\frac{1}{2}\eta$`}]}),String.raw`$\nabla f=\frac{1}{2}\eta$`]){
  const answer=await c.generalAnswer('推导',[],[],async()=>response)
  assert.equal(answer.items[0].text,String.raw`$\nabla f=\frac{1}{2}\eta$`)
 }
 await assert.rejects(c.generalAnswer('推导',[],[],async()=>'{"items":['),/有效解释/)
})
