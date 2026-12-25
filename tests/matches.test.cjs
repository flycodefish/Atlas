const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={crypto,structuredClone}
for(const f of ['workspace','library','detail','scholars','lenses','research','concepts','personal'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const base=['R','AI','FL'],peer=['R','AI','Agents'],outer=['R','Other'],elsewhere=['R','Else']
const papers=[base,peer,outer,elsewhere].map((path,i)=>({doi:'10.1/'+i,title:'Study '+i,authors:['Lee'],rank:'相关',year:2024,paths:[path],concepts:{problem:['Question '+i],method:[]}}))
let s=c.ensureIds({step:5,path:['R'],topics:[],blocked:[],papers})
function matches(state=s){return c.directionMatches(state,c.mapIndex(state,true,'pub',0)).matches}
assert.equal(matches().length,0)
s=c.personalChange(s,base,{level:3})
s=c.personalChange(s,outer,{follow:true})
assert.equal(matches().map(r=>r.kind).join(),'深耕型,拓展型,探索型')
assert.equal(matches({...s,portrait:{interests:'Else'}}).length,4)
assert.equal(matches({...s,papers:[]}).length,0)
assert.equal(matches(c.personalChange(s,base,{level:0})).length,1)
s.papers[0].paths.push(elsewhere)
assert.equal(matches().find(r=>r.path.at(-1)==='Else').shared.length,1)
s.papers[0].concepts.problem.push('Question 0')
assert.equal(matches()[0].questions.length,1)
const p=s.papers[0]
s={...s,papers:[{...p,concepts:{problem:[],method:[]}}]}
s.suggestions=[{kind:'problem',status:'待审',path:base,name:'Pending?',ids:[c.workId(p)]}]
assert.equal(matches().length,0)
s=c.personalChange(s,base,{entry:{body:'Details',kind:'待解问题',title:'What?',refs:[p._id],next:'',stage:'待验证'}})
assert.equal(matches().length,1)
s.personal.find(r=>r.level===3).entries[0].stage='已搁置'
assert.equal(matches().length,0)
s.suggestions[0].status='已采纳'
assert.equal(matches().length,1)
assert.equal(matches({...s,papers:[{...s.papers[0],rank:'候选'}]}).length,0)
assert.equal(c.directionMatches(s,c.mapIndex(s,true,'pub',2023)).matches.length,0)
s={...s,personal:[],topics:[],portrait:{interests:'Pending'},papers:[{...s.papers[0],paths:[[...base,'Pending?']]}]}
assert.equal(matches()[0].path.at(-1),'FL')
