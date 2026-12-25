const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={crypto,URL,structuredClone}
for(const f of ['workspace','library','detail','lenses','research','news','updates','briefing'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const day=86400000,now=Date.UTC(2026,11,25,12),path=['Research','FL'],aliases=new Map()
const state={step:5,path,topics:[path],blocked:[],papers:[],mode:'均衡'}
function report(title,i,source='OpenAI',body='This is an example of a model launch and associated technical notes.'){
 const host=source==='OpenAI'?'openai.com':'www.qbitai.com'
 const row=c.newsItem(source,title,'https://'+host+'/'+i,new Date(now-i*1000).toISOString(),body)
 return {...row,foundAt:now-i*1000}
}
const a=report('Introducing GPT-5.2',2)
const b=report('GPT-5.2 正式发布',1,'量子位','FL is used during the training of the model in this test.')
const others=[3,4,5,6].map(i=>report('New model '+i,i))
const rumor=report('传闻 GPT-7.0 发布',7)
const news={items:[a,b,...others,rumor],comparisons:{}}
const events=c.newsEvents(news.items)
const ranked=c.rankEvents(state,events,aliases)
assert.equal(ranked.length,6)
assert.equal(ranked[0].item.primary,a)
assert.equal(ranked[0].hits[0].via,'qbitai.com')
assert.ok(c.inChannel(ranked[0],'我的关注'))
assert.equal(c.industryHighlights(ranked,now).length,4)
const inputs=c.eventInputs(ranked[0].item)
news.comparisons[c.eventStamp(ranked[0].item)]={summary:'合并解读',evidence:inputs.map(i=>({id:i.id,quote:i.abstract}))}
function issue(mode,time=now){
 const s={...state,mode}
 const brief=c.makeBrief(s,news,aliases,24,false,time)
 return c.issueRows(s,news,aliases,brief.issues[0]).flat()
}
for(const [mode,limit,interval] of [['专注',1,5],['均衡',2,3],['跨领域探索',3,2]]){
 const selected=issue(mode)
 assert.equal(selected.filter(v=>v.highlight).length,limit)
 assert.equal(selected.filter(v=>v.kind==='匹配新闻').length,1)
 assert.equal(selected[0].ai.summary,'合并解读')
 const many=[...Array(8).fill(ranked[0]),...ranked.slice(1)]
 assert.equal(c.blendNews(many,mode,now).findIndex(v=>v.highlight),interval-1)
}
const first=c.makeBrief(state,news,aliases,24,false,now)
news.items.push({...report('OpenAI releases GPT-5.2',9),foundAt:now+100})
assert.equal(issue('均衡',now+day).length,0)
assert.equal(c.issueRows(state,news,aliases,first.issues[0])[0][0].ai.summary,'合并解读')
const p=report('Other work',11)
p.doi='10.1/work'
state.radar={items:[{doi:p.doi,from:['Lab']}]}
const match=c.rankEvents(state,[p],aliases)[0]
assert.equal(match.hits[0].group,'关注成果')
assert.ok(c.inChannel(match,'我的关注'))
const legacy={items:[b]}
const oldGroups=c.briefGroups(c.briefSources(state,legacy,aliases,now-day,now,false))
assert.equal(c.issueRows(state,legacy,aliases,{from:now-day,to:now,groups:oldGroups}).length,1)
