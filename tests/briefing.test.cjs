const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={crypto,URL,structuredClone}
for(const f of ['workspace','library','scholars','detail','lenses','research','news','updates','briefing'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const day=86400000,now=Date.UTC(2026,11,25,12),path=['Research','FL'],doi='10.1/test',aliases=new Map()
const state={step:5,path,topics:[path],papers:[],blocked:[]}
state.papers.push({title:'FL results',rank:'相关',paths:[path],authors:['Lee'],abstract:'original',doi})
c.ensureIds(state)
state.researchUpdates={known:[],rows:[{paper:state.papers[0]._id,question:'',stamp:'past',at:now-500,read:false,status:'待处理'}]}
state.radar={items:[{at:new Date(now-600).toISOString(),from:['Lee'],title:'FL results',published:'2026-12-24',doi,unread:true}],runs:[]}
const item={title:'FL article',summary:'An experiment',date:now-5*day,foundAt:now-100,url:'https://example.org/a',doi}
const news={items:[item,{...item,doi:'',url:'https://example.org/b',foundAt:now-day},{...item,doi:'',url:'https://example.org/c',foundAt:now+1}]}
const make=(time,hours=24,manual=false)=>c.makeBrief(state,news,aliases,hours,manual,time)
assert.equal(c.briefDue(state,now),false)
state.briefing=make(now)
const first=state.briefing.issues[0]
assert.equal(first.groups.length,1)
assert.equal(first.groups[0].length,2)
assert.equal(c.issueRows(state,news,aliases,first)[0][0].kind,'匹配新闻')
assert.equal(c.validBriefing(state.briefing),true)
assert.equal(c.validBriefing({...state.briefing,hours:1}),false)
assert.equal(c.unpack(c.portable(state)).briefing.cursor,now)
assert.equal(c.briefDue(state,now+day-1),false)
assert.equal(c.briefDue(state,now+day),true)
state.briefing=make(now+500,168,true)
assert.equal(state.briefing.cursor,now)
assert.equal(state.briefing.hours,24)
assert.equal(state.briefing.issues[0].groups.length,3)
state.briefing=make(now+4*day)
assert.equal(state.briefing.issues[0].from,now)
assert.equal(state.briefing.issues[0].groups.length,1)
assert.equal(c.briefDue(state,now+4*day),false)
assert.equal(make(now+5*day).issues[0].groups.length,0)
state.papers[0].abstract='revised'
assert.equal(c.issueRows(state,news,aliases,first)[0].length,1)
assert.equal(c.issueRows(state,{items:[]},aliases,first).length,0)
for(let i=0;i<10;i++)state.briefing=make(now+(6+i)*day,168,true)
assert.equal(state.briefing.issues.length,8)
assert.equal(c.briefDue({...state,step:2},now+100*day),false)
const fresh={...item,foundAt:now+100,sources:['RSS'],authors:[]}
assert.equal(c.mergeNews([fresh],[{...fresh,foundAt:now}])[0].foundAt,now)
