function openDossier(id:string){
 researchDialog('学者档案','researchHome dossier',dialog=><Dossier {...{id,dialog}}/>)
}
function Dossier({id,dialog}:any){
 const state:any=s
 const graph=React.useMemo(()=>scholars(state.papers),[state.papers])
 const person:any=graph.people.get(id)
 const [view,select]=React.useState('研究轨迹')
 const [busy,lock]=React.useState(false)
 const [msg,status]=React.useState('')
 const [index,pick]=React.useState(0)
 const [editing,edit]=React.useState(-1)
 const [kind,category]=React.useState('任职')
 const info=dossierFor(state,id)
 const [notes,write]=React.useState(info.notes)
 function canClose(){return !busy&&(notes===info.notes||confirm('放弃尚未保存的个人笔记？'))}
 React.useLayoutEffect(()=>{
  dialog.oncancel=(e:Event)=>{if(!canClose())e.preventDefault()}
  dialog.onclick=(e:MouseEvent)=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left&&canClose())dialog.close()}
 },[busy,notes,info.notes])
 if(!person)return <button onClick={()=>dialog.close()}>署名已变化，返回</button>
 const signatures=person.signatures.slice().sort((a:any,b:any)=>b.year-a.year)
 const candidates=signatures.filter((v:any)=>/^10\.\d+\/\S+$/.test(normDOI(v.paper.doi)))
 const sig=candidates[index]
 const {links}=circle(graph,id)
 const years=Array.from(new Set(signatures.map((v:any)=>v.year)))
 const roles=(state.teams||[]).flatMap((t:any)=>t.roles.filter((r:any)=>r.id===id).map((r:any)=>({...r,team:t.name})))
 const current=info.facts[editing]
 async function commit(patch:any,message='已保存至本机'){
  lock(true);status('')
  try{
   await saveDossier(state,id,patch)
   if(patch.follow)queueWatch()
   refreshBadge();status(message);return true
  }catch(e){status(String(e));return false}finally{lock(false)}
 }
 async function check(){
  lock(true);status('正在分别查询两个来源…')
  try{
   const rows=await verifySignature(person,sig)
   const checks=[...rows,...info.checks].slice(0,60)
   await commit({checks},'已记录查询结果。请对照论文与来源核实身份。')
  }catch(e){status(String(e));lock(false)}
 }
 function openPaper(p:any){return <button className="reference" key={workId(p)} onClick={()=>showPaper(p)}>{p.title} ↗</button>}
 async function saveFact(e:any){
  e.preventDefault()
  const form=e.currentTarget,data=new FormData(form)
  const read=(k:string)=>String(data.get(k)||'').trim()
  const item={kind,value:read('value'),period:read('period'),source:read('source'),at:new Date().toISOString()}
  if(!item.value||!item.source){status('请填写内容和公开来源');return}
  const facts=info.facts.slice()
  if(editing<0)facts.unshift(item);else facts[editing]=item
  if(await commit({facts})){form.reset();edit(-1);category('任职')}
 }
 return <><header><button disabled={busy} onClick={()=>canClose()&&dialog.close()}>← 返回{tab==="探索"?"探索":""}</button><span>学者档案</span><span className="space"/><button onClick={()=>openAssistant({name:person.name,papers:person.records.map((r:any)=>r.paper)})}>✦ 分析相关工作</button></header>
 <section><div className="eyebrow">最近署名机构　{affiliation(person)||"暂无记录"}</div>
 <h1>{person.name}</h1>
 <p>{signatures.length} 篇已收录　·　{links.length} 位合作者　·　{years.filter(Boolean).length} 个发表年份</p>
 <details><summary>署名机构沿革与身份来源</summary>
 {years.map(y=><p key={y}>{y||'年份未知'}　{[...new Set(signatures.filter(r=>r.year===y).flatMap(r=>r.orgs.map(academicOrg)))].join(' / ')||'机构未知'}</p>)}
 <small>原始署名　{Array.from(person.aliases).join(' / ')}　{[...new Set(signatures.flatMap(r=>[r.external,r.orcid,...r.countries]).filter(Boolean))].join(' · ')}</small></details>
 <div><button className="primary" disabled={busy} onClick={()=>commit({follow:!info.follow})}>{info.follow?'★ 已关注':'☆ 关注学者'}</button></div>
 {info.follow&&<ObservationPanel id={'author:'+id} label="分级更新"/>}
 <nav>{['研究轨迹','履历与关系','在线核对','个人笔记'].map(t=><button key={t} className={view===t?'active':''} onClick={()=>{select(t);status('')}}>{atlasLocale.t(t)}</button>)}</nav>
 <output role="status">{msg}</output>
 <div hidden={view!=='研究轨迹'} className="researchCols"><div>
 <h3>发表时间线</h3>
 {years.map((year:any)=>{
 const rows=signatures.filter((r:any)=>r.year===year)
 const topics=Array.from(new Set(rows.flatMap((r:any)=>r.paper.paths.map((a:string[])=>a.at(-1)))))
 return <details key={year} open={year===years[0]}><summary>{year||'年份待补'}　·　{rows.length} 篇</summary>
 <p>{topics.join(' / ')}</p>
 {rows.map((r:any)=><div key={workId(r.paper)}>{openPaper(r.paper)}<small>{r.orgs.join(' / ')||'机构未知'} · {r.source}</small></div>)}</details>
 })}</div>
 <div><h3>代表性成果 · 个人评级</h3>{signatures.filter((r:any)=>['核心','重要'].includes(r.paper.rank)).slice(0,6).map((r:any)=>openPaper(r.paper))}
 <h3>长期与近期合作</h3>{links.slice(0,24).map(l=><details key={l.person.id}><summary>{l.person.name}　{l.range} · {l.records.length} 篇</summary>
 <small>{l.long?'跨至少三个发表年份':'共同署名'}　不推定师生关系</small>{l.records.map(r=>openPaper(r.paper))}</details>)}
 </div></div>
 <div hidden={view!=='履历与关系'}><p>请填写公开资料及其出处。任职时间与导师关系由用户核实，系统不会根据论文署名自动认定。</p>
 {roles.map((r:any,i:number)=><p key={i}>{r.team} · {r.role}　{r.source||'个人标注'}</p>)}
 <form key={editing} onSubmit={saveFact}><fieldset disabled={busy}>
 <select aria-label="信息类别" value={kind} onChange={e=>category(e.target.value)}>{['任职','教育经历','个人主页','导师','学生','实验室','其他'].map(v=><option key={v} value={v}>{atlasLocale.t(v)}</option>)}</select>
 <input name="period" placeholder="时期，例如 2022–2025" maxLength={80} defaultValue={current?.period}/>
 <input name="value" placeholder="学校、职位、姓名或主页地址" required maxLength={500} defaultValue={current?.value}/>
 <input name="source" type="url" pattern="https://.+" required maxLength={1000} placeholder="公开来源 https://…" defaultValue={current?.source}/>
 <button className="primary">{editing<0?'添加记录':'更新记录'}</button>{editing>=0&&<button type="button" onClick={()=>edit(-1)}>取消</button>}</fieldset></form>
 {info.facts.map((f:any,i:number)=><article key={i}><h3>{f.kind}　{f.period}</h3><p>{f.value}</p><small>人工记录 · {f.at.slice(0,10)}　{f.source}</small>
 <button disabled={busy} onClick={()=>{edit(i);category(f.kind)}}>编辑</button>
 <button disabled={busy} onClick={()=>{if(confirm('删除这条履历记录？')){edit(-1);commit({facts:info.facts.filter((_:any,k:number)=>k!==i)})}}}>删除</button></article>)}</div>
 <div hidden={view!=='在线核对'}>
 <p>使用同一篇论文交叉核对作者标识和发表机构。仅向 OpenAlex 和 Crossref 发送 DOI，结果独立保存，不自动覆盖身份。</p>
 {sig?<><select disabled={busy} value={index} onChange={e=>pick(+e.target.value)}>{candidates.map((x:any,i:number)=><option key={i} value={i}>{x.year||'—'}　{x.paper.title}</option>)}</select>
 <button disabled={busy} className="primary" onClick={check}>核对两个来源</button>
 <small>　{sig.paper.doi}</small></>:<p>没有有效 DOI，请先补充书目信息。</p>}
 <div className="researchCols">{['OpenAlex','Crossref'].map(source=><div key={source}><h3>{source}</h3>
 {info.checks.filter((r:any)=>r.source===source).map((r:any,i:number)=><article key={i}><strong>{r.status}</strong><p>{r.name}　{r.external}　{r.orcid}</p>
 <p>{r.orgs.join(' / ')||'无机构资料'}</p><small>{r.title} · {r.doi}　{new Date(r.at).toLocaleString()}</small></article>)}</div>)}</div></div>
 <div hidden={view!=='个人笔记'}><p>记录你对研究风格、合作或潜在导师的判断。随工作空间导出，不发送给模型。</p>
 <textarea rows={8} maxLength={24000} value={notes} onChange={e=>write(e.target.value)}/><button className="primary" disabled={busy} onClick={()=>commit({notes})}>保存笔记</button></div>
 </section></>
}

