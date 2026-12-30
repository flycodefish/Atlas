
let watchRunning=false,watchMessage='',watchTimer=0,watchRetry=0
function watchPaint(){
 const desk=document.getElementById('discovery')
 if(desk)ReactDOM.render(<Library unified/>,desk)
 const el=document.getElementById('watchFeed')
 if(el)ReactDOM.render(<NewsFeed/>,el)
}
let matchRetry=0,matchNotice='',watchQueued=false
function watchUpdate(){
 watchPaint()
 window.dispatchEvent(new Event('atlas-unread'))
}
function queueWatch(){
 matchRetry=0
 if(watchRunning){watchQueued=true;return}
 if(s.step===5&&s.watchHours!==0)runWatch(true,true)
}
function startWatch(){
 if(watchTimer)return
 function tick(){
  if(watchRunning||s.step!==5||s.watchHours===0||Date.now()<watchRetry)return
  const list=watchList(s)
  if(!list.length)return
  if(typeof monitorPlan==='function'&&list.some(t=>monitorPlan(s,t,Date.now()).pending)){runWatch(true);return}
  if(s.watchHours==null||watchDue(s)&&list.some(t=>t.ready)||
     Date.now()>=matchRetry&&list.some(t=>t.members.some(m=>m.missing.length)))runWatch(true)
 }
 watchTimer=window.setInterval(tick,60000)
 setTimeout(tick,6000)
}
async function runWatch(auto=false,force=false){
 if(auto&&(s.maintenance?.enabled===false||typeof academicRunner!=='undefined'&&academicRunner.active))return
 if(watchRunning)return
 watchRunning=true
 const now=Date.now(),results=new Map()
 try{
  if(s.watchHours==null)await persistLibrary({...s,watchHours:24})
  const before=watchList(s).filter(t=>t.ready).map(t=>JSON.stringify(t.ids))
  if(!auto||now>=matchRetry){
   watchMessage='正在根据论文署名匹配关注对象…';watchUpdate()
   const match=await matchWatch(s,!auto)
   if(match){
    if(auto&&s.watchHours===0)return
    await persistLibrary({...s,watchProofs:match.proofs})
    matchRetry=now+(match.failed?3600000:60000)
    matchNotice=match.failed?match.failed+' 篇署名暂未取得，可重试。':match.more?'剩余署名将在后续批次继续核对。':''
   }else matchNotice=''
  }
  const list=watchList(s).filter(t=>t.ready)
  if(!list.length||auto&&!force&&!watchDue(s)&&list.every(t=>before.includes(JSON.stringify(t.ids))))return
  for(const t of list){
   if(auto&&s.watchHours===0)return
   const key=JSON.stringify(t.ids)
   if(!watchList(s).some(v=>v.ready&&JSON.stringify(v.ids)===key))continue
   if(results.has(key))continue
   watchMessage='正在检查 · '+t.name;watchUpdate()
   try{
    const errors:string[]=[]
    const works=await watchFetch(t,now,errors)
    if(auto&&s.watchHours===0)return
    if(!watchList(s).some(v=>v.ready&&JSON.stringify(v.ids)===key))continue
    watchMessage='正在查找 arXiv 预印本 · '+t.name;watchUpdate()
    works.push(...await watchArxiv(t,now,errors))
    results.set(key,{works,errors})
   }
   catch(e){results.set(key,{error:String(e).slice(0,120)})}
  }
  if(auto&&(s.watchHours===0||!watchList(s).some(v=>v.ready)))return
  const next=watchMerge(s,results,now)
  await persistLibrary(next,['学者与团队','检查关注动态'])
  refreshBadge()
  const run=next.radar.runs[0]
  if(run.count)showWatchNotice(next.papers.slice(0,run.count),next.radar.items.filter(x=>x.at===run.at),run.failed.length)
  else if(run.failed.length)notify('关注动态 · 新增 '+run.count+' 篇候选'+(run.failed.length?'，部分来源检查失败':''))

 }catch(e){watchRetry=Date.now()+3600000;notify('查新未保存 · '+String(e))}
 finally{
  if(typeof monitorPlan==='function'&&(!auto||s.watchHours!==0))try{await refreshObservations(auto)}catch(e){watchRetry=Date.now()+3600000;notify('分级更新暂未保存 · '+e.message)}
  watchRunning=false;watchMessage='';watchUpdate();if(watchQueued){watchQueued=false;queueWatch()}}
}
function reviewWatchPapers(today=false){
 if(today===true){tab='今日';render();return}
 literatureTab='待处理'
 tab='候选'
 render()
 window.scrollTo(0,0)
}
function WatchFeed({manage=false,compact=false}:any={}){
 const state:any=s
 const targets=manage?watchList(state):[],ready=targets.filter(t=>t.ready)
 const data=state.radar||{items:[],runs:[]},last=data.runs[0]
 const rows=watchRows(state)
 const current=rows.map(({x})=>x)
 const papers=new Map(rows.map(({p})=>[watchPaperKey(p),p]))
 const unread=current.filter(x=>x.unread)
 const [only,filter]=React.useState(false)
 const [limit,more]=React.useState(compact?3:6)
 const list=only?unread:current
 const myBrief=React.useRef(null)
 const [writing,lock]=React.useState(false)
 async function change(patch:any){
  lock(true)
  try{await persistLibrary({...s,...patch});refreshBadge();if(patch.watchHours||patch.watchChoices)queueWatch()}catch(e){notify(String(e))}
  finally{lock(false);watchPaint()}
 }
 const stamp=(v:string)=>new Date(v).toLocaleString()
 const mark=(doi?:string)=>change({radar:{...data,items:data.items.map(x=>!doi||watchItemKey(x)===doi?{...x,unread:false}:x)}})
 const pending=targets.filter(t=>!t.ready)
 const members=[...new Map(targets.flatMap(t=>t.members).map(m=>[m.id,m])).values()].filter(m=>!m.author||m.conflict)
 function choose(m:any,c:any){
  const rest=(state.watchChoices||[]).filter(v=>v.id!==m.id)
  change({watchChoices:c?[...rest,{id:m.id,author:c.author,doi:c.doi}]:rest})
 }
 if(!manage&&!current.length)return null
 return <section className="watchStream">
 {manage?<details className="watchManage">
 <summary>关注管理　·　{ready.length} / {targets.length} 已就绪　{watchRunning?'正在处理…':members.some(m=>m.conflict&&!m.author)?'有同名作者待确认':pending.length?'有待匹配对象':''}</summary>
 <div className="row"><button className="primary" disabled={!targets.length||watchRunning||writing} onClick={()=>runWatch()}>{watchRunning?'处理中…':'匹配并查新'}</button>
 <select aria-label="查新频率" disabled={writing} value={state.watchHours??24} onChange={e=>change({watchHours:+e.target.value})}><option value="0">仅手动</option><option value="24">每天检查</option><option value="168">每周检查</option></select></div>
 <p>运行期间通过论文 DOI 向 OpenAlex 核对署名，按作者 ID 查询近 90 天成果。同时向 arXiv 发送已匹配的学者姓名，按姓名及已知合作者筛选预印本。团队至少需要两位成员共同署名。新成果可在今日页面选择加入待处理，姓名匹配仍需核实。仅手动模式下请点击「匹配并查新」。</p>
 {!targets.length&&<p>从学者档案或团队主页关注研究者。</p>}
 <details><summary>自动更新规则</summary><p>默认每天查新，每周更新引用与近期主题，每月核对重复合作者、机构和已登记的公开 HTTPS 主页。仅手动模式暂停全部定时任务。</p></details>
 <label><input type="checkbox" checked={!!state.autoTeamAI} disabled={writing||watchRunning} onChange={e=>{
  if(e.target.checked&&!newsModelID())return notify('请先连接并保存模型')
  change({autoTeamAI:e.target.checked?newsModelID():''})
 }}/> 重要变化时生成团队 AI 草稿</label>
 <small>每次最多发送 8 篇已收录团队论文的标题、年份和摘要，每篇最多 3000 字符。可能产生模型费用。草稿需审核。</small>
 {state.autoTeamAI&&state.autoTeamAI!==newsModelID()&&<p>模型已变化，请关闭后重新开启自动分析。</p>}
 {targets.map(t=><ObservationPanel key={monitorKey(t)} id={monitorKey(t)} label={t.name}/>)}
 {targets.filter(t=>!t.ready||!state.observations?.[monitorKey(t)]).map(t=><p key={t.key||t.members[0].id}><b>{t.name}</b>　{t.ready?'已就绪':'待匹配'} · {t.ids.length} / {t.members.length} 位</p>)}
 {members.map(m=><article key={m.id}>
 <b>{m.name}</b>　{m.selected?'已指定查新身份':m.reason}
 {m.conflict&&m.choices.map(c=><div key={c.author}><p>{c.orgs.join(' / ')||'未提供机构'} · {c.author}<br/>{c.title}</p>
 <button disabled={writing||watchRunning} onClick={()=>choose(m,m.author===c.author?null:c)}>{m.author===c.author?'撤销选择':'选择此人'}</button></div>)}
 </article>)}
 <output role="status">{watchMessage||matchNotice}</output>
 {watchBrief(state).length>0&&<details ref={myBrief} className="watchBrief" open={!!state.watchDigest}>
 <summary>✦ 关注简报</summary>
 <p>按研究问题和偏好解读，优先未读和多方关注的成果。发送研究问题、偏好、关注路径和以下标题及 DOI，最多 12 篇。</p>
 <details><summary>查看本轮资料</summary>{watchBrief(state).map(({p})=><button key={watchPaperKey(p)} className="paperTitle" onClick={()=>showPaper(p)}>{p.title} ↗</button>)}</details>
 <button className="primary" disabled={watchRunning||writing} onClick={async()=>{lock(true);try{await generateWatchDigest()}finally{if(myBrief.current)lock(false)}}}>{state.watchDigest?'更新关注简报':'生成关注简报'}</button>
 {state.watchDigest&&<p style={{whiteSpace:'pre-wrap'}}>{state.watchDigest}</p>}</details>}
 {last&&<details><summary>{stamp(last.at)} · 新增 {last.count} 篇 · 失败 {last.failed.length} 项　查看日志</summary>
 {data.runs.map(r=><p key={r.at}>{stamp(r.at)}　新增 {r.count} 篇<br/>已检查　{r.done.join('、')||'无'}{r.failed.length>0&&<><br/>失败　{r.failed.join('、')}</>}{r.skipped.length>0&&<><br/>跳过　{r.skipped.join('、')}</>}</p>)}</details>}
 </details>:<>
 {!compact&&<div className="row"><h2>关注动态</h2><span className="space"/><span className="tag">{unread.length} 未读</span></div>}
 {only&&!unread.length&&<small>已读完所有新成果</small>}
 <div className="row"><button className={only?'active':'flat'} aria-pressed={only} onClick={()=>filter(!only)}>{only?'查看全部':'仅看未读'}</button><button className="flat" disabled={!unread.length||writing||watchRunning} onClick={()=>mark()}>全部标为已读</button>
 <button className="flat" onClick={()=>reviewWatchPapers()}>待处理文献 ↗</button>
 <button className="flat" onClick={()=>{tab='学者';render();const panel=document.querySelector<HTMLDetailsElement>('.watchManage');if(panel){panel.open=true;panel.scrollIntoView({block:'start'})}}}>关注管理 ↗</button></div>
 {list.slice(0,limit).map(x=>{
 const paper=papers.get(watchItemKey(x))
 return <article key={watchItemKey(x)}><small>{x.unread?'●　':''}{x.from.join(' · ')}　/　发表于 {x.published}　/　{paper?.rank||'已移除'}</small>
 <button className="paperTitle" disabled={!paper} onClick={()=>{if(x.unread&&!writing&&!watchRunning)mark(watchItemKey(x));showPaper(paper)}}>{x.title} ↗</button>
 <small>发现于 {stamp(x.at)}　·　{paper?.source||'OpenAlex'}</small>
 {paper?.rank==='候选'&&(pendingMatch(s,paper)?<span className="tag">待处理</span>:<button disabled={writing||watchRunning} onClick={async()=>{
  try{
   const next=structuredClone(s)
   if(queueDiscovery(next,paper,'学者与团队 · '+paper.source,paper.paths)!=='added')return
   await persistLibrary(next);watchUpdate();notify('已加入待处理')
  }catch(e){notify(String(e))}
 }}>加入待处理</button>)}</article>})}
 {list.length>limit&&<button onClick={()=>more(limit+10)}>查看更多</button>}</>}
 </section>
}

