function ResearchUpdates(){
 const [mode,select]=React.useState('待处理')
 const [limit,more]=React.useState(5)
 const [busy,lock]=React.useState('')
 const [error,message]=React.useState('')
 const [expanded,toggle]=React.useState(false)
 const all=updateRows(s),unread=updateUnread(s)
 const rows=all.filter(v=>mode==='未读'?!v.row.read&&v.row.status==='待处理':mode==='历史'?v.row.status!=='待处理':v.row.status==='待处理')
 async function apply(event,action){
  if(busy)return
  lock(updateKey(event.row));message('')
  try{
   let result
   if(action==='分析'){
    if(!(s as any).enabled||(s as any).bound!==endpoint())throw Error('请先在设置中连接 AI')
    result=await chat(updatePrompt(event),'对照新论文与已有问题')
   }
   const next=reviewUpdate(s,event.row,action,result)
   await persistLibrary(next)
   if(action==='关联')notify('已关联到待解问题，原判断和验证进度保持不变')
   watchPaint()
  }catch(e){message(e.message);notify(e.message)}
  finally{lock('')}
 }
 if(!all.length)return null
 return <section className="researchUpdates">
 <button className="updateLead" aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
 <b>研究变化 · {unread} 未读</b>
 <span>{unread?all.find(v=>!v.row.read&&v.row.status==='待处理')?.p.title:'查看待处理线索与历史决定'}</span>
 <span>{expanded?'收起':'查看'}</span></button>
 {expanded&&<>
 <div className="row textNav">{['待处理','未读','历史'].map(k=><button className={k===mode?'active':'flat'} key={k} onClick={()=>{select(k);more(5)}}>{atlasLocale.t(k)}</button>)}</div>
 <small>同方向或问题词匹配仅作线索。AI 对比会发送问题标题或方向名、新论文标题和前 3000 字符摘要。采纳仅添加文献关联。</small>
 {error&&<p role="alert">{error}</p>}
 {!rows.length&&<p>暂无{mode}记录。</p>}
 {rows.slice(0,limit).map(event=>{
  const {row,p,path,entry,reason,priority}=event
  const waiting=busy===updateKey(row)
  return <article key={updateKey(row)}>
   <small>{!row.read?'● ':''}{['一般','关注','优先核对'][priority]}　/　{reason}　·　{new Date(row.at).toLocaleString()}　{row.status}</small>
   <h3>{entry?.title||path.join(' › ')}</h3>
   {entry&&<details><summary>查看原记录 · {entry.stage||'待验证'}</summary><p>{entry.body}</p>
   {entry.refs.map(id=>(s as any).papers.find(v=>v._id===id)).filter(Boolean).map(v=><button key={v._id} className="reference" onClick={()=>showPaper(v)}>{v.title} ↗</button>)}</details>}
   <button className="paperTitle" onClick={()=>showPaper(p)}>{p.title} ↗</button>
   {row.ai&&<div className="newsInsight"><h3>AI 推断 · {row.ai.kind}</h3><p>{row.ai.text}</p><blockquote>{row.ai.quote}</blockquote></div>}
   {row.status==='待处理'&&<div className="row">
    {researchText(p).length>=12?<button disabled={!!busy} onClick={()=>apply(event,'分析')}>{waiting?'处理中…':row.ai?'重新对比':'AI 对比'}</button>:<small>摘要不足，暂不能对比</small>}
    {entry&&<button className="primary" disabled={!!busy} onClick={()=>apply(event,'关联')}>采纳关联</button>}
    {!row.read&&<button disabled={!!busy} onClick={()=>apply(event,'已读')}>标为已读</button>}
    <button className="flat" disabled={!!busy} onClick={()=>apply(event,'忽略')}>忽略</button>
   </div>}
  </article>
 })}
 {rows.length>limit&&<button onClick={()=>more(limit+10)}>查看更多</button>}
 </>}
 </section>
}
