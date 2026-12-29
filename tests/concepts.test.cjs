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
require('node:test')('group navigation deduplicates edges and keeps the AI scope on the selected group',()=>{
 const groups=[{kind:'problem',name:'漂移',groups:['异构']},{kind:'problem',name:'学习率？',groups:['异构']},{kind:'method',name:'SGD',groups:['优化','训练']}]
 const overview=ctx.groupedConcepts(data,groups,'problem')
 const parent=[...overview.nodes.values()].find(n=>n.children)
 assert.equal(parent.children.length,2)
 assert.equal(parent.papers.size,1)
 const links=overview.edges.filter(e=>[e.a,e.b].includes(parent)&&[e.a,e.b].some(x=>x.kind==='method'))
 assert.equal(links.length,1)
 assert.equal(links[0].papers.size,1)
 const methods=ctx.groupedConcepts(data,groups,'method')
 assert.equal([...methods.nodes.values()].filter(n=>n.children).length,2)
 const scoped=ctx.exploreContext({index:{root:['R'],items:[p,b]},concepts:data,lens:'problem',labelGroup:'异构'})
 assert.equal(scoped.papers.length,1)
 assert.equal(scoped.papers[0],p)
 assert.match(scoped.prompt,/本地/)
 assert.ok([...data.nodes.values()].some(n=>n.name==='漂移'))
})

require('node:test')('problem and method maps paginate independently, including an empty side',()=>{
 const info={insertAdjacentHTML(){}},hint={}
 Object.assign(ctx,{palette:{nodes:['green','','','blue']},s:{},btn:()=>'', $:id=>id==='#info'?info:hint})
 function draw(lens,concepts){
  const nodes=[]
  const node=(path,x,y,style,color,parent,label,click)=>{
   nodes.push({path,label,click})
   return {b:{classList:{toggle(){}}}}
  }
  ctx.drawConcepts({lens,concepts,pinned:[]},node,all=>all,1000,300,80,520)
  return nodes
 }
 const onlyQuestions=ctx.conceptIndex([{...p,concepts:{},tags:['问题：漂移']}],[],['R'],false)
 assert.equal(draw('problem',onlyQuestions)[0].label,'漂移 · 1')
 const empty=draw('method',onlyQuestions)
 assert.equal(empty.length,1)
 assert.match(empty[0].label,/暂无技术路线标注/)
 assert.equal(typeof empty[0].click,'function')
 const onlyMethods=ctx.conceptIndex([{...p,tags:[]}],[],['R'],false)
 assert.match(draw('problem',onlyMethods)[0].label,/暂无研究问题标注/)
 assert.deepEqual(draw('method',data).map(x=>x.label),['SGD · 1'])
 assert.equal(draw('problem',data).length,2)
 assert.ok(draw('problem',data).every(x=>x.path[1]==='problem'))
 assert.equal(data.edges.some(e=>e.a.kind==='problem'&&e.b.kind==='method'||e.a.kind==='method'&&e.b.kind==='problem'),true)
})
