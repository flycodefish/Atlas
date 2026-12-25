const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const c={}
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src','news.js'),'utf8'),c)
const item={title:'Robot model',summary:'The robot predicts future states before choosing actions.',private:'secret',url:'hidden'}
test('only article material, selected words and three recent turns leave the app',()=>{
 const turns=Array.from({length:5},(_,i)=>({question:'turn'+i,selection:'selection'+i,reply:{background:'answer'+i}}))
 const messages=c.storyMessages(item,turns,'next','x'.repeat(900))
 assert.equal(messages.length,9)
 assert.equal(JSON.parse(messages.at(-1).content).selection.length,600)
 assert.match(JSON.stringify(messages),/answer4/)
 assert.doesNotMatch(JSON.stringify(messages),/selection1|turn0|secret|hidden/)
})
test('article claims require exact evidence, general explanations remain separate',()=>{
 const quote='predicts future states'
 const parse=o=>c.parseStoryReply(JSON.stringify(o),item)
 assert.equal(parse({answer:'ok',quote}).quote,quote)
 assert.equal(parse({background:'general example'}).answer,'')
 assert.throws(()=>parse({answer:'invalid',quote:'not found in material'}))
 assert.throws(()=>parse({}))
})
