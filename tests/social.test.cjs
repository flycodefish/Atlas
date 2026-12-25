const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const c={URL}
for(const name of ['library','detail','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',name+'.js'),'utf8'),c)
const social={priority:'@thsottiaux @THSOTTIAUX',regular:'karpathy,thsottiaux',auto:true,resets:true}
const config=c.newsSettings('','',6,['openai'],social)
assert.equal(config.social.priority.length,1)
assert.equal(config.social.regular.length,1)
assert.throws(()=>c.socialSettings({priority:'https://fake.org'}))
assert.throws(()=>c.socialSettings({priority:'../user'}))
const now=Date.now()
const make=(name,url,title)=>c.newsItem(name,title,url,new Date(now).toISOString(),'','')
const post=make('X · @thsottiaux','https://teapawt.org/thsottiaux/status/123','Reset landing tomorrow')
const source=c.socialSources(config)[0]
assert.equal(c.socialRows([post],source)[0].url,'https://x.com/thsottiaux/status/123')
assert.throws(()=>c.socialRows([{...post,url:'https://teapawt.org/other/status/123'}],source))
assert.equal(c.resetSignal(post),'重置预告')
assert.equal(c.resetSignal({...post,title:'No reset tomorrow'}),'')
assert.equal(c.resetSignal({...post,title:'Reset tomorrow?'}),'')
assert.equal(c.resetSignal({...post,sources:['X · @random']}),'')
assert.equal(c.recentReset([post],now+86400000),undefined)
const done={...post,title:'Back to 100%.',date:now+1}
assert.equal(c.recentReset([post,done],now+2),done)
async function check(){
 let fail=false
 const calls=[]
 c.fetchNewsXML=async(url,_,name)=>{
  calls.push(name)
  if(name===source.name){if(fail)throw Error('HTTP 429');return [post]}
  return [make(name,name==='GPT Resets'?'https://gpt-resets.com/resets/2026-12-19':name==='OpenAI'?'https://openai.com/blog':'https://teapawt.org/karpathy/status/345','News')]
 }
 const data=await c.refreshSources(config,{items:[]},true,now)
 assert.equal(data.items.length,4)
 assert.equal(c.socialDue(data,now+599999).length,0)
 assert.equal(c.socialDue(data,now+600000).length,2)
 assert.equal(c.socialDue(data,now+3600000).length,3)
 fail=true;calls.length=0
 const next=await c.refreshSources(config,data,false,now+600000)
 assert.deepEqual(calls,[source.name,'GPT Resets'])
 assert.equal(next.attempt,now)
 assert.equal(next.reports.length,4)
 assert.equal(next.items.length,4)
 assert.equal(next.reports[0].error,'HTTP 429')
 assert.equal(c.ordinaryDue(next,now+21600000),true)
 const manual={...config,social:{...config.social,auto:false}}
 assert.equal(c.socialDue({...next,config:manual},now+86400000).length,0)
 const disabled=c.newsSettings('','',6,['openai'])
 assert.equal(c.savedNews(next,disabled).items.length,1)
 assert.equal(c.ordinaryDue({config:c.newsSettings('','',6,[],social)},now),false)
}
check().catch(e=>{console.error(e);process.exitCode=1})
