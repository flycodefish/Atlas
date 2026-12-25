const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
function setup(){
 let saved
 const c={localStorage:{getItem:()=>saved,setItem:(_,v)=>{saved=v}},console:{warn(){}}}
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src','activity.js'),'utf8'),c)
 return c
}
test('activity migrates legacy renames once and applies newest-first limits',()=>{
 const c=setup(),old={mapLog:[{at:'2026-01-01',from:['X'],to:['Y']}]}
 c.migrateActivity(structuredClone(old))
 c.migrateActivity(old)
 assert.equal(old.mapLog,undefined)
 const data=c.readActivity()
 assert.equal(data.limit,1000)
 assert.equal(data.rows.length,1)
 assert.match(data.rows[0].message,/X → Y/)
 data.limit=2
 c.storeActivity(data)
 for(const text of ['a','b','c'])c.recordActivity('地图',text)
 assert.equal(c.readActivity().rows.map(r=>r.message).join(','),'c,b')
})
test('log storage failure never blocks an operation or discards unmigrated history',()=>{
 const c=setup(),old={mapLog:[]}
 c.localStorage.setItem=()=>{throw Error('quota')}
 c.recordActivity('系统','启动')
 c.migrateActivity(old)
 assert.ok(old.mapLog)
})
