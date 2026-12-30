const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={crypto,structuredClone,URL}
for(const f of ['workspace','library','scholars','detail','lenses','personal','research','news','updates'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
const path=['Research','FL'],quote='A synchronized topology reduces the communication burden.'
function paper(title,rank='相关'){return {title,authors:['Lee'],paths:[path],rank,abstract:quote}}
const old=paper('Old work'),fresh=paper('Sparse topology','候选')
let s=c.ensureIds({step:5,path,topics:[path],blocked:[],papers:[old,fresh]})
s=c.personalChange(s,path,{entry:{kind:'待解问题',title:'How does sparse topology affect convergence?',body:'PRIVATE',next:'test',stage:'验证中',refs:[old._id]}})
const store=new Map()
c.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../src/activity.js'),'utf8'),c)
s.researchUpdates={known:[old._id],rows:[{paper:old._id,question:'',stamp:'past',at:1234,read:false,status:'待处理'}]}
c.migrateActivity(s);c.migrateActivity(s)
assert.equal(c.readActivity().rows.length,1)
assert.match(c.readActivity().rows[0].message,/Old work/)
assert.equal(c.unpack(c.portable(s)).researchUpdates.rows.length,1)
c.s=s;c.send=async()=>{}
const next=structuredClone(s)
next.papers[1].rank='核心'
require('node:test')('a confirmed paper logs once without generating changes',async()=>{
 await c.persistLibrary(next)
 await c.persistLibrary(structuredClone(next))
 assert.equal(c.readActivity().rows.length,2)
 assert.match(c.readActivity().rows[0].message,/Sparse topology/)
 assert.equal(c.s.researchUpdates.rows.length,1)
})