// Independent clocks: a weekly or monthly refresh must not advance the papers cursor.
async function refreshObservations(auto:boolean){
 const state:any=s,now=Date.now(),cache=new Map()
 const once=(url:string,fetcher:any)=>{
  if(!cache.has(url))cache.set(url,fetcher(url))
  return cache.get(url)
 }
 const changes=[]
 for(const target of watchList(state)){
  if(auto&&state.watchHours===0)break
  const plan=monitorPlan(state,target,now,!auto)
  if(!plan.pending)continue
  const alive=()=>watchList(state).find(t=>monitorKey(t)===plan.key)
  const current=()=>{
   const t=alive()
   if(!t||auto&&state.watchHours===0)return false
   const fresh=monitorPlan(state,t,now)
   return fresh.ids===plan.ids&&fresh.sample===plan.sample&&JSON.stringify(fresh.sites)===JSON.stringify(plan.sites)
  }
  watchMessage='更新引用与公开资料 · '+target.name;watchUpdate()
  const api={
   author:id=>once('https://api.openalex.org/authors/'+id,academic),
   works:filter=>once('https://api.openalex.org/works?filter='+filter+'&sort=publication_date:desc&per_page=50',academic),
   page:url=>once(url,fetchNewsBody),
   analyze:async(sources,key)=>{
    if(!current()||!state.autoTeamAI||state.autoTeamAI!==newsModelID())throw Error('模型或关注信息已变更')
    checkResearchAI()
    const model=state.model
    const response=await modelResponse(state.bound,'chat',JSON.stringify({model,stream:false,messages:[{role:'user',content:teamPrompt(sources)}]}),true)
    if(!state.autoTeamAI||state.autoTeamAI!==newsModelID())throw Error('模型设置已变化')
    return {key,model,at:new Date().toISOString(),items:parseTeamReport(response.choices?.[0]?.message?.content,sources)}
   }
  }
  const result=await inspectTarget(state,target,plan,now,api)
  if(!current())continue
  const observations={...state.observations,[plan.key]:result.next}
  const teams=structuredClone(state.teams||[])
  const team=target.key&&teams.find(t=>t.key===target.key)
  if(team){
   if(result.draft){
    if(!team.insight)team.insight=result.draft
    else team.autoDraft=result.draft
   }
   if(result.changes.length)journal(team,'分级追踪',result.changes.join('\n').slice(0,1600),true)
  }
  await persistLibrary({...state,teams,observations})
  if(result.changes.length)changes.push(target.name)
 }
 if(changes.length)notify('关注资料已更新 · '+changes.length+' 项，在学者与团队查看')
}
function ObservationPanel({id,label}:any){
 const row=(s as any).observations?.[id]
 if(!row)return null
 const stamp=v=>v?new Date(v).toLocaleString():'尚未完成'
 const link=(url,text)=>newsLink(url)&&!window.__TAURI__?<button className="flat" onClick={()=>send('news-open',url)}>{text} ↗</button>:<span>{text} {url}</span>
 return <details className="observation"><summary>{label} · 追踪记录　{row.errors?.length?'部分未完成':stamp(row.at)}</summary>
 <small>数据来源 OpenAlex · 周更 {stamp(row.week)}　月更 {stamp(row.month)}</small>
 {row.pendingAI&&<p>AI 草稿未完成，点击「匹配并查新」可手动重试。</p>}
 {row.errors?.map((text,i)=><p key={i}>{text}</p>)}
 {row.themes?.length>0&&<><h3>近期研究主题</h3><p>{row.themes.join('　·　')}</p>
 <details><summary>查看近期论文样本</summary>{row.evidence?.map(p=><p key={p.url}>{link(p.url,p.title)} {p.topic}</p>)}</details></>}
 {Object.keys(row.metrics||{}).length>0&&<details><summary>学者与论文引用量</summary>
 {Object.entries(row.metrics).map(([k,v]:any)=><p key={k}>{k.startsWith('A')?'学者':'论文'} · {v.value} 次　{link(v.url,v.label)}</p>)}</details>}
 {Object.keys(row.people||{}).length>0&&<details><summary>机构与成员线索</summary>
 <small>根据最近署名机构与近期最多 50 篇匹配论文中的重复合作统计，不能确认任职、加入或退出。</small>
 {Object.entries(row.people).map(([k,v]:any)=><p key={k}>{link(v.url,v.label)}　{k.startsWith('peer:')?'共同署名 '+v.value+' 篇':v.value}</p>)}</details>}
 {row.sites?.map(site=><p key={site.url}>{link(site.url,'主页 · '+new URL(site.url).hostname)}　{stamp(site.at)} {site.mentioned?.length?'· 页面提及 '+site.mentioned.join('、'):''}</p>)}
 {!row.sites?.length&&<p>可在团队「编辑资料」填官网，或在学者档案「履历与关系」登记个人主页。</p>}
 <h3>更新日志</h3>
 {!row.log?.length&&<small>首次检查建立对照记录，尚无变化。</small>}
 {row.log?.map(log=><article key={log.at}><small>{stamp(log.at)}</small>{log.changes.map((v,i)=><p key={i}>{v}</p>)}{!!log.priorValues?.length&&<details><summary>查看变更前的资料</summary>{log.priorValues.map((v,i)=><p key={i}>{v.label}　{v.value}</p>)}</details>}</article>)}
 </details>
}

