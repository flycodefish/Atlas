const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const c={}
for(const n of ['library','scholars','lenses'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
const works=[2019,2022,null,2023].map((year,i)=>({_id:String(i),doi:'10.1/'+i,year,authors:['A','B'],date:'2026/10/0'+(i+1),rank:i===3?'候选':'相关',paths:[['R','B'],['R','A','C']]}))
works[1].citationLinks=[{doi:'10.1/0',direction:'引用它'}]
const state={path:['R','A'],topics:[['R','D']],papers:works}
const scope=c.mapIndex(state,false,'pub',0)
assert.equal(scope.items.length,3)
assert.equal(scope.unknown,1)
assert.equal(scope.get(['R','A']).papers.size,3)
assert.equal(c.mapIndex(state,true,'pub',0).get(['R']).papers.size,3)
assert.equal(c.mapIndex(state,true,'pub',2020).items.length,1)
assert.equal(c.mapIndex(state,true,'added',20261002).items.length,2)
assert.equal(c.relationships('author',scope.graph.ranking)[0][2],3)
assert.equal(c.relationships('paper',works)[0].join(','),'1,0,1')
console.log('PASS map scopes, dates, authors, citation direction, unique counts')

// A fractional scroll retains both boundary rows and no more than two buffers per side.
for(const span of [0,22,130,308,770]){
 const start=c.branchWindow(1000,span,65,-10)
 assert.equal(start.first,0)
 assert.equal(start.offset,0)
 for(const position of [0,.5,58.2,998,Infinity]){
  const range=c.branchWindow(1000,span,65,position)
  assert.ok(range.end-range.first<=range.capacity+5)
  assert.ok(range.first<=range.offset&&range.end>=range.offset+range.capacity)
  assert.ok(range.first>=0&&range.end<=1000)
 }
 assert.equal(c.branchWindow(1000,span,65,Infinity).end,1000)
}
assert.equal(c.branchWindow(11,511,511/9,0).capacity,10)

const interval=c.mapIndex(state,false,'pub',2022,2022)
assert.deepEqual([...interval.items], [works[1]])
assert.equal(interval.years.join(','),'2019,2022')
assert.equal(interval.unknown,1)
assert.equal(c.mapIndex(state,false,'pub',0,2020).items.length,1)
assert.equal(c.mapIndex(state,false,'pub',0,2024).items.length,0)
assert.equal(c.mapIndex(state,false,'added',20261003,20261002).items.length,2)
assert.equal(c.timeScope({since:2020,until:2022}),'2020 至 2022')
