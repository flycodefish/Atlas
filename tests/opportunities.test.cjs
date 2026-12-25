const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const path=['R'],quote='The dataset was limited to one environment.'
const papers=[1,2,3].map(i=>({title:'Test '+i,year:2020+i,doi:'10.1/'+i,rank:'相关',authors:[],abstract:quote+' Study '+i,notes:'SECRET',paths:[path]}))
const s={path,step:5,topics:[],blocked:[],papers,bound:'local',model:'test',enabled:true}
let requests=0
const item={kind:'共同局限',question:'test?',reason:'reason',test:'test',caution:'caution',evidence:[{id:1,quote},{id:2,quote}]}
const c={s,crypto,structuredClone,Event,send:async()=>{},endpoint:()=>s.bound,chat:async prompt=>{requests++;assert(!prompt.includes('SECRET'));return JSON.stringify({items:[item]})}}
for(const n of ['workspace','library','detail','scholars','lenses','research'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
c.document={dispatchEvent(){}}
const sources=c.opportunityInput([...papers,papers[0],{...papers[1],doi:'other',rank:'候选'}])
assert.equal(sources.length,3)
for(const e of [{id:9,quote},{id:1,quote},{id:2,quote:'This text is invented.'}]){
 assert.throws(()=>c.parseOpportunities(JSON.stringify({items:[{...item,evidence:[{id:1,quote},e]}]}),sources))
}
;(async()=>{
 await Promise.all([c.discoverOpportunities(path,papers),c.discoverOpportunities(path,papers)])
 await c.discoverOpportunities(path,[...papers].reverse())
 assert.equal(requests,1)
 assert.equal(c.unpack(c.portable(s)).opportunities[0].items[0].evidence.length,2)
 assert.equal(s.personal,undefined)
 papers[0].abstract+=' Additional result.'
 await c.discoverOpportunities(path,papers)
 assert.equal(requests,2)
 await assert.rejects(c.discoverOpportunities(path,[papers[1]]))
 const [a,b,d]=papers
 const bridge={...d,_id:undefined,doi:'10.1/bridge',versionDois:[b.doi],paths:[['Other']]}
 a.versionDois=[bridge.doi]
 s.papers.push(bridge)
 const linked=c.questionSources([a,b],s.papers)
 assert.equal(linked.length,1)
 assert.equal(linked[0].key,b.doi)
 await assert.rejects(c.discoverOpportunities(path,[a,b]),/独立成果/)
 assert.equal(requests,2)
 assert.equal(c.questionSources([d,{...d,doi:'10.1/copy'}],s.papers).length,1)
 assert.equal(c.questionSources([d,{...d,uid:'other',abstract:'Different text.'}],s.papers).length,1)
 const sample=c.questionSources([a,b,d],s.papers)
 assert.equal(sample.length,2)
 const parsed=c.parseOpportunities(JSON.stringify({items:[item,{...item,question:' TEST？ '},{...item,question:'这一问题无人研究？'}]}),sample)
 assert.equal(parsed.items.length,1)
 assert.equal(parsed.skipped,2)
 assert.equal(c.parseOpportunities('{"items":[]}',sample).items.length,0)
 const key=c.opportunityKey(path,sample)
 const record={...parsed,model:'fixture',key,at:'today'}
 record.items[0].ignored=true
 s.opportunities=[record]
 const restored=c.unpack(c.portable(s))
 assert.equal(c.cachedQuestions(restored,key,sample).items[0].ignored,true)
 const entry={id:'',title:'test?',kind:'待解问题',opportunityRef:JSON.stringify([key,'test']),refs:[b._id,d._id]}
 assert.throws(()=>c.validateQuestionDraft(restored,path,entry),/已变化/)
 restored.opportunities[0].items[0].ignored=false
 c.validateQuestionDraft(restored,path,entry)
 assert.throws(()=>c.validateQuestionDraft(restored,path,{...entry,refs:[b._id]}),/依据文献/)
 restored.personal=[{path,entries:[entry]}]
 assert.throws(()=>c.validateQuestionDraft(restored,path,entry),/已保存/)
 restored.opportunities[0].items[0].evidence[0].quote='This text is missing.'
 assert.equal(c.cachedQuestions(restored,key,sample),undefined)
 d.abstract+='x'.repeat(3100)
 const old=c.opportunityKey(path,c.questionSources([a,b,d],s.papers))
 d.abstract+='updated'
 assert.notEqual(c.opportunityKey(path,c.questionSources([a,b,d],s.papers)),old)
 c.chat=async()=>{d.abstract+=' changed while analyzing';return JSON.stringify({items:[item]})}
 await assert.rejects(c.discoverOpportunities(path,[a,b,d]),/已变化/)
 assert.equal(s.opportunities[0].key,key)
 console.log('PASS independent version groups, source revalidation, review state, privacy and empty results')
})()
