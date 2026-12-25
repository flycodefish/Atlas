const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test')
const ctx={URL}
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src','news.js'),'utf8'),ctx)
const code=fs.readFileSync(require('node:path').join(__dirname,'..','dist/shell.js'),'utf8')
vm.runInNewContext(code.slice(code.indexOf('function trialResults'),code.indexOf('function SearchTrial')),ctx)
test('search trial hides invalid links and merges tracking variants',()=>{
 const row={url:'https://example.org/a',title:'test',snippet:'abstract',rerank_score:2}
 const hits=ctx.trialResults({results:[row,{...row,url:row.url+'?utm_source=other'},{...row,url:'javascript:alert(1)'}]})
 assert.equal(hits.length,1)
 assert.equal(hits[0].summary,'abstract')
 assert.equal(hits[0].date,0)
 assert.throws(()=>ctx.trialResults({}))
})
test('search and fetch stay separate from chat and hide error payloads',async()=>{
 ctx.send=async(op,value)=>{
  assert.equal(op,'ds-fetch')
  assert.deepEqual(JSON.parse(value),['https://example.org/',''])
  return JSON.stringify({status:200,body:JSON.stringify({content:'text'})})
 }
 assert.equal((await ctx.trialRequest('fetch','https://example.org/')).content,'text')
 ctx.send=async()=>JSON.stringify({status:401,body:'secret'})
 await assert.rejects(ctx.trialRequest('search','AI'),e=>e.message.includes('401')&&!e.message.includes('secret'))
})
