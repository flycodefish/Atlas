const test=require('node:test'),fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const c={URL}
for(const file of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',file+'.js'),'utf8'),c)
const now=new Date(2026,11,23,9,0).getTime()
const config={industry:['openai'],pushTime:'08:00',hours:0}
const item=(id,title='World model '+id)=>c.newsItem('OpenAI',title,'https://openai.com/'+id,new Date(now-1000).toISOString(),'Technical details explaining a new training method.')
test('local time, restart catch-up, changed time, retries and manual-only schedules',()=>{
 assert.equal(c.ordinaryDue({config},now-3600001),false)
 assert.equal(c.ordinaryDue({config},now),true)
 assert.equal(c.pushDue({config,retryDaily:now+100},now),false)
 const done={config,daily:{slot:c.pushSlot('08:00',now)}}
 assert.equal(c.pushDue(done,now),false)
 assert.equal(c.pushDue({...done,config:{pushTime:'08:30'}},now),false)
 assert.equal(c.pushDue(done,now+86400000),true)
 assert.equal(c.pushDue({config:{}},now),false)
})
test('bilingual related history deduplicates opens, caps memory and never enters prompt',()=>{
 const reads=c.recordOpening(item(1,'世界模型 PRIVATE'),{},now)
 assert.equal(c.recordOpening(item(1),{reads},now).length,1)
 assert.equal(c.previousStories(item(2),reads).length,1)
 assert.equal(c.previousStories(item(2,'No match'),reads).length,0)
 assert.equal(c.recordOpening(item(3),{reads:Array(101).fill(reads[0])}).length,100)
 const ranked=c.readingRank([item(3,'unrelated'),item(2)].map(item=>({score:0,item,hits:[]})),reads)
 assert.equal(ranked[0].item.title,'World model 2')
 assert.ok(!c.newsPrompt(ranked[0].item).includes('PRIVATE'))
})
test('daily selection limits recent unseen news, leaves discovery space and avoids repeats',()=>{
 const rows=Array.from({length:9},(_,i)=>({item:item(i),score:5,hits:[]}))
 rows.push({item:item(10,'New robot model'),score:0,hits:[]})
 rows[1].item.date=now-86400001
 rows[2].item.summary=''
 const data={config,reads:c.recordOpening(item(0),{})}
 const daily=c.dailySelection(rows,data,now)
 assert.equal(daily.urls.length,5)
 assert.equal(daily.urls[2],item(10).url)
 for(const i of [0,1,2])assert.ok(!daily.urls.includes(item(i).url))
 const further=c.dailySelection(rows,{...data,daily},now)
 assert.ok(!further.urls.some(u=>daily.urls.includes(u)))
})
test('scheduled collection retries after outage then persists a single notification',async()=>{
 const messages=[]
 let saved,offline=true
 const ctx={URL,Event,window:{dispatchEvent(){}},watchPaint(){},queries:new Map(),notify:t=>messages.push(t),
  localStorage:{setItem:(k,v)=>{saved=JSON.parse(v)}},s:{topics:[],path:['Test'],papers:[],step:5}}
 for(const file of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',file+'.js'),'utf8'),ctx)
 const bundle=fs.readFileSync(require('node:path').join(__dirname,'..','dist/shell.js'),'utf8')
 ctx.atlasLocale=require('./helpers/zh-locale.cjs')
 vm.runInNewContext(bundle.slice(bundle.indexOf('let newsTimer'),bundle.indexOf('function newsDate(')),ctx)
 const cfg={...config,pushTime:'00:00',urls:[],query:''}
 ctx.cfg=cfg
 vm.runInNewContext('newsData.config=cfg',ctx)
 ctx.refreshSources=async cfg=>({config:cfg,items:offline?[]:[{...item(3),date:Date.now()-10000}],reports:[{name:'OpenAI',error:offline?'offline':''}]})
 await ctx.refreshNews(cfg,false)
 assert.ok(saved.retryDaily>Date.now())
 assert.equal(messages.length,0)
 offline=false
 vm.runInNewContext('newsData.retryDaily=0',ctx)
 await ctx.refreshNews(cfg,false)
 assert.equal(saved.daily.urls.length,1)
 await ctx.refreshNews(cfg,true)
 assert.equal(messages.length,1)
 assert.equal(saved.daily.urls.length,1)
})
