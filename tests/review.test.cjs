const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={}
for(const n of ['personal','detail','scholars'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
const quote='This is evidence from the paper.'
const papers=Array.from({length:14},(_,i)=>({year:2000+i,abstract:i?quote+'x'.repeat(4000):'',title:'Title '+i,notes:'private'}))
const {list,missing}=c.reviewSources({papers:new Set(papers.slice(0,12))},{papers:new Set(papers.slice(11))})
assert.equal(missing,1)
assert.equal(list.length,8)
assert.equal(list[0].abstract.length,3000)
assert.equal(list[1].year,2013)
assert.equal(list[2].side,2)
assert(!c.reviewPrompt(['x','y'],list).includes('private'))
const item={kind:'技术演进',text:'趋势',evidence:[{id:1,quote},{id:2,quote}]}
const wrong=[{...item,evidence:[{id:1,quote}]},{...item,evidence:[{id:88,quote}]},{...item,kind:'研究机会',evidence:[{id:1,quote:'not in this paper'}]}]
assert.equal(c.checkedReview(JSON.stringify({items:[item,...wrong]}),list).skipped,3)
assert.throws(()=>c.checkedReview(JSON.stringify({items:wrong}),list))
assert.throws(()=>c.checkedReview('bad',list))
console.log('PASS abstract review')
