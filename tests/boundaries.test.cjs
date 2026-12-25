const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const path=['R'],quote='Clients exchange gradients every round.'
const p={title:'Test',abstract:quote,doi:'10.1/a',authors:['Lee'],paths:[path],rank:'核心'}
const s={path,step:5,topics:[],blocked:[],papers:[p],model:'fixture',enabled:true,bound:'local'}
const c={crypto,structuredClone,Event,s,endpoint:()=>s.bound,document:{dispatchEvent(){},addEventListener(){}},send:async()=>{}}
for(const name of ['workspace','library','detail','research'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',name+'.js'),'utf8'),c)
const label='关键假设',limit='主要局限'
const inferred={label,text:'若连接间歇中断，可能无法按轮交换。',quote,basis:'AI 推断',reason:'每轮交换依赖持续连接。'}
const parse=(fields,unstated=[])=>c.parseAnalysis(JSON.stringify({fields,unstated}),p,s.model)
async function test(){
 assert.throws(()=>parse([{...inferred,reason:''}]))
 assert.throws(()=>parse([{...inferred,quote:'Invented evidence'}]))
 assert.throws(()=>parse([{...inferred,basis:'未知'}]))
 assert.throws(()=>parse([{...inferred,quote:'not in text'}],[label]))
 p.analysis=parse([inferred],[limit])
 assert.equal(c.comparisonField(p,label).missing,'待审核')
 assert.equal(c.comparisonField(p,label,true).reason,inferred.reason)
 assert.equal(c.comparisonField(p,limit).missing,'摘要未提及')
 p.analysis.fields[0].status='已采纳'
 const changed={...p,abstract:quote+' Different context.'}
 assert.equal(c.parseAnalysis(JSON.stringify({fields:[inferred]}),changed,s.model).fields[0].status,'待审')
 const saved=c.unpack(c.portable(c.ensureIds(s))).papers[0]
 assert.equal(c.comparisonField(saved,label).basis,'AI 推断')
 saved.analysis.fields[0].reason=''
 assert.throws(()=>c.unpack(c.portable({...s,papers:[saved]})))
 p.analysis.fields[0].status='已忽略'
 assert.equal(c.comparisonField(p,label,true).text,undefined)
 assert.equal(parse([{...inferred,basis:'作者明示'}]).fields[0].status,'待审')
 const old={label:'技术路线',quote,text:'Gradient exchange',status:'已采纳'}
 p.analysis={key:c.paperKey(p),model:'old',fields:[old]}
 let calls=0
 c.chat=async()=>{calls++;return JSON.stringify({fields:[{...inferred,basis:'作者明示',text:'每轮通信'}],unstated:[limit]})}
 await c.analyzeBounds(p)
 await c.analyzeBounds(p)
 assert.equal(calls,1)
 assert.equal(c.comparisonField(p,old.label).text,old.text)
 assert.equal(c.comparisonField(p,label,true).basis,'作者明示')
 delete p.analysis.fields[1].basis
 p.analysis.fields[1].status='已采纳'
 assert.equal(c.comparisonField(p,label).basis,'来源待核对')
 p.abstract+=' New information.'
 assert.equal(c.comparisonField(p,label).missing,'内容已变化')
 assert.equal(c.comparisonField(p,limit).missing,'内容已变化')
 p.abstract='a'.repeat(9000)
 p.analysis=parse([],[limit,label])
 assert.equal(c.comparisonField(p,limit).missing,'所选摘要片段未提及')
}
test().catch(e=>{console.error(e);process.exitCode=1})
