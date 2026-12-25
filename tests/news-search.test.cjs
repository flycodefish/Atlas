const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
function fixture(){
 const calls=[],store=new Map()
 const c={URL,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}}
 for(const f of ['library','detail','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
 const bundle=fs.readFileSync(require('node:path').join(__dirname,'..','dist/shell.js'),'utf8')
 vm.runInNewContext(bundle.slice(bundle.indexOf('function trialResults'),bundle.indexOf('function SearchTrial')),c)
 c.fetchNewsXML=async(u,a,n)=>{calls.push('rss');return [c.newsItem(n,'Feed','https://example.org/feed',new Date().toISOString(),'source')]}
 c.trialRequest=async (op,q)=>{
  calls.push(op)
  if(op==='fetch')return {content:'Full article '.repeat(100)}
  return {results:[{url:'https://www.anthropic.com/article',date:new Date().toISOString(),title:'New model',snippet:'Sample technical source text for this model launch',rerank_score:2}]}
 }
 const cfg=(mode,budget=.5,auto=true)=>c.newsSettings('','',0,['openai'],null,{mode,budget,auto})
 return {c,calls,cfg}
}
test('paid-only mode skips RSS and X, merges URLs and honors the timer',async()=>{
 const {c,cfg,calls}=fixture(),config=cfg('ai')
 config.social={auto:true,priority:['demo'],regular:[],resets:true}
 const now=Date.now(),data=await c.refreshSources(config,{items:[]},true,now)
 assert.equal(data.items.length,1)
 assert.equal(data.items[0].sources.length,6)
 assert.equal(c.reportOrigin(data.items[0]).official,true)
 assert.equal(calls.length,7)
 assert.ok(!calls.includes('rss'))
 assert.equal(c.searchPlan(config,data,false,now+899999).length,0)
 assert.equal(c.searchPlan(config,data,false,now+900000).length,1)
 assert.equal(c.socialDue(data,now+900000).length,0)
 assert.equal(c.searchPlan(cfg('ai',.5,false),{},false,now).length,0)
 const next=await c.refreshSources(cfg('free'),data,true,now)
 assert.equal(next.items.length,1)
 assert.equal(next.items[0].title,'Feed')
 assert.equal(calls.length,8)
 assert.equal(calls.at(-1),'rss')
})
test('hybrid budget survives repeated refresh and switching modes; free updates continue',async()=>{
 const {c,cfg,calls}=fixture()
 let data={items:[]}
 for(const mode of ['mix','free','mix'])data=await c.refreshSources(cfg(mode,.01),data,true)
 assert.equal(calls.filter(n=>n==='rss').length,3)
 assert.equal(calls.filter(n=>n==='search').length,2)
 assert.equal(c.searchMeter().count,2)
 assert.equal(c.searchMeter(Date.now()+86400000).count,0)
 assert.ok(data.reports.some(r=>r.error.includes('预算')))
 assert.throws(()=>cfg('ai',0))
 assert.equal(c.searchTasks(cfg('free')).length,0)
})
test('invalid key stops the current paid queue',async()=>{
 const {c,cfg,calls}=fixture()
 c.trialRequest=async()=>{calls.push('bad');throw Error('HTTP 401')}
 const data=await c.refreshSources(cfg('mix'),{items:[]},true)
 assert.equal(calls.filter(i=>i==='bad').length,1)
 assert.equal(data.items[0].title,'Feed')
})
