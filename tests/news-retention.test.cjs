const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const c={URL,TextEncoder,Event,queries:new Map(),s:{topics:[['Robotics']]},window:{dispatchEvent(){}},watchPaint(){}}
for(const f of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const js=fs.readFileSync(require('node:path').join(__dirname,'..','dist/shell.js'),'utf8')
vm.runInNewContext(js.slice(js.indexOf('let newsTimer'),js.indexOf('function newsDate(')),c)
const now=Date.now(),day=86400000
const story=(i,age=0)=>({title:'Example '+i,url:'https://example.org/'+i,date:now-age*day,authors:[],sources:['RSS'],summary:'summary '+i})
test('retain beyond 150 and expire ordinary and matched reports at 7 and 30 days',()=>{
 const many=Array.from({length:170},(_,i)=>story(i))
 assert.equal(c.mergeNews(many,many).length,170)
 const item={...story(1,7),title:'Robotics'}
 const feed=c.retained({items:[item,story(2,7),story(3,6)]},now)
 assert.equal(feed.items.length,2)
 assert.equal(c.pruneStories(feed,now+22*day).items.length,1)
 assert.equal(c.pruneStories(feed,now+23*day).items.length,0)
})
test('saved reports and readings survive feed removal, removal of favorite releases analysis',()=>{
 const r=story(3,45),key=c.newsStamp(r),event=c.newsEvents([r])[0]
 const saved=c.togglePin({items:[],ai:{[key]:{summary:'saved'},obsolete:{}},traces:{[c.eventStamp(event)]:{}}},event)
 const result=c.pruneStories(saved,now)
 assert.equal(result.pins.length,1)
 assert.equal(result.ai[key].summary,'saved')
 assert.equal(Object.keys(result.ai).length,1)
 assert.equal(Object.keys(result.traces).length,1)
 const cleared=c.pruneStories(c.togglePin(result,event),now)
 assert.equal(cleared.pins.length+Object.keys(cleared.ai).length+Object.keys(cleared.traces).length,0)
})
test('byte pressure keeps protected and most important entries',()=>{
 const rows=Array.from({length:15},(_,i)=>story(i,i/5))
 const out=c.pruneStories({items:rows,pins:[story(99,70)]},now,new Set([rows[14].url]),600)
 assert(out.items.some(r=>r.url===rows[14].url))
 assert.equal(out.pins.length,1)
 assert(c.newsBytes(out)-c.newsBytes({...out,items:[]})<=600)
})
test('refresh and favorite writes share the latest state',async()=>{
 c.saveNewsCache=async()=>{}
 c.story=story(12)
 c.refreshSources=async()=>({items:[story(11)],config:{},reports:[]})
 await Promise.all([c.refreshNews({}),c.commitNews(()=>vm.runInNewContext('togglePin(newsData,story)',c))])
 assert.equal(vm.runInNewContext('newsData.pins.length+newsData.items.length',c),2)
})
