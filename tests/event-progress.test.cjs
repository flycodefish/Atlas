const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test')
const c={URL}
for(const f of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const day=86400000,now=Date.UTC(2026,11,23,10)
function story(title,age,host='example.org',summary='This article describes the new language model and its release.'){
 return c.newsItem('DeepSeek · 模型热点',title,'https://'+host+'/'+encodeURIComponent(title),new Date(now-day*age).toISOString(),summary)
}
test('paired release from the screenshot matches a generic headline and reversed Chinese names',()=>{
 const a=story('Introducing Claude Opus 5.6 and Claude Sonnet 5.6 - Claude Opus 5.6 and Claude Sonnet 5.6',3,'www.anthropic.com')
 const b=story('Anthropic unveils 2 new Claude AI models after delay over bioweapon risks',2,'mobil.aa.com.tr','Anthropic introduced Claude Opus 5.6 and Sonnet 5.6, citing improvements.')
 const d=story('Anthropic 发布 Sonnet 5.6 与 Opus 5.6',1)
 const events=c.newsEvents([b,a,d])
 assert.equal(events.length,1)
 assert.equal(events[0].primary,a)
 assert.equal(events[0].date,a.date)
 assert.equal(events[0].count,3)
 assert.equal(c.newsEvents([a,{...b,summary:'No version given'}]).length,2)
 assert.equal(c.newsEvents([a,{...b,summary:'Claude Opus 5.6 and Sonnet 5.5'}]).length,2)
 assert.equal(c.newsEvents([a,story('Claude Opus 5.6 发布',2)]).length,2)
})
test('reprints stay quiet, an actual new stage re-enters daily picks once',()=>{
 const launch=story('月之暗面发布首款Flash模型',2,'cnstock.com','月之暗面发布首款Flash模型Kimi K3.2 Flash，面向低延迟场景。')
 const copy=story('Introducing Kimi K3.2 Flash',0)
 const next=story('Kimi K3.2 Flash API 正式开放',0)
 const first=c.newsEvents([launch])[0]
 const data={config:{pushTime:'08:00'},reads:c.recordOpening(first,{})}
 const select=item=>c.dailySelection([{item,score:4,hits:[]}],data,now).urls.length
 const reprint=c.newsEvents([launch,copy])
 assert.equal(reprint.length,1)
 assert.equal(select(reprint[0]),0)
 const events=c.newsEvents([launch,copy,next])
 assert.equal(events.length,1)
 const event=events[0]
 assert.equal(event.primary,next)
 assert.equal(event.stage,'开放 API')
 assert.equal(event.reports.length,3)
 assert.equal(select(event),1)
 data.reads=c.recordOpening(event,data)
 assert.equal(select(event),0)
})
test('time, version and action boundaries guard the timeline',()=>{
 const a=story('Introducing GPT-5.2',15,'openai.com')
 for(const title of ['GPT-5.2 开源权重','GPT-5.2 代码公开','GPT-5.2 技术报告发布','GPT-5.2 API is now available']){
  const e=c.newsEvents([a,story(title,0)])
  assert.equal(e.length,1,title)
  assert.equal(e[0].updatedEvent,true)
  assert.notEqual(e[0].status,'官方来源')
 }
 for(const title of ['GPT-5.2 mini 权重开放','网传 GPT-5.2 API 上线','GPT-5.2 价格下调','GPT-5.2 评测']){
  assert.equal(c.newsEvents([a,story(title,0)]).length,2,title)
 }
 assert.equal(c.newsEvents([{...a,date:now-31*day},story('GPT-5.2 API 上线',0)]).length,2)
})
test('long syndicated text is collapsed even with rewritten headlines',()=>{
 const text='The team built a robotic system that combines simulation with real-world calibration. '.repeat(4)
 const items=[story('Robotics lab announces a simulator',1,'example.com',text),story('机器人团队发布物理模拟系统',0,'example.net',text)]
 assert.equal(c.newsEvents(items).length,1)
 assert.equal(c.newsEvents(items.map(i=>({...i,summary:'Short text'}))).length,2)
})
