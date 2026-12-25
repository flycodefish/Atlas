const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const c={crypto}
for(const file of ['workspace','personal'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',file+'.js'),'utf8'),c)
const p=['R','A','B'],other=['R','C','B']
let state={step:5,path:p,topics:[],papers:[],blocked:[]}
state=c.personalChange(state,p,{level:3,follow:true})
assert.equal(c.personalAt(state,other).level,0)
assert.equal(c.personalList(state,'','熟悉').length,1)
const entry={id:'',title:'异构',body:'检查标签偏移',kind:'研究想法',stage:'待验证',next:'对照试验',refs:['original']}
state=c.personalChange(state,p,{entry})
const a=c.personalAt(state,p).entries[0]
assert.equal(c.personalList(state,'对照','待验证').length,1)
state=c.personalChange(state,p,{entry:{...a,stage:'验证中'}})
assert.equal(c.personalList(state,'','待验证').length,0)
assert.equal(c.personalList(state,'偏移','验证中').length,1)
assert.equal(c.personalAt(state,p).entries.length,1)
state=c.unpack(c.portable(state))
assert.equal(c.personalAt(state,p).entries[0].refs[0],'original')
assert.equal(c.personalAt(state,p).entries[0].id,a.id)
assert.throws(()=>c.unpack(c.portable({...state,personal:[{level:9}]})))
state=c.personalChange(state,p,{remove:a.id,follow:false})
assert.equal(c.personalAt(state,p).level,3)
assert.equal(state.topics.length,0)
assert.equal(c.personalAt(state,p).entries.length,0)
assert.throws(()=>c.personalChange(state,p,{entry:{...a,body:'  '}}))
console.log('PASS personal notes, filters, edit, deletion, export and restore')
