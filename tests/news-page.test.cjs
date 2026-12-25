const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const c={URL}
for(const f of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
test('news pages cover every item once and clamp after a refresh',()=>{
 const list=Array.from({length:150},(_,i)=>i)
 const last=c.newsPage(list,99)
 assert.equal(last.page,19)
 assert.equal(last.rows.length,6)
 assert.deepEqual(Array.from({length:last.total},(_,i)=>c.newsPage(list,i+1).rows).flat(),list)
 assert.equal(c.newsPage(list.slice(0,3),19).page,1)
 assert.equal(c.newsPage([],2).rows.length,0)
})
test('previews remove repeated headings, preserve model names and label cached readings',()=>{
 const r={title:'GPT',summary:'GPT-7 release',url:'https://openai.com/test',sources:['OpenAI'],date:1}
 assert.equal(c.storyPreview({},r),r.summary)
 r.summary='# GPT  Detailed report on new models'
 assert.equal(c.storyPreview({},r),'Detailed report on new models')
 const item={...r,reports:[r]}
 const news={traces:{[c.eventStamp(item)]:{points:[{source:'openai.com',text:'技术说明'}]}}}
 assert.match(c.storyPreview(news,item),/AI 归纳 · openai.com/)
 news.ai={[c.newsStamp(item)]:{summary:'模型摘要',quote:'Detailed report'}}
 assert.match(c.storyPreview(news,item),/模型摘要/)
 r.summary=r.title
 assert.match(c.storyPreview({},r),/仅提供标题/)
})
