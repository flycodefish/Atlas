let briefTimer=0,briefBusy=false,briefError='',retryBrief=0
function startBriefing(){
 if(briefTimer)return
 function tick(){
  if(!briefDue(s)||briefBusy||pendingWrite||watchRunning||newsRunning||Date.now()<retryBrief)return
  saveBrief((s as any).briefing.hours,false)
 }
 briefTimer=window.setInterval(tick,60000)
 setTimeout(tick,12000)
}
async function saveBrief(hours:number,manual:boolean){
 if(briefBusy)return false
 briefBusy=true;briefError='';watchPaint()
 try{
  const prev=(s as any).briefing
  const briefing=!hours?{hours:0,cursor:0,issues:prev?.issues||[]}:
   !manual&&prev?.hours&&prev.hours!==hours?{...prev,hours}:makeBrief(s,newsData,queries,hours,manual)
  await persistLibrary({...s,briefing})
  if(!manual&&hours&&briefing.cursor!==prev?.cursor)notify('个人科研简报已更新 · 文献')
  retryBrief=0
  return true
 }catch(e){
  briefError='简报未保存 · '+e.message
  retryBrief=Date.now()+300000
  return false
 }finally{briefBusy=false;watchPaint()}
}
function Briefing(){
 const config=(s as any).briefing||{hours:0,issues:[]}
 const [open,toggle]=React.useState(false)
 const [savingMode,lockMode]=React.useState(false)
 async function setMode(mode:string){
  lockMode(true)
  try{await persistLibrary({...s,mode});watchPaint()}
  catch(e){notify(String(e))}
  finally{lockMode(false)}
 }
 const [selected,pick]=React.useState('')
 const id=i=>i.to+'-'+i.manual
 const issue=config.issues.find(i=>id(i)===selected)||config.issues[0]
 const stamp=t=>new Date(t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
 const label=i=>atlasLocale.t((i.manual?'手动':'定期')+(i.hours===24?'日报':'周报'))+' · '+stamp(i.to)
 const rows=issue&&open?issueRows(s,newsData,queries,issue):[]
 async function generate(hours:number){
  if(await saveBrief(hours,true)){pick('');toggle(true)}
 }
 return <section className="briefShelf">
 <button className="briefLead" aria-expanded={open} onClick={()=>toggle(!open)}>
 <b>个人科研简报</b><span>{issue?label(issue):'汇总研究变化、关注动态和匹配新闻'}</span><span>{open?'收起 ↑':'展开 ↓'}</span></button>
 {briefError&&<p role="alert">{briefError}</p>}
 {open&&<>
 <label>新闻与简报偏好　<select aria-label="新闻与简报偏好" disabled={savingMode||briefBusy} value={(s as any).mode||'均衡'} onChange={e=>setMode(e.target.value)}>
 {['专注','均衡','跨领域探索'].map(mode=><option key={mode} value={mode}>{atlasLocale.t(mode)}</option>)}</select></label>
 <div className="row">
 <select aria-label="简报频率" disabled={briefBusy} value={config.hours} onChange={async e=>{if(await saveBrief(+e.target.value,false))pick('')}}>
 <option value="0">仅手动</option><option value="24">每日自动生成</option><option value="168">每周自动生成</option></select>
 <button className="primary" disabled={briefBusy} onClick={()=>generate(24)}>生成日报</button>
 <button disabled={briefBusy} onClick={()=>generate(168)}>生成周报</button></div>
 <small>启用时生成首期，之后每 24 小时或 7 天汇总一次，重新启动时合并补发。手动生成回顾最近 24 小时或 7 天。仅使用已获取的资料，复用已有 AI 解读。当前偏好「{(s as any).mode||'均衡'}」，每期最多补充 {newsMix((s as any).mode).limit} 条未匹配个人兴趣的行业热点。</small>
 {config.hours>0&&<p>下次自动生成 · {stamp(config.cursor+config.hours*3600000)}</p>}
 {issue&&<><div className="row">
 <select aria-label="简报历史" value={id(issue)} onChange={e=>pick(e.target.value)}>{config.issues.map(i=><option key={id(i)} value={id(i)}>{label(i)}</option>)}</select>
 <small>{stamp(issue.from)} 至 {stamp(issue.to)}</small></div>
 {rows.length>0&&<><h3>本期精选 · {rows.length} 条</h3>
 <p>{['研究变化','关注成果','团队动态','匹配新闻','行业热点'].map(k=>[atlasLocale.t(k),rows.filter(g=>g.some(v=>v.kind===k)).length]).filter(v=>v[1]).map(v=>v.join(' ')).join('　 /　 ')}</p></>}
 {!issue.groups.length&&<p>本期没有匹配的新增记录。可检查新闻订阅和关注动态的查新状态。</p>}
 {rows.length<issue.groups.length&&<p>部分来源已变化、已忽略或不可用，对应条目已隐藏。</p>}
 {rows.map((group,n)=>{
  const lead=group[0],ai=group.find(r=>r.ai)?.ai
  const paper=group.find(r=>r.p)?.p,item=group.find(r=>r.item)?.item
  return <article key={lead.key}>
   <small>{n===0?'优先阅读　/　':''}{[...new Set(group.map(r=>atlasLocale.t(r.kind)))].join(' · ')}　{stamp(lead.at)}</small>
   <h3>{lead.title}</h3>
   <p>{[...new Set(group.map(r=>r.reason))].join('　·　')}</p>
   {ai?<details><summary>AI {ai.kind||'摘要'} · {ai.text||ai.summary}</summary>{ai.evidence?ai.evidence.map(e=><blockquote key={e.id}>{eventInputs(item)[e.id-1]?.source} · {e.quote}</blockquote>):<blockquote>{ai.quote}</blockquote>}{ai.uncertain&&<p>待核实 · {ai.uncertain}</p>}</details>:
    <p className="briefText">{lead.text||item?.summary||paper&&researchText(paper)||'暂无可核对的摘要。'}</p>}
   <div className="row">{paper&&<button className="reference" onClick={()=>showPaper(paper)}>论文详情 ↗</button>}
   {item&&<button className="reference" onClick={()=>newsDetail(item)}>查看新闻 ↗</button>}
   {lead.team&&<button className="reference" onClick={()=>openTeam(lead.team.ids)}>查看团队 ↗</button>}</div>
  </article>
 })}
 <small>保留最近 8 期，每期最多 12 条。按本机发现时间汇总，同一 DOI 合并显示。展开时核对当前来源。</small></>}
 </>}
 </section>
}
