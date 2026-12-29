const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const now=Date.parse('2026-12-20T12:00:00Z')
function setup(){
 const c={structuredClone,window:{},crypto}
 for(const n of ['detail','teams','workspace','library','scholars'])vm.runInNewContext(fs.readFileSync('src/'+n+'.js','utf8'),c)
 const target={ids:['A1'],name:'Alpha',ready:true,members:[{name:'Alpha',author:'A1'}],records:[{paper:{authors:['Alpha','Beta'],paths:[['FL']]}}]}
 c.watchList=()=>[target]
 const state={papers:[],teams:[],blocked:[],path:['FL']}
 const merge=(works,previous=state,errors=[])=>c.watchMerge(previous,new Map([['["A1"]',{works,errors}]]),now)
 return {c,target,merge}
}
const work=i=>({title:'Paper '+i,id:'W'+i,publication_date:'2026-12-18',authorships:[{author:{id:'A1',display_name:'Alpha'}}]})
test('watch pages OpenAlex and keeps partial results on failure',async()=>{
 const {c,target}=setup()
 c.academic=async url=>({results:url.endsWith('page=1')?Array.from({length:50},(_,i)=>work(i)):[work(51)]})
 assert.equal((await c.watchFetch(target,now)).length,51)
 const errors=[]
 c.academic=async url=>{if(url.endsWith('page=1'))return {results:Array.from({length:50},(_,i)=>work(i))};throw Error('429')}
 assert.equal((await c.watchFetch(target,now,errors)).length,50)
 assert.equal(errors.length,1)
})
test('watch retains late author signatures and separates DOI-less papers',()=>{
 const {merge,c}=setup(),w=work(1)
 w.authorships.unshift(...Array.from({length:30},(_,i)=>({author:{id:'A'+(i+3),display_name:'Other'+i}})))
 const next=merge([w,work(2)])
 assert.equal(next.papers.length,2)
 assert.equal(next.papers[0].authors.length,31)
 assert.equal(new Set(c.watchBrief(next).map(r=>r.p.title)).size,2)
 assert.equal(merge([w,work(2)],next).radar.runs[0].count,0)
})
test('arXiv requires corroboration, merges OpenAlex matches and logs partial failures',async()=>{
 const {c,target,merge}=setup()
 const row={url:'https://arxiv.org/abs/2612.12345',authors:['Alpha','Beta'],title:'Paper 3',date:now,summary:'Abstract',doi:''}
 c.fetchNewsXML=async url=>{assert.match(decodeURIComponent(url),/au:"Alpha"/);return [row,{...row,title:'Other',authors:['Alpha','Unknown']}]}
 const works=await c.watchArxiv(target,now,[])
 assert.equal(works.length,1)
 const next=merge(works,undefined,['OpenAlex 429'])
 assert.equal(next.papers[0].abstract,'Abstract')
 assert.equal(next.radar.runs[0].failed.length,1)
 assert.equal(merge([{...work(3),doi:'10.1/test'},...works]).papers.length,1)
 assert.equal(c.watchArxivMatch({...target,key:'team'},row.authors),false)
})
test('notice opens a paper, updates unread after save and dismisses without losing candidates',async()=>{
 const {c}=setup(),buttons=[]
 const p={title:'Example',year:'2026',doi:'',source:'arXiv'}
 const item={key:c.watchPaperKey(p),doi:'',from:['Alpha'],unread:true}
 let opened,closed=false
 Object.assign(c,{s:{papers:[p],radar:{items:[item]}},showPaper:v=>opened=v,
  persistLibrary:async next=>{c.s=next},refreshBadge(){},watchUpdate(){},
  React:{useState:v=>[v,()=>{}],createElement(tag,props){if(tag==='button')buttons.push(props)}}})
 const js=fs.readFileSync('dist/shell.js','utf8')
 c.atlasLocale=require('./helpers/zh-locale.cjs')
 vm.runInNewContext(js.slice(js.indexOf('function WatchNotice('),js.indexOf('function Cover(')),c)
 c.WatchNotice({papers:[p],items:[item],failures:0,close:()=>closed=true})
 assert.equal(buttons.length,3)
 await buttons[0].onClick()
 assert.equal(opened,p)
 assert.equal(c.s.radar.items[0].unread,false)
 buttons[2].onClick()
 assert.ok(closed)
 let reviewed=false
 c.reviewWatchPapers=()=>{reviewed=true}
 buttons[1].onClick()
 assert.ok(reviewed)
 assert.equal(c.s.papers.length,1)
})
