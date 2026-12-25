const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const src=fs.readFileSync(require('node:path').join(__dirname,'..','src','app.js'),'utf8')
let pending,shown=0,ended=0
const ctx={
 setTimeout(fn,ms){assert.equal(ms,220);pending=fn;return 1},
 clearTimeout(){pending=null},
 showAIWait(label){assert.equal(label,'等待测试');shown++;return ()=>ended++},
 modelResponse:async()=>42
}
vm.runInNewContext(src.slice(src.indexOf('async function requestAI('),src.indexOf('async function modelResponse(')),ctx)
const run=()=>ctx.requestAI('local','chat','','等待测试')
;(async()=>{
 assert.equal(await run(),42)
 assert.equal(pending,null)
 assert.equal(shown,0)
 const slow=run()
 pending()
 assert.equal(await slow,42)
 assert.equal(ended,1)
 ctx.modelResponse=async()=>{throw Error('offline')}
 const error=run()
 pending()
 await assert.rejects(error,/offline/)
 assert.equal(shown,2)
 assert.equal(ended,2)
 console.log('PASS AI feedback lifecycle')
})()
