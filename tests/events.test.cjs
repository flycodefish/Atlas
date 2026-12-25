const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={URL,Event,queries:new Map()}
for(const file of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',file+'.js'),'utf8'),c)
const day=86400000,now=Date.now()
const make=(name,title,host,age=0)=>c.newsItem(name,title,'https://'+host+'/'+age,new Date(now-day*age).toISOString(),'The source '+host+' describes a public model release in detail.')
const a=make('OpenAI','Introducing GPT-5.2','openai.com',2)
const b=make('量子位','OpenAI 正式发布 GPT-5.2','qbitai.com')
const d=make('TechCrunch AI','OpenAI launches GPT-5.2','techcrunch.com',1)
const grouped=c.newsEvents([b,d,a])
assert.equal(grouped.length,1)
const e=grouped[0]
assert.equal(e.primary,a)
assert.equal(e.status,'官方来源')
assert.equal(e.count,3)
assert.equal(a.sources.length,1)
assert.equal(c.newsEvents([b,d])[0].status,'多方报道')
assert.equal(c.reportOrigin({...a,url:'https://openai.com.bad.example/path'}).official,false)
assert.equal(c.reportOrigin({...a,sources:['RSS']}).official,false)
assert.equal(c.reportOrigin({...a,title:'网传 GPT-5.2 发布'}).label,'尚未证实')
for(const title of ['OpenAI releases GPT-5.3','OpenAI releases GPT-5.2 mini','GPT-5.2 降价','GPT-5.2 发布实测','传闻 GPT-5.2 发布','GPT-5.2 and GPT-5.4 launch']){
 assert.equal(c.newsEvents([a,{...b,title}]).length,2,title)
}
assert.equal(c.newsEvents([b,{...a,date:now-7*day}]).length,2)
assert.equal(c.newsEvents([b,{...a,sources:['arXiv']}]).length,2)
assert.equal(c.eventInputs(c.newsEvents([a,{...b,summary:a.summary}])[0]).length,1)
assert.equal(c.eventInputs(c.newsEvents([a,{...b,url:a.url}])[0]).length,1)
assert.notEqual(c.eventStamp(e),c.eventStamp(c.newsEvents([a,b])[0]))
const inputs=c.eventInputs(e)
const evidence=inputs.slice(0,2).map(i=>({id:i.id,quote:i.abstract}))
const raw=JSON.stringify({summary:'摘要',evidence})
assert.equal(c.parseEventAI(raw,inputs).evidence.length,2)
assert.throws(()=>c.parseEventAI(raw.replace('qbitai.com','other'),inputs))
assert.throws(()=>c.parseEventAI(raw.replace('"id":2','"id":1'),inputs))
assert.throws(()=>c.parseEventAI(JSON.stringify({summary:'摘要',evidence:[evidence[0]]}),inputs))
const bundle=fs.readFileSync(require('node:path').join(__dirname,'..','dist/shell.js'),'utf8')
let stored,request,articles=[b,d,a]
Object.assign(c,{s:{model:'test',bound:'https://example.org',enabled:true,bio:'PRIVATE'},window:{dispatchEvent(){}},watchPaint(){},endpoint:()=>c.s.bound,localStorage:{setItem(k,v){stored=JSON.parse(v)}},
 collectNews:async config=>({config,items:articles,updated:1,attempt:1}),
 modelResponse:async(base,op,body)=>{request=body;return {choices:[{message:{content:raw}}]}}})
vm.runInNewContext(bundle.slice(bundle.indexOf('let newsTimer'),bundle.indexOf('function newsDate('))+bundle.slice(bundle.indexOf('async function compareReports('),bundle.indexOf('function EventReadout(')),c)
async function integration(){
 const cfg={query:'',urls:[],industry:[]}
 await c.refreshNews(cfg)
 await c.compareReports(e)
 assert.ok(request&&!request.includes('PRIVATE'))
 assert.equal(stored.comparisons[c.eventStamp(e)].summary,'摘要')
 await c.refreshNews(cfg)
 assert.equal(Object.keys(stored.comparisons).length,1)
 articles=[a,b]
 await c.refreshNews(cfg)
 assert.equal(Object.keys(stored.comparisons).length,0)
 await c.compareReports(e)
 assert.equal(Object.keys(stored.comparisons).length,0)
}
integration().catch(err=>{console.error(err);process.exitCode=1})
