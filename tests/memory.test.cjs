const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const values=new Map()
const ctx={crypto:require('node:crypto'),Event,window:new EventTarget(),localStorage:{
 getItem:key=>values.get(key),setItem:(key,v)=>values.set(key,v)
}}
for(const file of ['assistant','memory'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','src',file+'.js'),'utf8'),ctx)
test('local memory create, edit, collision, pause, disable, delete',()=>{
 const text='去中心化联邦学习中的数据调度'
 ctx.saveMemory({text,kind:'研究进度'})
 const row=ctx.readMemories().items[0]
 assert.throws(()=>ctx.saveMemory({kind:'偏好',text:' '+text}))
 ctx.saveMemory({...row,text:text+'已完成'})
 const query='结合我的研究，数据调度下一步怎么做？'
 const selected=()=>ctx.matchMemories(query,ctx.readMemories())
 assert.equal(selected()[0].text,text+'已完成')
 ctx.writeMemories(d=>d.items[0].paused=true)
 assert.equal(selected().length,0)
 ctx.writeMemories(d=>{d.items[0].paused=false;d.enabled=false})
 assert.equal(selected().length,0)
 ctx.writeMemories(d=>d.items=[])
 assert.equal(ctx.readMemories().items.length,0)
})
test('normal queries, explicit refusal, off-topic requests and implicit style',()=>{
 const data={enabled:true,items:[{text:'数据调度项目 PRIVATE',kind:'研究经历'},{text:'推导公式时请逐步解释',kind:'偏好'}]}
 const pick=q=>ctx.matchMemories(q,data)
 for(const q of ['数据调度是什么？','帮我解释数据调度','不参考记忆，请给出数据调度建议','请给我具身智能的研究建议'])assert.equal(pick(q).length,0)
 assert.equal(pick('数据调度下一步怎么做？')[0].mode,'仅隐式参考')
 assert.equal(pick('结合我的工作提出数据调度建议')[0].mode,'按需说明')
 assert.equal(pick('解释公式推导')[0].kind,'偏好')
 assert.match(ctx.researchAnswerPrompt('local','数据调度建议',[],[],true,{},pick('数据调度建议')),/不能替代样本决策/)
 assert.doesNotMatch(ctx.researchAnswerPrompt('local','数据调度是什么？',[],[],false,undefined,pick('数据调度是什么？')),/PRIVATE/)
})

test('explicit research experience and concept explanation use different cues',()=>{
 const data={enabled:true,items:[{kind:'研究经历',text:'完成 DRIFT 分组研究'},{kind:'偏好',text:'先讲直观思想，再介绍数学公式'}]}
 const history=ctx.matchMemories('根据我之前的研究经历，我还有哪些值得继续探索的方向？',data)
 assert.equal(history[0].kind,'研究经历')
 const question='帮我解释梯度偏差的产生原因。'
 const style=ctx.matchMemories(question,data)
 assert.equal(style.length,1)
 assert.equal(style[0].mode,'仅隐式参考')
 assert.match(ctx.adviceIntent(question),/概念解释/)
})
