const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const c={URL}
for(const f of ['library','detail','research','news'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',f+'.js'),'utf8'),c)
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src/SearchTrial.tsx'),'utf8').split('\n}')[0]+'\n}',c)
const quote='We released this model for developers today.'
const report={title:'OpenAI releases GPT-7',url:'https://techcrunch.com/private',sources:['TechCrunch AI'],summary:'The company says the model will be available today.',date:Date.now()}
const event=c.newsEvents([report])[0],cfg={search:{mode:'mix'}}
test('free reading stays local before model call, search failure retains coverage',async()=>{
 let calls=0
 c.meteredTool=async()=>{calls++;throw Error('budget')}
 const free=await c.traceMaterials(event,{})
 assert.equal(calls,0)
 assert.equal(free.inputs.length,1)
 assert.ok(!c.tracePrompt(free.inputs).includes('private'))
 const fallback=await c.traceMaterials(event,cfg)
 assert.equal(calls,1)
 assert.match(fallback.note,/预算/)
 assert.equal(fallback.inputs[0].source,'techcrunch.com')
})
test('only fetch exact issuer/version and bind quotations to their own source',async()=>{
 const calls=[]
 c.meteredTool=async(_,op,value)=>{
  calls.push([op,value])
  if(op==='fetch')return {content:quote.repeat(3)}
  return {results:[{title:'Introducing GPT-7',url:'https://openai.com.example.org/fake'},
   {title:'Introducing GPT-7 mini',url:'https://openai.com/mini'},
   {title:'Introducing GPT-7',url:'https://openai.com/right',snippet:quote}]}
 }
 const {inputs}=await c.traceMaterials(event,cfg)
 assert.equal(calls.length,2)
 assert.equal(calls[1][1],'https://openai.com/right')
 assert.equal(inputs[0].kind,'正文片段')
 const parse=id=>c.parseTrace(JSON.stringify({points:[{id,quote,text:'发布方表示今天开放。',url:'fake'}],limits:'未验证'}),inputs)
 assert.equal(parse(1).points[0].url,calls[1][1])
 assert.throws(()=>parse(2),/核对/)
 assert.throws(()=>parse(3),/核对/)
})
test('desktop bundle stores a single-source reading and rejects changed reports',async()=>{
 const js=fs.readFileSync(require('node:path').join(__dirname,'..','dist/shell.js'),'utf8')
 const run=js.slice(js.indexOf('async function readTrace('),js.indexOf('function TraceReading('))
 const data={config:{},items:[report]}
 let saves=0
 const ctx={...c,newsData:data,newsWriting:'',newsRunning:false,newsProblem:'',newsChanged(){},s:{model:'test',bound:'mock'},newsModelID:()=>1,endpoint: ()=>'mock',commitNews:async build=>{ctx.newsData=build();saves++},
 modelResponse:async()=>({choices:[{message:{content:JSON.stringify({points:[{id:1,text:'媒体报道',quote:report.summary}],limits:'未核实'})}}]})}
 ctx.atlasLocale=require('./helpers/zh-locale.cjs')
 vm.runInNewContext(run,ctx)
 await ctx.readTrace(event)
 assert.equal(saves,1,ctx.newsProblem)
 assert.equal(ctx.newsData.traces[c.eventStamp(event)].points[0].url,report.url)
 ctx.newsData.items=[]
 await ctx.readTrace(event)
 assert.equal(saves,1)
 assert.match(ctx.newsProblem,/已变化/)
})