function showWatchNotice(papers:any[],items:any[],failures:number){
 let el=document.getElementById('watchNotice')
 if(!el){el=document.createElement('aside');el.id='watchNotice';document.body.append(el)}
 function close(){ReactDOM.unmountComponentAtNode(el);el.remove()}
 ReactDOM.render(<WatchNotice key={items[0]?.at} papers={papers} items={items} failures={failures} close={close}/>,el)
}
function WatchNotice({papers,items,failures,close}:any){
 const [open,expand]=React.useState(false)
 const [read,setRead]=React.useState<string[]>([])
 const names=[...new Set(items.flatMap(x=>x.from))]
 async function view(p){
  const key=watchPaperKey(p)
  const current=s.papers.find(v=>watchPaperKey(v)===key)
  if(!current){notify('该论文已移除');return}
  showPaper(current)
  const radar=(s as any).radar
  if(!radar?.items.some(x=>watchItemKey(x)===key&&x.unread))return
  try{
   await persistLibrary({...s,radar:{...radar,items:radar.items.map(x=>watchItemKey(x)===key?{...x,unread:false}:x)}})
   setRead(prev=>[...prev,key]);refreshBadge();watchUpdate()
  }catch(e){notify(String(e))}
 }
 return <section className="releasePanel">
 <h2 role="status">关注动态 · 新增 {papers.length} 篇论文</h2>
 <p>{names.slice(0,2).join('、')}{names.length>2?' 等':''} · 可在今日页面选择加入待处理</p>
 {failures>0&&<small>部分来源未完成，请在关注管理查看日志。</small>}
 <div className="watchNoticeList">{(open?papers:papers.slice(0,1)).map(p=>
 <button className="paperTitle" key={watchPaperKey(p)} onClick={()=>view(p)}>
 <small>{read.includes(watchPaperKey(p))?'已读 · ':''}{p.source==='arXiv'?'arXiv · 合著姓名匹配，待核实':'OpenAlex'}</small><br/>{p.title} ↗</button>)}</div>
 <div className="row">{papers.length>1&&<button className="primary" onClick={()=>expand(!open)}>{open?'收起列表':'查看全部 '+papers.length+' 篇'}</button>}
 <button onClick={()=>{close();reviewWatchPapers(true)}}>查看今日动态 ↗</button>
 <button onClick={close}>稍后</button></div></section>
}
