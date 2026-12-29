function ImportBenchmark({run,mounted,notify}:any){
 const [open,show]=React.useState(false)
 const [changes,edit]=React.useState(new Map())
 const [report,display]=React.useState('')
 const [running,setRunning]=React.useState(false)
 const [saved,status]=React.useState('')
 const cache=React.useRef<any>({key:'',steps:[]})
 const [resume,setResume]=React.useState(false)
 const sample=open?importSample(s):[]
 const paths=open?libraryTree(s).filter(path=>path.length>1&&!managementNode(path)&&!(s.suggestions||[]).some(q=>q.kind==='problem'&&q.status==='已采纳'&&samePath([...q.path,q.name],path))):[]
 async function start(){
  const {model,bound}=s
  const group=sample.map(x=>changes.has(x.id)?{...x,refs:[JSON.parse(changes.get(x.id))]}:x)
  const check=()=>{
   if(!mounted.current||!s.enabled||s.model!==model||s.bound!==bound||endpoint()!==bound)
    throw Error('页面或模型配置已变化，评测停止。')
  }
  check()
  display('');status('')
  const startTime=Date.now()
  const snapshot=structuredClone({papers:s.papers.map(({uid,doi,title,abstract,rank,paths,tags,concepts,year,analysis,authors})=>
   ({uid,doi,title,abstract,rank,paths,tags,concepts,year,analysis,authors:Array.isArray(authors)?authors:[]})),suggestions:s.suggestions,path:s.path,topics:s.topics,folders:s.folders,mapDefinitions:s.mapDefinitions})
  const key=contentKey(JSON.stringify([model,bound,group,snapshot]))
  if(cache.current.key!==key)cache.current={key,steps:[[],[]],lines:null,id:crypto.randomUUID(),events:[]}
  const session=cache.current
  const rounds=[]
  let calls=0
  let stage='检查去重、摘要和 PDF'
  async function saveReport(text,phase){
   const label=phase==='done'?'两轮评测完成，最终报告已保存':phase==='stopped'?'评测中断，已保存部分进度':'评测进行中，已保存进度'

   if(window.atlasChatLog){
    try{
     await send('chat-log',JSON.stringify([session.id,text]))
     status(label+'至 Atlas-Chat-Logs');return
    }catch{}
   }
   try{localStorage.setItem('atlas.importReport',text);status(label+'至本机浏览器存储')}
   catch{status(phase==='running'?'评测进行中，进度暂未保存':'自动保存失败，请复制下方报告')}
  }
  async function checkpoint(event,phase='running'){
   session.events.push(new Date().toLocaleTimeString()+' · '+event)
   const partial=['# Atlas · 导入质量评测（未完成）',new Date().toLocaleString()+' · '+model,
    ...(session.lines||[]),...session.events,
    ...rounds.map((rows,i)=>'\n## 已完成第 '+(i+1)+' 轮\n'+importReport(model,group,rows))].join('\n')
   await saveReport(partial,phase)
   return partial
  }
  try{
  setRunning(true)
  await checkpoint(session.lines?'恢复进度':'开始检查去重、摘要和 PDF')
  if(!session.lines)session.lines=await inspectInputs(snapshot,group,{
   check,progress:label=>{stage=label;notify(label)},fetch:fetchAbstract,
   pdf:window.chrome?.webview&&!window.__TAURI__?p=>send('paper-zotero',JSON.stringify([normDOI(p.doi),p.title])):null
  })
  for(let i=0;i<2;i++){
   const steps=session.steps[i]
   let failedRequest=false
   try{
    const result=await evaluateImports(snapshot,group,async(prompt,label)=>{
     stage='第 '+(i+1)+' / 2 轮 · '+label
     check();notify(stage)
     await checkpoint('正在请求 · '+stage)
     check()
     calls++
     try{
      const raw=await chat(prompt,label,s,true)
      await checkpoint('已返回 · '+stage)
      stage+=' · 校验输出'
      check();return raw
     }catch(e){failedRequest=true;throw e}
    },steps)
    rounds.push(result)
    await checkpoint('第 '+(i+1)+' 轮完成')
   }catch(e){
    if(!failedRequest)steps.pop()
    setResume(true)
    display([...session.lines,'第 '+(i+1)+' 轮未完成，保留已成功的步骤。'].join('\n'))
    throw e
   }
  }
  check()
  stage="汇总质量指标"
  const text=['# Atlas · 导入质量评测',new Date().toLocaleString()+' · '+model,
   '本次点击模型调用 '+calls+' 次 · 耗时 '+((Date.now()-startTime)/1000).toFixed(1)+' 秒',
   ...session.lines,...session.events,...qualitySummary(group,rounds),
   '参考命中率仅反映与现有分类的吻合程度。引文校验只检查原文匹配。',
   ...rounds.map((rows,i)=>'\n## 第 '+(i+1)+' 轮\n'+importReport(model,group,rows))].join('\n')
  cache.current={key:'',steps:[]};setResume(false)
  display(text);notify('评测完成，未写入文献、归属或分析缓存。')
  await saveReport(text,'done')
  }catch(e){
   const message=String(e)
   const category=e instanceof TypeError?'本机数据处理异常':/timeout|超时/i.test(message)?'请求超时':/JSON|解析|格式|输出/i.test(message)?'返回格式异常':
    /页面或模型/.test(message)?'页面或模型变化':/网络|fetch|连接/i.test(message)?'网络异常':'步骤异常'
   const partial=await checkpoint('中断 · '+stage+' · '+category,'stopped')
   if(mounted.current)display(partial)
   throw e
  }finally{if(mounted.current)setRunning(false)}
 }
 return <details className="card" onToggle={e=>show(e.currentTarget.open)}>
  <summary style={{cursor:'pointer'}}>导入质量评测 · 仅开发版</summary>
  {open&&<>
   <p>全库抽取 {sample.length} 篇，排除可识别的 AI 新增归属。已有分类可能来自旧建议，可展开校正，仅本次页面有效。</p>
   <details><summary>核对参考分类</summary>
    {sample.map(x=><label key={x.id} style={{display:'block',marginBlock:10}}>{x.title}
     <select style={{width:'100%'}} value={changes.get(x.id)||''} onChange={e=>{
      const next=new Map(changes)
      if(e.target.value)next.set(x.id,e.target.value)
      else next.delete(x.id)
      edit(next)
     }}>
      <option value="">已有 · {x.refs.map(p=>p.join(' › ')).join(' / ')}</option>
      {paths.map(p=><option key={JSON.stringify(p)} value={JSON.stringify(p)}>{p.join(' › ')}</option>)}
     </select></label>)}
   </details>
   {!sample.length&&<p>需要至少一篇已收录且有子方向归属的论文。</p>}
   <p><small>{s.enabled?'向 '+s.bound+' 发送方向树、方向定义、样本标题与摘要，以及最多 6 篇相近论文的题名、路径、路线与摘要节选。独立评测两轮，每轮初分后仅复核疑义论文，两轮合计 2 至 6 次模型调用，可能产生费用。最多 3 个 DOI 发送至 Crossref / OpenAlex。只在本机读取 Zotero PDF，正文不发送。报告含标题和分类，本机明文保存。':'请先在设置中启用 AI。'}</small></p>
   <button disabled={running||!s.enabled||!sample.length} onClick={()=>run(start)}>{running?'评测中…':resume?'继续评测':'一键评测'}</button>
   {!running&&resume&&<small> 本页可复用已完成步骤。报告总耗时和调用数按本次点击统计。</small>}
   {saved&&<p>{saved}</p>}
   {report&&<div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',userSelect:'text'}}>{report}</div>}
  </>}
 </details>
}
