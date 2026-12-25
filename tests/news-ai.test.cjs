const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const s={topics:[['研究领域','联邦学习']],portrait:{interests:'Edge AI,Machine unlearning',skills:'PRIVATE'},personal:[{entries:[{kind:'待解问题',title:'How does sparse topology affect convergence?',body:'PRIVATE'}]}],model:'test',bound:'https://example.org',enabled:true}
const c={s,URL,Event,window:{dispatchEvent(){}},watchPaint(){},queries:new Map([['联邦学习','federated learning']]),endpoint:()=>s.bound}
for(const f of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const bundle=fs.readFileSync(require('node:path').join(__dirname,'..','dist/shell.js'),'utf8')
vm.runInNewContext(bundle.slice(bundle.indexOf('let newsTimer'),bundle.indexOf('function newsDate(')),c)
const sample='An analysis of learning under changing network conditions.'
const item=(title,i)=>({title,summary:sample,date:Date.now()-i,url:'https://example.org/'+i,sources:['RSS'],authors:[]})
const rows=[item('Miscellaneous',9),item('Federated learning',1),item('Sparse topology',2),item('Edge AI',3),item('Machine unlearning',4)]
const ranked=c.rankNews(s,rows,c.queries)
assert.equal(ranked.at(-1).item,rows[0])
assert.equal(ranked.find(r=>r.item===rows[1]).hits[0].group,'关注')
assert.equal(ranked.find(r=>r.item===rows[2]).hits[0].group,'问题')
assert.equal(c.newsBatch(ranked,{}).length,3)
assert.equal(c.newsReadable({summary:'short'}),false)
assert.throws(()=>c.parseNewsAI('{"summary":"test","quote":"Invented evidence here"}',rows[0]))
assert.throws(()=>c.parseNewsAI('bad json',rows[0]))
s.personal[0].entries[0].stage='已搁置'
assert.equal(c.rankNews(s,[rows[2]])[0].score,0)
let calls=0,cache
c.localStorage={setItem(k,v){cache=JSON.parse(v)}}
c.collectNews=async config=>({items:rows,config,updated:123,attempt:123})
c.modelResponse=async (base,op,body,savedOnly)=>{
 calls++
 assert.ok(savedOnly&&!body.includes('PRIVATE')&&!body.includes('https://example'))
 return {choices:[{message:{content:JSON.stringify({summary:'分析',quote:sample})}}]}
}
async function check(){
 const config={query:'learning',urls:[]}
 await c.refreshNews(config)
 assert.equal(calls,0)
 const auto={...config,autoAI:c.newsModelID()}
 await c.refreshNews(auto)
 assert.equal(calls,3)
 assert.equal(Object.keys(cache.ai).length,3)
 await c.refreshNews(auto)
 assert.equal(calls,3)
 rows[1].summary+=' Updated.'
 s.model='other'
 await c.refreshNews(auto)
 assert.equal(calls,3)
 assert.equal(Object.keys(cache.ai).length,2)
 s.model='test'
 await c.refreshNews(auto)
 assert.equal(calls,4)
 assert.equal(Object.keys(cache.ai).length,3)
}
check().catch(e=>{console.error(e);process.exitCode=1})
