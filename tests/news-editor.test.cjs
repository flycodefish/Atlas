const test=require('node:test')
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={URL}
for(const f of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const now=Date.now()
const quote='The robot predicts future states before selecting an action.'
const item={title:'Robot model',summary:quote,url:'https://openai.com/blog/test',sources:['OpenAI'],status:'官方来源',date:now}
const result={headline:'机器人模型在决策前预测未来状态',summary:'机器人在选择动作前先预测未来状态。',quote,mechanism:'模型先预测状态，再选择动作。',mechanismQuote:'predicts future states before selecting an action'}
const parse=fields=>c.parseNewsAI(JSON.stringify({...result,...fields}),item)
test('editorial heading, technical evidence and original title fallback',()=>{
 const ai=parse({})
 assert.equal(ai.mechanism,result.mechanism)
 const data={ai:{[c.newsStamp(item)]:ai}}
 assert.equal(c.newsHeadline(data,item),result.headline)
 assert.equal(c.newsHeadline(data,{...item,summary:'updated'}),item.title)
 assert.equal(parse({headline:'震惊！机器人来了'}).headline,undefined)
 assert.equal(parse({mechanismQuote:'not in this source'}).mechanism,undefined)
 assert.throws(()=>parse({quote:'not in this source'}))
 assert.equal(parse({headline:null,mechanism:null}).summary,result.summary)
 assert.ok(!c.newsPrompt(item).includes(item.url))
})
test('three automatic slots mix personal and industry coverage and reuse cached results',()=>{
 const rows=[1,2,3].map(i=>({score:5,item:{...item,title:'Paper '+i,sources:['arXiv']}}))
 const ranked=[...rows,{score:0,item}]
 assert.equal(c.newsBatch(ranked,{},now)[2],item)
 assert.equal(c.newsBatch(ranked,{[c.newsStamp(item)]:result},now)[2],rows[2].item)
 assert.equal(c.newsBatch([ranked[3]],{},now)[0],item)
 assert.equal(c.newsBatch([rows[0],rows[0]],{},now).length,1)
})
