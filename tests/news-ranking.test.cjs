const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),test=require('node:test')
const c={URL}
for(const f of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const now=Date.UTC(2026,11,23,10),hour=36e5
function news(title,age=1,host='openai.com',body='This model uses a new research method to improve training.'){
 return c.newsItem('DeepSeek · 模型热点',title,'https://'+host+'/'+encodeURIComponent(title),new Date(now-age*hour).toISOString(),body)
}
const row=(item,score=0)=>({item,score,hits:[]})
test('only distinct recent coverage of the current stage contributes to a surge',()=>{
 const a=news('Introducing GPT-7')
 const copy=news('GPT-7 发布',1,'other.org')
 const same=news('OpenAI launches GPT-7',2,'openai.com','Different coverage but the very same publisher.')
 const other=news('GPT-7 正式发布',2,'another.org','Another report describing different application scenarios.')
 const old=news('OpenAI releases GPT-7',10,'third.org','A much earlier announcement about the model.')
 const event=c.newsEvents([a,copy,same,other,old])[0]
 assert.equal(c.newsSignals(event,now).recent,2)
 assert.equal(c.hotNews([news('Another model',10),event],now)[0],event)
 const next=c.newsEvents([old,news('GPT-7 API is now available')])[0]
 assert.equal(c.newsSignals(next,now).recent,1)
 assert.equal(c.newsSignals(next,now).reason,'事件新进展')
})
test('fresh articles outrank stale matches, unverified news and undated items',()=>{
 const fresh=news('New vision model',2)
 const rows=[row(news('Highly relevant',24*14),100),row(fresh),row({...fresh,date:0},100),row(news('Unpublished',-36),100),row({...fresh,status:'尚未证实'},80)]
 assert.equal(c.recommendedNews(rows,now)[0].item,fresh)
 assert.equal(c.hotNews([rows[2].item,rows[3].item,rows[4].item],now).length,0)
})
test('reading affinity is bounded, decays, and deprioritizes opened articles',()=>{
 const a=news('World model architecture'),b=news('New world model for robotics',2)
 const reads=c.recordOpening(a,{},now)
 const two=[row(a),row(b)]
 const recent=c.readingRank(two,reads,now)
 assert.equal(recent[0].item,b)
 assert.equal(c.recommendedNews(recent,now)[0].item,b)
 assert.ok(c.readingRank(two,Array(30).fill(reads[0]),now)[0].score<=4)
 assert.ok(c.readingRank(two,reads,now+24*7*hour)[0].score<recent[0].score)
 assert.equal(c.readingRank(two,reads,now+24*61*hour)[0].score,0)
})
test('near ties diversify topics without dropping items or mutating the input',()=>{
 const a=news('World model A'),b=news('World model B',1.1),d=news('Robot training',2,'anthropic.com')
 const rows=[row(a),row(b),row(d)]
 const result=c.recommendedNews(rows,now)
 assert.equal(result[1].item,d)
 assert.equal(rows[1].item,b)
 assert.equal(result.length,3)
 assert.equal(new Set(result.map(r=>r.item)).size,3)
 assert.equal(rows[0].signal,undefined)
})
