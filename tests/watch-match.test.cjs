const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test')
function fixture(){
 const c={structuredClone,crypto,window:{}}
 for(const n of ['detail','teams','workspace','library','scholars'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
 const papers=['one','two'].map(n=>({doi:'10.1/'+n,title:n,year:2026,rank:'核心',authors:['Wang, Can','Tongtian Zhu'],paths:[['FL']]}))
 const team=c.newTeam(c.scholars(papers),['name:can wang','name:tongtian zhu'])
 team.follow=true
 const s=c.teamData({step:5,papers,teams:[team],blocked:[],path:['FL'],topics:[],watchHours:24})
 const work=(doi,a='A1')=>({doi,title:doi,publication_date:new Date().toISOString().slice(0,10),authorships:[{author:{display_name:'Can Wang',id:a}},{author:{display_name:'Tongtian Zhu',id:'A2'}}]})
 return {c,s,work}
}
test('two local signatures with matching DOI evidence activate tracking without changing team keys',async()=>{
 const {c,s,work}=fixture(),prior=JSON.stringify(s.teams),calls=[]
 c.academic=async url=>{calls.push(url);return work(url.split('doi.org/')[1])}
 s.watchProofs=(await c.matchWatch(s)).proofs
 assert.equal(calls.length,2)
 assert.ok(calls.every(u=>!u.includes('Wang')))
 assert.equal(c.watchList(s)[0].ready,true)
 assert.equal(JSON.stringify(s.teams),prior)
 assert.equal(await c.matchWatch(s),null)
})
test('ambiguous names require a choice tied to a live paper and duplicate IDs cannot constitute a team',async()=>{
 const {c,s,work}=fixture()
 c.academic=async url=>work(url.split('doi.org/')[1],url.endsWith('one')?'A1':'A3')
 s.watchProofs=(await c.matchWatch(s)).proofs
 const t=c.watchList(s)[0]
 assert.equal(t.ready,false)
 assert.equal(t.members[0].choices.length,2)
 s.watchChoices=[{id:t.members[0].id,author:'A1',doi:'10.1/one'}]
 assert.ok(c.watchList(s)[0].ready)
 s.papers.shift()
 assert.equal(c.watchList(s)[0].ids.includes('A1'),false)
 s.watchProofs[1].authors[0].id='A2'
 assert.equal(c.watchList(s)[0].ready,false)
})
test('manual mode stays offline and mismatched DOI cannot activate tracking',async()=>{
 const {c,s,work}=fixture()
 s.watchHours=0
 let calls=0
 c.academic=async()=>{calls++;return work('10.1/wrong')}
 await c.matchWatch(s)
 assert.equal(calls,0)
 const result=await c.matchWatch(s,true)
 assert.equal(result.failed,2)
 assert.equal(result.proofs.length,0)
})
test('desktop scheduling resolves existing team, fetches once and avoids duplicate candidates',async()=>{
 const {c,s,work}=fixture()
 const bundle=fs.readFileSync(require('node:path').join(__dirname,'..','dist/shell.js'),'utf8')
 const code=bundle.slice(bundle.indexOf('let watchRunning'),bundle.indexOf('function WatchFeed('))
 Object.assign(c,{s,tab:'学者',document:{getElementById:()=>null},Event,window:{dispatchEvent(){}},refreshBadge(){},notify(){},persistLibrary:async next=>Object.assign(s,next)})
 c.atlasLocale=require('./helpers/zh-locale.cjs')
 vm.runInNewContext(code,c)
 c.academic=async url=>url.includes('?filter=')?{results:[work('10.1/new')]}:work(url.split('doi.org/')[1])
 await c.runWatch(true)
 assert.equal(s.radar.items.length,1)
 assert.equal(s.papers[0].rank,'候选')
 await c.runWatch(true)
 assert.equal(s.radar.runs.length,1)
 await c.runWatch(false)
 assert.equal(s.radar.items.length,1)
})
test('manual matching advances through larger batches and missing publications do not block verified signatures',async()=>{
 const {c,s,work}=fixture()
 s.papers=Array.from({length:14},(_,i)=>({...s.papers[0],_id:String(i),doi:'10.1/'+i}))
 const calls=[]
 c.academic=async url=>{
  calls.push(url)
  if(url.endsWith('/0'))throw Error('OpenAlex HTTP 404')
  return work(url.split('doi.org/')[1])
 }
 s.watchProofs=(await c.matchWatch(s,true)).proofs
 assert.equal(c.watchList(s)[0].ready,false)
 s.watchProofs=(await c.matchWatch(s,true)).proofs
 assert.equal(calls.length,14)
 assert.ok(c.watchList(s)[0].ready)
})
