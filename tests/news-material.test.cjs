const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const test=require('node:test')
const c={URL}
for(const f of ['library','detail','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const now=Date.now()
const story=(id,title='New robot model')=>c.newsItem('OpenAI',title,'https://openai.com/news/'+id,new Date(now).toISOString(),'Short')
const text='The model plans actions using a learned representation of how objects move in response to a sequence of actions.'
const html='<main><script>bad()</script><aside><p>Unrelated sidebar text about a subscription.</p></aside><p>'+text+'</p><p>'+text+'</p></main>'
test('prefer substantive feed text and extract article paragraphs only',()=>{
 assert.equal(c.feedMaterial('title','title','short',html),text+' '+text)
 assert.equal(c.articleExcerpt(html),text)
 assert.equal(c.articleExcerpt('<p>Outside of article</p>'),'')
})
test('tracking variants share material without merging distinct query IDs',()=>{
 const items=c.mergeNews([story('a?id=1&utm_source=x'),story('a?id=2')],[{...story('a?id=1'),summary:text,excerpt:true}])
 assert.equal(items.length,2)
 assert.equal(items[0].summary,text)
 assert.equal(items[0].excerpt,true)
})
test('limit requests, preserve failures and skip off-domain and cached URLs',async()=>{
 const rows=Array.from({length:6},(_,i)=>story(i))
 rows.unshift({...story('off'),url:'https://openai.com.example.org/test'})
 const fresh=new Set(rows.map(i=>i.url))
 let count=0
 await c.enrichNews(rows,fresh,now,async()=>{if(++count===1)throw Error('403');return html})
 assert.equal(count,4)
 assert.equal(rows[0].checkedArticle,undefined)
 assert.equal(rows[1].summary,'Short')
 assert.equal(rows[2].summary,text)
 await c.enrichNews(rows.slice(0,5),fresh,now+1000,async()=>{count++;return html})
 assert.equal(count,4)
})
test('version-only releases stay accessible but yield to technical material',()=>{
 const rows=[story('release','rust-v0.180.0-alpha.26'),story('short'),{...story('full'),summary:text}]
 assert.equal(c.hotNews(rows,now).length,2)
 assert.equal(c.recommendedNews(rows.map(item=>({item,score:0})),now)[0].item,rows[2])
 assert.equal(rows.length,3)
})
