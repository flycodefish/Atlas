const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm')
const c={URL}
for(const f of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const item={title:'OpenAI发布 GPT-7',url:'https://openai.com/news',date:Date.now(),summary:'New multimodal model',sources:['OpenAI'],authors:[]}
test('follow matches English, Chinese, versions and specific events',()=>{
 for(const label of ['OpenAI','GPT','多模态','模型发布'])assert.ok(c.topicMatches(label,item),label)
 assert.ok(!c.topicMatches('GPT 额度重置',item))
 assert.ok(c.topicMatches('GPT 额度重置',{...item,title:'ChatGPT rate limits reset'}))
 assert.ok(c.topicMatches('联邦学习',{...item,title:'New Federated Learning framework'}))
 assert.ok(!c.topicMatches('Meta',{...item,title:'metadata'}))
 assert.equal(c.newsTopicLabel('  ｏｐｅｎａｉ '),'OpenAI')
 assert.equal(c.newsTopicKey('Agent-Routing'),c.newsTopicKey('agent routing'))
 assert.throws(()=>c.newsTopicLabel('  '))
})
test('topic hits include secondary coverage and disappear when the follow is removed',()=>{
 const report={...item,title:'DeepSeek launches a new model',sources:['RSS'],url:'https://example.org/r'}
 const event={...item,primary:item,reports:[item,report]}
 const row=topics=>c.rankEvents({newsTopics:topics},[event],new Map())[0]
 assert.ok(c.inChannel(row(['DeepSeek']),'我的关注'))
 assert.ok(!c.inChannel(row([]),'我的关注'))
 assert.ok(!c.inChannel(row(['Gemini']),'我的关注'))
})
