const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const ctx={}
for(const file of ['library','lenses','concepts'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',file+'.js'),'utf8'),ctx)
const p={doi:'10.1/a',title:'A',paths:[['R','FL','one'],['R','FL','two']],tags:['问题：漂移','method:SGD'],concepts:{method:['SGD']}}
const qs=[{status:'待审',ids:[p.doi],path:['R','FL'],name:'未确认'},{status:'已采纳',ids:[p.doi],path:['R','FL'],name:'学习率？'}]
const data=ctx.conceptIndex([p],qs,['R','FL'],false)
assert(![...data.nodes.values()].some(x=>x.name==='未确认'))
assert([...data.nodes.values()].some(x=>x.name==='学习率？'))
assert(data.edges.some(e=>e.a.kind==='field'&&e.b.kind==='field'))
assert(data.edges.every(e=>e.papers.size===1))
assert([...ctx.conceptIndex([p],qs,['R'],true).nodes.values()].every(x=>x.papers.size===0))
console.log('PASS question-method connections, accepted only, per-paper deduplication and demo isolation')
for(const file of ['detail','research'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',file+'.js'),'utf8'),ctx)
const quote='We use SGD for this problem.'
const b={doi:'10.1/b',title:'B',paths:[['R','FL']],abstract:quote,concepts:{problem:['漂移','成本'],method:['sgd']}}
b.analysis={key:ctx.paperKey(b),fields:[
 {label:'技术路线',text:'SGD',quote,status:'已采纳'},
 {label:'研究问题',text:'缺证据',quote:'other text',status:'已采纳'},
 {label:'研究问题',text:'待审问题',quote,status:'待审'}]}
const roots=['R','FL']
const build=()=>ctx.solutionIndex(ctx.conceptIndex([p,b,{...p},{...b,doi:'10.1/c',rank:'候选'}],qs,roots,false))
const matrix=build()
assert.equal(matrix.paired.size,2)
assert.equal(matrix.pending.length,2)
assert.equal(matrix.method.length,1)
assert.equal(matrix.method[0].links.length,3)
assert.equal(matrix.problem.find(r=>r.node.name==='漂移').links[0].papers.length,2)
assert.ok([...matrix.method[0].node.proof.get(b)].some(t=>t.includes(quote)))
b.abstract='Changed'
assert.equal(build().pending.length,1)
assert.ok(![...build().method[0].node.proof.get(b)].some(t=>t.includes(quote)))
