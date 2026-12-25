const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={}
for(const n of ['library','scholars','lenses','personal'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
const papers=['AB','A','B','B','C'].map((tags,i)=>({_id:String(i),title:'Paper '+i,doi:'10.1/'+i,authors:[i===0?'Shared only':'Lee'],year:2020+i,rank:i===3?'候选':'相关',paths:[...tags].map(tag=>['R',tag,'sub'])}))
const state={path:['R'],topics:[],papers}
const idx=y=>c.mapIndex(state,true,'pub',y)
const pair=y=>c.crossRows(idx(y),state.path,'').rows[0]
assert.equal(pair(0).shared.length,1)
assert.equal(pair(0).links.length,1)
assert.equal(pair(0).links[0].id,'name:lee')
assert.equal(pair(2021).links.length,0)
assert.equal(pair(0).right.papers.size,2)
assert.equal(c.crossRows(idx(0),['R','missing'],'').rows.length,0)
for(const i of [1,2])papers[i].scholarMeta={authors:[{name:'Lee',id:'A'+i}]}
assert.equal(pair(0).links.length,0)
console.log('PASS cross evidence')
