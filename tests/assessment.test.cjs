const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={crypto,structuredClone}
for(const f of ['workspace','library','detail','scholars','lenses','research','concepts','personal'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const base=['R','AI','FL'],peer=['R','AI','Agents'],outer=['R','Other'],elsewhere=['R','Else']
const papers=[base,peer,outer,elsewhere].map((path,i)=>({doi:'10.1/'+i,title:'Study '+i,authors:['Lee'],rank:'相关',year:2024,paths:[path],concepts:{problem:['Question '+i],method:[]}}))
let s=c.ensureIds({step:5,path:['R'],topics:[],blocked:[],papers})
function matches(state=s){return c.directionMatches(state,c.mapIndex(state,true,'pub',0)).matches}
s=c.personalChange(s,base,{level:3})
const p=s.papers[0],quote='This method requires synchronized clients.'
p.abstract=quote
p.concepts.method=['FedAvg']
s.portrait={skills:'FedAvg,Python',interests:'Question 0',goal:'More data',resources:'GPU'}
const field={label:'主要局限',text:'Limited',quote,basis:'作者明示',status:'已采纳'}
p.analysis={key:c.paperKey(p),fields:[field,{...field,label:'实验数据集',text:'Dataset A'},{...field,label:'评价指标',status:'待审'},{...field,label:'关键假设',basis:'AI 推断'}]}
function assess(){
 const row=matches()[0]
 return c.assessQuestion(s,row,row.questions[0])
}
let a=assess()
assert.equal(a.sources,1)
assert.equal(a.experiments.length,1)
assert.equal(a.experiments[0].p,p)
assert.equal(a.skills.join(),'FedAvg')
assert.equal(a.interests.join(),'Question 0')
assert.equal(a.goals.length,0)
assert.equal(a.assumptions[0].basis,'AI 推断')
assert.match(a.value,/作者明示/)
field.basis='AI 推断'
assert.match(assess().value,/仅有推断/)
for(const status of ['待审','已忽略']){
 field.status=status
 assert.equal(assess().limitations.length,0)
}
field.status='已采纳'
p.abstract='Changed abstract'
assert.equal(assess().experiments.length,0)
assert.equal(assess().limitations.length,0)
assert.equal(assess().assumptions.length,0)
const other=s.papers[1]
other.paths=[base]
other.concepts.problem=['Question 0']
other.abstract='An independent method'
assert.equal(assess().sources,2)
other.versionDois=[p.doi]
assert.equal(assess().sources,1)
s.portrait={}
assert.match(assess().feasibility,/资源待补充/)
p.concepts.method=[]
assert.match(assess().feasibility,/基线方法/)
