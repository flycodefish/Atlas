const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
function setup(){
 const c={URL,crypto,structuredClone,window:{}}
 for(const f of ['library','workspace','scholars','detail','news','research','teams','tracking'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
 const authors=['Alice','Bo','Chen'].map((name,i)=>({name,id:'A'+i,orgs:[]}))
 const papers=[1,2].map(i=>({title:'Existing '+i,year:2020+i,authors:['Alice','Bo'],rank:'核心',doi:'10.1/'+i,abstract:'Local research abstract '+i,paths:[['FL']],scholarMeta:{authors:authors.slice(0,2)}}))
 const team=c.newTeam(c.scholars(papers),['A0','A1'])
 Object.assign(team,{follow:true,site:'https://example.org/lab'})
 const state={step:5,watchHours:24,path:['FL'],topics:[],papers,teams:[team],blocked:[],observations:{}}
 const at=Date.UTC(2026,0,31,10)
 const work=i=>({id:'W'+i,doi:'10.1/'+i,title:'Work '+i,cited_by_count:4,primary_topic:{display_name:'Learning'},authorships:authors.map(a=>({author:{id:a.id,display_name:a.name}}))})
 const calls=[]
 const api={
  author:async id=>{calls.push(id);return {id,cited_by_count:18,display_name:id,last_known_institutions:[{display_name:'Lab A'}]}},
  works:async()=>({results:[work(1),work(2)]}),
  page:async()=>'<main><p>Alice and Bo</p><script>no</script></main>',
  analyze:async()=>{calls.push('ai');return {items:[{}]}}
 }
 async function run(when,force=false){
  const t=c.watchList(state)[0],plan=c.monitorPlan(state,t,when,force)
  if(!plan.pending)return null
  const result=await c.inspectTarget(state,t,plan,when,api)
  state.observations[plan.key]=result.next
  return result
 }
 return {state,c,team,at,run,api,calls,work}
}
const day=86400000
test('weekly and calendar monthly observations have independent clocks and retain the paper cursor',async()=>{
 const {state,at,run,c,work,api}=setup()
 const first=await run(at)
 assert.equal(first.changes.length,0)
 assert.equal(first.next.metrics.A0.value,18)
 assert.equal(first.next.people['peer:A2'].value,2)
 assert.equal(first.next.metrics.W2.value,4)
 assert.equal(await run(at+6*day),null)
 api.works=async()=>({results:[{...work(1),cited_by_count:8,primary_topic:{display_name:'Robotics'}}]})
 const week=await run(at+7*day)
 assert.equal(week.next.month,at)
 assert.match(week.changes.join(),/4 → 8/)
 assert.match(week.changes.join(),/Robotics/)
 assert.equal(c.nextMonitorMonth(at),at+28*day)
 api.page=async()=>'<main><p>Alice</p><p>New project</p></main>'
 const month=await run(at+28*day)
 assert.match(month.changes.join(),/本次未见 Bo/)
 assert.match(month.changes.join(),/New project/)
 assert.equal(state.radar,undefined)
 assert.ok(c.watchDue(state,at+28*day))
})
test('failures retain baseline, do not fabricate removals or immediately retry',async()=>{
 const {at,run,api}=setup()
 await run(at)
 api.author=api.works=api.page=async()=>{throw Error('offline')}
 const failed=await run(at+31*day)
 assert.equal(failed.next.sites[0].at,at)
 assert.equal(failed.next.metrics.A0.value,18)
 assert.equal(failed.next.people['peer:A2'].value,2)
 assert.equal(failed.changes.length,0)
 assert.ok(failed.next.errors.length)
 assert.equal(await run(at+31*day+1000),null)
})
test('opt-in AI only reacts to changed evidence, preserves accepted conclusions',async()=>{
 const {state,team,at,run,calls}=setup()
 team.insight={key:'old',items:[{status:'已采纳'}]}
 await run(at)
 state.papers[0].abstract+=' first'
 await run(at+1000)
 assert.ok(!calls.includes('ai'))
 state.autoTeamAI='model'
 state.papers[0].abstract+=' second'
 assert.ok((await run(at+2000)).draft)
 assert.equal(await run(at+3000),null)
 assert.equal(team.insight.items[0].status,'已采纳')
 assert.equal(calls.filter(v=>v==='ai').length,1)
})
test('an unmatched team can track public pages without looking up unrelated authors',async()=>{
 const {state,at,run,calls}=setup()
 state.teams[0].ids=['name:alice','name:bo']
 const r=await run(at)
 assert.equal(r.next.sites.length,1)
 assert.equal(calls.length,0)
})
