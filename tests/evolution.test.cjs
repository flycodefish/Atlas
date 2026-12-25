const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const path=['R'],quote='We measure communication cost on CIFAR.'
const papers=[2019,2022,2024,null].map((year,i)=>({title:'Study '+i,year,doi:'10.1/'+i,authors:['Lee'],rank:'相关',paths:[path],abstract:quote}))
const [a,b,d,u]=papers
a.citationLinks=[{direction:'参考文献',doi:b.doi,title:b.title}]
b.citationLinks=[{direction:'引用它',doi:a.doi,title:a.title}]
const s={path,step:5,topics:[],papers,blocked:[]}
let saved
const c={crypto,s,structuredClone,Event,send:async(_,data)=>{saved=JSON.parse(data)}}
for(const f of ['workspace','library','detail','scholars','research'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
c.document={dispatchEvent(){}}
const graph=()=>c.evolutionData(papers,[{name:'Route',kind:'method',papers:new Set([d,u,b,a])}])
const rows=graph().links
assert.equal(rows.length,3)
assert.equal(rows[0].source,a)
assert.equal(rows[0].target,b)
assert.equal(rows[2].target,d)
assert(!rows.some(e=>e.target===u||e.source===u))
a.analysis=c.parseAnalysis(JSON.stringify({fields:[{label:'研究问题',text:'Cost',quote}]}),a,'demo')
assert.equal(c.comparisonField(a,'研究问题').missing,'待审核')
assert.equal(c.comparisonField(a,'研究问题',true).quote,quote)
a.analysis.fields[0].status='已采纳'
assert.equal(c.comparisonField(a,'研究问题').text,'Cost')
a.abstract+=' New evidence'
assert.equal(c.comparisonField(a,'研究问题').missing,'内容已变化')
;(async()=>{
 await assert.rejects(c.saveRelation(a,b,'继承','invalid'))
 await assert.rejects(c.saveRelation(b,a,'交叉',''))
 await c.saveRelation(b,a,'改进','Table 1')
 assert.equal(saved.papers[1].lineage[0].note,'Table 1')
 assert.equal(graph().links.filter(e=>e.manual).length,1)
 await c.saveRelation(b,a,'改进','Table 2')
 assert.equal(c.unpack(c.portable(s)).papers[1].lineage[0].note,'Table 2')
 assert.equal(b.lineage.length,1)
 await c.saveRelation(b,a,'改进','',true)
 assert.equal(graph().links.length,3)
 console.log('PASS chronology, source direction, matrix freshness and relation roundtrip')
})()
