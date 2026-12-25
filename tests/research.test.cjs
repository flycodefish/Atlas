const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const path=['Research','Training'],quote='We measure communication cost on CIFAR.'
const p={title:'Distributed learning',authors:['Li'],year:2024,doi:'10.1/abc',rank:'核心',paths:[path],abstract:quote}
const s={path,step:5,topics:[],blocked:[],papers:[p],bound:'local',model:'fixture',enabled:true}
let sent=0,stored
const c={s,crypto,structuredClone,Event,endpoint:()=>s.bound,send:async(_,raw)=>{stored=JSON.parse(raw)}}
for(const n of ['workspace','library','scholars','detail','assistant','concepts','lenses','research'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
c.document={dispatchEvent(){}}
c.chat=async prompt=>{
 sent++
 if(prompt.includes('fields'))return JSON.stringify({fields:[{label:'研究问题',text:'通信开销',quote},{label:'技术路线',text:'虚构',quote:'This quote is missing.'}]})
 return JSON.stringify({items:[{text:'成本分析',id:1,quote}]})
}
;(async()=>{
 assert.equal(c.analysisState({}),'缺少摘要')
 assert.equal(c.analysisState(p),'待分析')
 await Promise.all([c.analyzePaper(p),c.analyzePaper(p)])
 assert.equal(sent,1)
 assert.equal(stored.papers[0].analysis.fields.length,1)
 const problems=()=>[...c.conceptIndex([p],[],path,false).nodes.values()].filter(x=>x.kind==='problem')
 assert.equal(problems().length,0)
 await c.storeAnalysis(p,{...p.analysis,fields:p.analysis.fields.map(x=>({...x,status:'已采纳'}))})
 assert.equal(problems().length,1)
 await c.analyzePaper(p)
 assert.equal(sent,1)
 await c.generateProfile(path,[p],'all')
 await c.generateProfile(path,[p],'all')
 assert.equal(sent,2)
 const restored=c.unpack(c.portable(s))
 assert.equal(c.analysisState(restored.papers[0]),'已分析')
 assert.equal(restored.profiles[0].items[0].quote,quote)
 assert.equal(c.editMap(s,{kind:'rename',from:path,to:['Research','Other']}).profiles[0].path[1],'Other')
 p.abstract+=' New results.'
 assert.equal(c.analysisState(p),'内容已变化')
 assert.equal(problems().length,0)
 await c.analyzePaper(p)
 assert.equal(problems().length,1)
 await c.generateProfile(path,[p],'all')
 assert.equal(sent,4)
 assert.equal(s.profiles.length,1)
 assert.throws(()=>c.parseAnalysis('{"fields":[]}',p,'fixture'))
 console.log('PASS extraction, citation checks, approval, deduplication, refresh and migration')
})()