function LabAnalysis({lab,records,busy,lock,change,update}:any){
 const state:any=s
 const [error,report]=React.useState('')
 const [edits,edit]=React.useState<Record<string,string>>({})
 const samples=labSamples(records)
 const sources=opportunityInput(samples)
 const key=contentKey(JSON.stringify(sources))
 const draft=lab.autoDraft?.key===key&&lab.insight?.key!==key?lab.autoDraft:null
 const result=draft||lab.insight
 const fresh=result?.key===key
 const lookup=new Map(records.map((r:any)=>[workId(r.paper),r.paper]))
 async function generate(){
  if(busy||fresh)return
  lock(true);report('')
  try{
   checkResearchAI()
   const model=state.model
   const items=await researchJob('lab:'+lab.key+key,async()=>parseTeamReport(await chat(teamPrompt(sources),'分析团队研究主线'),sources))
   const next=structuredClone(state)
   next.teams||=[]
   let team=next.teams.find((v:any)=>v.key===lab.key)
   if(!team){team=structuredClone(lab);next.teams.push(team)}
   const current=teamHistory(scholars(next.papers),team.ids)
   if(contentKey(JSON.stringify(opportunityInput(labSamples(current.records))))!==key)throw Error('团队样本变化，请重新分析。')
   team.insight={key,model,at:new Date().toISOString(),items}
   journal(team,'AI 分析','已生成 '+items.length+' 条待审分析 · '+samples.length+' 篇摘要')
   await persistLibrary(next)
   edit({});update()
  }catch(e){report(String(e))}finally{lock(false)}
 }
 function review(item:any,status:string){
  const text=(edits[item.kind]??item.text).trim()
  if(!text){report('请填写分析内容。');return}
  report('')
  change((t:any)=>{
   const target=draft?t.autoDraft:t.insight
   if(target?.key!==key)return
   const row=target.items.find((x:any)=>x.kind===item.kind)
   if(status==='已采纳'){row.original||=row.text;row.text=text}
   row.status=status
   if(draft&&status==='已采纳'){t.insight=t.autoDraft;delete t.autoDraft}
   journal(t,'分析审核',item.kind+' · '+status)
  })
 }
 return <div className="labAnalysis"><h3>团队研究风格与演变</h3>
 {draft&&<p>自动更新草稿 · 采纳新结论后切换至本轮分析。</p>}
 <p>依据 {sources.length} 篇摘要分析研究主线、方法偏好、方向变化和后续问题。每项至少核对两篇论文的摘要原文，判断仍需你确认。</p>
 <details><summary>查看本轮样本 · 兼顾早期、近期与核心文献</summary>
 {sources.map((v:any)=><div key={v.key}><button onClick={()=>showPaper(lookup.get(v.key))}>{v.year||'—'}　{v.title} ↗</button><p>{v.abstract}</p></div>)}</details>
 {!fresh&&<><p>点击后向 {state.bound||'已配置的模型'} 发送标题、年份和每篇最多 3000 字符的摘要。不会发送成员档案或笔记。</p>
 {sources.length<2&&<p>至少需要两篇有摘要的团队合作论文。</p>}
 {!state.enabled&&<p>请先在设置中启用模型。</p>}
 {result&&<p>样本已变化。更新后将替换原分析，需重新审核。</p>}
 <button className="primary" disabled={busy||sources.length<2||!state.enabled} onClick={generate}>{busy?'正在生成…':result?'更新分析':'生成团队分析'}</button></>}
 <output role="status">{error}</output>
 {result&&<><small>{fresh?'已缓存':'旧版分析'}　{result.model}　{new Date(result.at).toLocaleString()}</small>
 {result.items.map((item:any)=><article key={item.kind}><h3>{item.kind} · {item.status}</h3>
 <textarea rows={4} disabled={!fresh||busy} value={edits[item.kind]??item.text} maxLength={1400} onChange={e=>edit({...edits,[item.kind]:e.target.value})}/>
 <details><summary>原文依据 · {item.evidence.length} 条</summary>{item.evidence.map((v:any,i:number)=><div key={i}><blockquote>{v.quote}</blockquote><button disabled={!lookup.has(v.key)} onClick={()=>showPaper(lookup.get(v.key))}>{v.title} ↗</button></div>)}
 {item.original&&item.original!==item.text&&<p>原始分析　{item.original}</p>}</details>
 {fresh&&<><button disabled={busy} onClick={()=>review(item,'已采纳')}>{item.status==='已采纳'?'保存修订':'采纳到概览'}</button>
 <button disabled={busy} onClick={()=>review(item,item.status==='已忽略'?'待审':'已忽略')}>{item.status==='已忽略'?'恢复待审':'忽略'}</button></>}</article>)}</>}
 </div>
}
