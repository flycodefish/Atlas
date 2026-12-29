const memoryKinds=['个人背景','研究经历','研究进度','偏好','想法与经验']
const memoryKey='atlas.local.memory.v1'

function readMemories(){
 try{
  const raw=localStorage.getItem(memoryKey)
  if(!raw)return {enabled:true,items:[]}
  const data=JSON.parse(raw)
  if(!Array.isArray(data.items)||!data.items.every(x=>x.id&&memoryKinds.includes(x.kind)&&typeof x.text==='string'))throw Error()
  return data
 }catch{return {enabled:false,items:[],unavailable:true}}
}

function writeMemories(change){
 const data=readMemories()
 if(data.unavailable)throw Error('本机记忆不可读，已暂停使用。')
 change(data)
 localStorage.setItem(memoryKey,JSON.stringify(data))
 window.dispatchEvent(new Event('atlas-memory'))
}

function saveMemory(record){
 const text=record.text.trim()
 if(!text||text.length>400||!memoryKinds.includes(record.kind))throw Error('请选择类别并填写 1–400 字。')
 writeMemories(data=>{
  const canonical=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
  if(data.items.some(x=>x.id!==record.id&&canonical(x.text)===canonical(text)))throw Error('这条记忆已存在。')
  const old=data.items.find(x=>x.id===record.id)
  if(record.id&&!old)throw Error('原记录已删除，请重新添加。')
  data.items=data.items.filter(x=>x.id!==record.id)
  data.items.unshift({id:old?.id||crypto.randomUUID(),kind:record.kind,text,paused:old?.paused||false,
   source:old?.source||record.source||'手动添加',updated:Date.now()})
 })
}

function ignorePersonalContext(question){
 return /(?:不要|不必|不用|无需|不想|别|不|避免|忽略|忘掉|撇开|抛开|排除).{0,16}(?:记忆|背景|个人|之前|过去|已有工作|以往|我的|经历|历史)|仅根据论文|只看文献|独立回答|ignore.{0,12}(memory|history)|without.{0,12}(memory|context)/i.test(question)
}

function matchMemories(question,data){
 if(!data.enabled||ignorePersonalContext(question))return []
 const explicit=/(?:结合|考虑|参考|基于|根据|针对|按照).{0,8}(?:我的|我之前|我目前|我过去|个人背景|记忆)|我(?:之前|过去|做过|以前|已经完成|的研究|的工作|的偏好)|适合我/.test(question)
 const advice=/建议|优先验证|值得研究|下一步|改进|研究思路|实验设计|怎么选/.test(question)
 const style=/解释|讲解|通俗|写作|润色|改写|推导/.test(question)
 if(!explicit&&!advice&&!style)return []
 const experience=explicit&&/之前的研究经历|之前.*做过|以往的工作|研究历程|过去的研究/.test(question)
 const terms=assistantTerms(question.replace(/研究|建议|之前|目前|个人|工作|结合|方向|问题|下一步|如何|我的|根据|哪些|什么|需要|已经|解释|一下|请问/g,' '))
 return data.items.filter(x=>!x.paused&&(explicit||advice||x.kind==='偏好'||x.kind==='个人背景')).map(x=>{
  const text=x.text.toLowerCase()
  const matches=terms.filter(t=>text.includes(t))
  const score=matches.length
  const broad=explicit&&terms.length<3&&['研究经历','研究进度'].includes(x.kind)&&/进度|做过|之前|过去|下一步/.test(question)
  const past=experience&&['研究经历','研究进度'].includes(x.kind)
  const teaching=style&&x.kind==='偏好'&&/先讲直观|先讲原理|先直观|通俗易懂/.test(text)&&/解释|讲解|推导/.test(question)
  return {x,score:score+Number(past),eligible:past||teaching||broad||score>=2||matches.some(t=>/^[a-z0-9-]{3,}$/i.test(t))}
 }).filter(r=>r.eligible).sort((a,b)=>b.score-a.score||b.x.updated-a.x.updated)
 .slice(0,3).map(({x})=>({kind:x.kind,text:x.text,mode:explicit?'按需说明':'仅隐式参考'}))
}

function adviceIntent(question){
 if(/解释|为什么|产生原因|是什么|什么是|核心思想/.test(question)&&!/建议|实验设计|优先验证/.test(question)){
  return '这是概念解释。先给直观解释，再按需用简短例子或公式说明原因。允许独立标明基础原理或数学推导，不要把它说成论文结论。只对文献直接支持的部分引用。不要套用研究计划模板，不要自行设定固定条件或决策变量。'
 }
 const axes=[]
 if(/数据调度|样本级|样本调度|采样配额|data scheduling/i.test(question))axes.push('数据调度关注每次训练使用哪些样本、数量及类别构成。选邻、通信时机和混合权重只能作对照，不能替代样本决策。')
 return '先识别当前问题指定的对象、决策变量与固定条件。回答始终围绕这些约束。'+axes.join('')+
 '直接文献不足时明确指出，再提出标注为假设的迁移思路。不要因检索结果偏向其他主题而改变问题。'
}
