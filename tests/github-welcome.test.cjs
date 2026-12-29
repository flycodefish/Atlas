const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test')
const bundle=fs.readFileSync('dist/shell.js','utf8')
const pull=bundle.slice(bundle.indexOf('async function pull()'),bundle.indexOf('async function connect()'))
test('first launch only pulls valid cloud snapshots and keeps local secrets',async()=>{
 const calls=[]
 const c={crypto,TextEncoder,structuredClone,s:{step:0,base:'local'},pendingWrite:null,cfg:{},repo:'me/data',device:'PC',token:{current:{value:'secret'}},
  call:async op=>{calls.push(op);return op==='connect'?'{"id":"1"}':JSON.stringify(c.remote)},
  remember:info=>{c.info=info},snapshotData:JSON.stringify,location:{reload(){calls.push('reload')}},
  send:async(op,data)=>{calls.push(op);c.result=JSON.parse(data)}}
 c.atlasLocale=require('./helpers/zh-locale.cjs')
 vm.runInNewContext(fs.readFileSync('src/workspace.js','utf8')+'\n'+pull,c)
 c.remote=null
 await assert.rejects(c.pull(),/workspace.atlas/)
 c.remote={raw:'invalid'}
 await assert.rejects(c.pull())
 assert.equal(c.result,undefined)
 c.remote.raw=c.portable({step:5,path:['AI'],papers:[],topics:[],blocked:[],base:'foreign'})
 await c.pull()
 assert.equal(c.result.step,5)
 assert.equal(c.result.base,'local')
 assert.equal(c.result.path[0],'AI')
 assert.equal(c.info.base,c.info.cloud)
 assert.deepEqual(calls.slice(-3),['read','sync-restore','reload'])
 assert(!calls.includes('upload'))
})
