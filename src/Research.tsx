function researchDialog(title:string,cls:string,view:(dialog:HTMLDialogElement)=>any){
 const d=document.createElement('dialog')
 d.className='paperPanel notebook '+cls
 d.setAttribute('aria-label',title)
 d.onkeydown=e=>e.stopPropagation()
 d.onclose=()=>{ReactDOM.unmountComponentAtNode(d);d.remove()}
 document.body.append(d)
 ReactDOM.render(view(d),d)
 if(!d.matches('.researchHome,.networkPanel,.newsDetail'))bindDrawer(d)
 d.showModal()
 return d
}
function openExtraction(p:any,target?:string){
 researchDialog('结构化分析','paperGlass extract',dialog=><Extraction {...{p,dialog,target}}/>)
}
function openResearch(g:any,path:string[]){
 stopClock(g);syncClock(g);closeDrawer()
 researchDialog('方向主页','researchHome',dialog=><ResearchHome {...{g,path,dialog}}/>)
}
function useResearch(){
 const [version,refresh]=React.useReducer((x:number)=>x+1,0)
 const [busy,setBusy]=React.useState(false)
 const [msg,setMsg]=React.useState('')
 React.useLayoutEffect(()=>{
  const update=()=>refresh()
  document.addEventListener('researchchange',update)
  return ()=>document.removeEventListener('researchchange',update)
 },[])
 async function run(task:()=>Promise<any>){
  if(busy)return
  setBusy(true);setMsg('')
  try{await task()}catch(e){setMsg(String(e))}finally{setBusy(false)}
 }
 return {version,busy,msg,setMsg,run}
}
function Extraction({p,dialog,target}:any){
 React.useEffect(()=>{
  if(target)dialog.querySelector('[data-field="'+target+'"]')?.scrollIntoView({block:'center'})
 },[])
 const {busy,msg,run}=useResearch()
 const [edits,edit]=React.useState<Record<string,string>>({})
 const [classifications,classify]=React.useState<Record<string,string>>({})
 const status=analysisState(p),data=p.analysis
 function review(field:any,next:string){
  run(async()=>{
   const text=next==='已采纳'?(edits[field.label]??field.text).trim():field.text
   if(!text)throw Error('请填写要采纳的内容。')
   const basis=classifications[field.label]||field.basis
   if(next==='已采纳'&&boundaryLabels.includes(field.label)){
    if(!basis)throw Error('请先核对原句并选择来源。')
    if(!field.quote||!researchText(p).includes(field.quote))throw Error('摘要依据已失效。')
   }
   const updated={...field,original:field.original||field.text,text,status:next}
   if(next==='已采纳'&&basis)updated.basis=basis
   await storeAnalysis(p,{...data,fields:data.fields.map((f:any)=>f===field?updated:f)})
   edit({...edits,[field.label]:text})
  })
 }
 return <><header>结构化分析<span className="space"/><button onClick={()=>dialog.close()}>×</button></header>
 <section><small>{status}　{data&&data.model}　{data&&new Date(data.at).toLocaleDateString()}</small><h2>{p.title}</h2>
 {status==='缺少摘要'?<p>请返回论文详情，补查或导入摘要。</p>:status!=='已分析'?<>
 <p>发送标题和摘要前 8000 字符至 {(s as any).bound||'已配置模型'}。仅保留能匹配原文的结果。</p>
 {data&&<p>旧结果已暂停用于地图。重新分析后，假设与局限需要重新审核。其他项目在原文和提取值一致时保留审核状态。</p>}
 <button className="primary" disabled={busy} onClick={()=>run(async()=>{await analyzePaper(p);edit({});classify({})})}>{busy?'正在分析…':data?'更新分析':'开始分析'}</button></>:<p>可逐项修订。采纳的研究问题和技术路线会加入相应图层。原文匹配不能保证解读正确。</p>}
 <output role="status">{msg}</output>
 {status==='已分析'&&!boundaryReady(p)&&<p><button disabled={busy} onClick={()=>run(async()=>{await analyzeBounds(p);classify({});edit(Object.fromEntries(Object.entries(edits).filter(([k])=>!boundaryLabels.includes(k))))})}>补查假设与局限</button>　发送标题与摘要前 8000 字符，保留已审核字段。</p>}
 {data?.boundaryModel&&<small>补查模型　{data.boundaryModel} · {new Date(data.boundaryAt).toLocaleString()}</small>}
 {data&&researchFields.map((label:string)=>{
  const f=data.fields.find((x:any)=>x.label===label)
  const bound=boundaryLabels.includes(label)
  return <div className="extractField" data-field={label} key={label}><h3>{label}<small>{f?.status||(status==='已分析'?boundaryMissing(p,label):status)}</small></h3>
  {bound&&f&&<div className="basisReview">
   <small>来源　{f.basis||'来源待核对'}</small>
   <select aria-label={label+'来源'} disabled={busy||status!=='已分析'} value={classifications[label]||f.basis||''} onChange={e=>classify({...classifications,[label]:e.target.value})}>
   <option value="" disabled>核对后选择来源</option>
   <option value="作者明示">作者明示</option>{f.reason&&<option value="AI 推断">AI 推断</option>}<option value="个人判断">个人判断</option></select>
   <blockquote>{f.quote}</blockquote>{f.reason&&<p>AI 推理依据　{f.reason}</p>}
   {f.original&&f.original!==f.text&&<p>初始提取　{f.original}</p>}
  </div>}
  {f&&<><textarea rows={2} maxLength={600} aria-label={label} disabled={busy||status!=='已分析'} value={edits[label]??f.text} onChange={e=>edit({...edits,[label]:e.target.value})}/>
  {!bound&&<details><summary>摘要原文依据</summary><blockquote>{f.quote}</blockquote>{f.original&&f.original!==f.text&&<p>初始提取　{f.original}</p>}</details>}
  {status==='已分析'&&<><button disabled={busy} onClick={()=>review(f,'已采纳')}>{f.status==='已采纳'?'保存修订':'采纳'}</button><button disabled={busy} onClick={()=>review(f,f.status==='已忽略'?'待审':'已忽略')}>{f.status==='已忽略'?'恢复待审':'忽略'}</button></>}</>}</div>
 })}</section></>
}
function ResearchHome({g,path,dialog}:any){
 const state:any=s
 const {version,busy,msg,setMsg,run}=useResearch()
 const [view,setView]=React.useState('研究概览')
 const sections=[['研究概览','研究概览','发表趋势','学者与团队'],['文献分析','论文分析','方法对比'],['问题与路线','问题与方案','技术演进'],['研究探索','研究机会'],['研究报告','方向报告']]
 const active=sections.find(row=>row.slice(1).includes(view))!
 const last=React.useRef<Record<string,string>>({})
 function select(next:string){last.current[active[0]]=view;if(view!==next){play(false);setView(next)}}
 const [sample,setSample]=React.useState<string[]|null>(null)
 const [comparison,compare]=React.useState<string[]|null>(null)
 const [dimensions,dimension]=React.useState<string[]>(researchFields.slice())
 const [term,search]=React.useState('')
 const [filter,setFilter]=React.useState('全部')
 const [limit,more]=React.useState(30)
 const [year,pick]=React.useState(0)
 const [playing,play]=React.useState(false)
 const idx=React.useMemo(()=>mapIndex({...state,path},false,g.clock,g.until,g.since),[version])
 const papers:any[]=idx.items
 const groups=React.useMemo(()=>recurringGroups(idx.graph).groups,[idx])
 const index=React.useMemo(()=>conceptIndex(papers,state.suggestions,path,false),[idx])
 const concepts=React.useMemo(()=>Array.from(index.nodes.values()) as any[],[index])
 const samples=React.useMemo(()=>profileSources(papers),[idx])
 const scope=g.since?g.clock+'-'+g.since+'-'+g.until:g.until?g.clock+'-'+g.until:'all'
 const summary=state.profiles?.find((v:any)=>samePath(v.path,path)&&v.scope===scope)
 const [revision,revise]=React.useState<any>(null)
 function saveRevision(){
  run(async()=>{
   if(!revision.text.trim())throw Error('请填写修订内容')
   const updated={...summary,items:summary.items.map((item:any,i:number)=>i===revision.i?{...item,text:revision.text.trim(),original:item.original||item.text}:item)}
   await persistLibrary({...state,profiles:state.profiles.map((v:any)=>v===summary?updated:v)})
   revise(null);setMsg('已保存修订')
  })
 }
 const fresh=summary&&summary.key===profileKey(samples)
 const ranked=papers.slice().sort((a,b)=>['核心','重要','相关'].indexOf(a.rank)-['核心','重要','相关'].indexOf(b.rank)||paperYear(b)-paperYear(a))
 const stats=React.useMemo(()=>new Map(papers.map(p=>[p,analysisState(p)])),[idx])
 const pending=ranked.filter(p=>['待分析','内容已变化'].includes(stats.get(p) as string)).slice(0,5)
 const years=Array.from(new Set<number>(papers.map(paperYear).filter(Boolean))).sort((a,b)=>a-b)
 const bins=years.map(y=>papers.filter(p=>paperYear(p)===y).length)
 const filtered=view==='发表趋势'?ranked.filter(p=>!year||paperYear(p)===year):ranked.filter(p=>(filter==='全部'||stats.get(p)===filter)&&p.title.toLowerCase().includes(term.toLowerCase()))
 React.useEffect(()=>{
  if(!playing)return
  const timer=setInterval(()=>pick(y=>years[(years.indexOf(y)+1)%years.length]),2200)
  return ()=>clearInterval(timer)
 },[playing,idx])
 function link(p:any){return <button key={workId(p)} className="reference" onClick={()=>showPaper(p)}>{paperYear(p)||'—'}　{p.title} ↗</button>}
 function conceptList(kind:string){
  const rows=concepts.filter(v=>v.kind===kind).sort((a,b)=>b.papers.size-a.papers.size)
  return <div><h3>{kind==='problem'?'研究问题':'技术路线'}</h3>{!rows.length&&<p>暂无标注。可从论文分析中采纳。</p>}
  {rows.map(row=><details key={row.id}><summary>{row.name} · {row.papers.size} 篇</summary>{Array.from(row.papers).map(link)}</details>)}</div>
 }
 async function batch(){
  checkResearchAI()
  let done=0,failed=''
  for(const [i,p] of pending.entries()){
   if(!dialog.open)break
   setMsg('正在提取 '+(i+1)+' / '+pending.length)
   try{await analyzePaper(p);done++}catch(e){failed=String(e);break}
  }
  setMsg('已完成 '+done+' 篇。'+failed)
 }
 const keys=view==='方法对比'?comparison:view==='研究机会'?sample:null
 const context=keys?.length?papers.filter(p=>keys.includes(workId(p))):['论文分析','发表趋势'].includes(view)?filtered:papers
 const intent:Record<string,string>={'发表趋势':'概括不同年份的主题变化','方法对比':'比较方法、假设和实验条件','学者与团队':'梳理合作线索，注明重名风险','问题与方案':'哪些问题有多种解决方案？','技术演进':'梳理技术路线随时间的变化','研究机会':'提出一个可验证的研究问题和对照方案'}
 return <><header><button onClick={()=>dialog.close()}>← 地图</button><span>{path.join('　›　')}</span><span className="space"/>
 <button disabled={!context.length} title={view+' · '+context.length+' 篇'} onClick={()=>openAssistant({name:view,path,papers:context,prompt:'根据当前范围的本地论文，'+(intent[view]||'归纳主要发现和证据不足之处')})}>✦ AI 助手</button></header>
 <section>
 <div className="eyebrow">RESEARCH　 /　 {timeScope(g)}</div>
 <h1>{path.at(-1)}</h1>
 <p>收录 {papers.length} 篇　 ·　核心 {papers.filter(p=>p.rank==='核心').length} 篇　 ·　重复合作组 {groups.length} 个　 ·　{state.topics.some((p:any)=>samePath(p,path))?'已关注':'未关注'}</p>
 <nav aria-label="方向主页">{sections.map(row=><button key={row[0]} className={active===row?'active':''} aria-pressed={active===row} onClick={()=>select(last.current[row[0]]||row[1])}>{atlasLocale.t(row[0])}</button>)}</nav>
 {active.length>2&&<div className="matrixTabs">{active.slice(1).map(v=><button key={v} aria-pressed={v===view} onClick={()=>select(v)}>{atlasLocale.t(v)}</button>)}</div>}
 <output role="status">{msg}</output>
 {view==='方向报告'&&<DirectionReport {...{path,g,select,version}}/>}
 {view==='问题与方案'&&<Solutions {...{g,path,dialog,index,select}}/>}
 {view==='研究机会'&&<Opportunities {...{g,path,sample,setSample}} papers={ranked} onCompare={(keys:string[])=>{compare(keys);select('方法对比')}}/>}
 {view==='技术演进'&&<Evolution papers={ranked} concepts={concepts} onCompare={(keys:string[])=>{compare(keys);select('方法对比')}}/>}
 {view==='方法对比'&&<Comparison onDiscover={(keys:string[])=>{setSample(keys);select('研究机会')}} papers={ranked} concepts={concepts} selected={comparison} {...{compare,dimensions,dimension}}/>}
 {view==='研究概览'&&<>
 <div className="row"><h3>研究现状</h3><span className="space"/><button className="primary" onClick={()=>select("方向报告")}>查看方向报告 ↗</button><button onClick={()=>select('问题与方案')}>问题与方案 ↗</button></div>
 {summary&&<><small>{fresh?'AI 综述':'旧版综述 · 样本文献已变化'}　{summary.model} · {new Date(summary.at).toLocaleDateString()}</small>
 {summary.items.map((x:any,i:number)=>{
  const p=papers.find(p=>workId(p)===x.key)
  return <div key={i}>{revision?.i===i?<><textarea rows={4} maxLength={1600} value={revision.text} onChange={e=>revise({i,text:e.target.value})}/><button disabled={busy} onClick={saveRevision}>保存修订</button><button onClick={()=>revise(null)}>取消</button></>:<p>{x.text} {fresh&&<button disabled={busy||!!revision} onClick={()=>revise({i,text:x.text})}>{x.original?"已修订 · 编辑":"修订"}</button>}</p>}<details><summary>来源 [{i+1}]　{x.title}</summary><blockquote>{x.quote}</blockquote>{x.original&&<p>初始综述　{x.original}</p>}{p&&link(p)}</details></div>
 })}</>}
 {!fresh&&<button className="primary" disabled={busy||!samples.length} onClick={()=>run(()=>generateProfile(path,samples,scope))}>✦ {summary?'更新':'生成'}综述 · {samples.length} 篇</button>}
 <details><summary>综述依据 · 优先核心和近期文献</summary><p>仅基于本地样本。点击生成时向模型发送方向、最多六篇书目信息及每篇前 2400 字符摘要。样本未变时复用结果。</p>{samples.map(link)}</details>
 {!samples.length&&<p>暂无可用摘要，请先收录论文并补充摘要。</p>}
 <h3>近五年收录分布 · 按发表年份</h3>
 <div className="trend">{Array.from({length:5},(_,i)=>new Date().getFullYear()-4+i).map(y=>{
  const n=bins[years.indexOf(y)]||0
  return <button key={y} onClick={()=>{select('发表趋势');pick(y)}}>{n}<i style={{height:72*n/Math.max(1,...bins)+'px'}}/>{y}</button>
 })}</div>
 <div className="researchCols">{conceptList('problem')}{conceptList('method')}</div>
 <div className="researchCols"><div><h3>代表文献 · 按个人评级</h3>{ranked.slice(0,5).map(link)}</div>
 <div><h3>最近收录</h3>{papers.slice().sort((a,b)=>stampOf(b,'added')-stampOf(a,'added')).slice(0,5).map(link)}</div></div>
 </>}
 {view==='发表趋势'&&<>
 <h3>按发表年份 · 本地收录量</h3>
 <div className="trend">{years.map((y,i)=><button key={y} className={year===y?'active':''} onClick={()=>{play(false);pick(y)}}>{bins[i]}<i style={{height:120*bins[i]/Math.max(...bins)+'px'}}/>{y}</button>)}</div>
 <button disabled={years.length<2} onClick={()=>{if(!playing&&!year)pick(years[0]);play(!playing)}}>{playing?'暂停':'逐年播放'}</button>
 <button onClick={()=>{pick(0);play(false)}}>全部年份</button>
 <small>　缺少年份 {papers.length-bins.reduce((a,b)=>a+b,0)} 篇</small>
 <h3>{year||'全部'} · {filtered.length} 篇</h3>{filtered.slice(0,limit).map(link)}</>}
 {view==='学者与团队'&&<div className="researchCols"><div><button onClick={()=>networkPanel(papers)}>查看合作网络</button><h3>常见署名</h3>{idx.graph.ranking.slice(0,30).map((a:any)=><details key={a.id}><summary>{a.name} · {a.records.length} 篇</summary><button onClick={()=>openDossier(a.id)}>学者档案 ↗</button>{a.records.map((r:any)=>link(r.paper))}</details>)}</div>
 <div><h3>重复合作线索</h3><p>依据共同署名推测，团队身份尚需核实。</p>{groups.slice(0,20).map((t:any)=><details key={JSON.stringify(t.ids)}><summary>{t.ids.map((id:string)=>idx.graph.people.get(id).name).join(' · ')}　{t.records.length} 篇</summary>{t.records.map((r:any)=>link(r.paper))}</details>)}</div></div>}
 {view==='论文分析'&&<>
 <h3>结构化提取</h3>
 <p>只分析新增或变化的论文，逐篇保存。点击后向已配置的模型发送标题和摘要前 8000 字符。关闭主页后停止后续请求。</p>
 <details><summary>下一批 · {pending.length} 篇</summary>{pending.map(link)}</details>
 {pending.some(p=>p.analysis)&&<p>更新后假设与局限需重新审核，其他字段仅保留引文和提取值均未改变的审核结果。</p>}
 <button className="primary" disabled={busy||!pending.length} onClick={()=>run(batch)}>分析下一批 · {pending.length} 篇</button>
 <input placeholder="在当前方向搜索标题" value={term} onChange={e=>search(e.target.value)}/>
 {['全部','待分析','内容已变化','已分析','缺少摘要'].map(v=><button key={v} className={filter===v?'active':''} onClick={()=>setFilter(v)}>{atlasLocale.t(v)} · {v==='全部'?papers.length:papers.filter(p=>stats.get(p)===v).length}</button>)}
 {filtered.slice(0,limit).map(p=><div className="paperLine" key={workId(p)}>{link(p)}<button onClick={()=>openExtraction(p)}>{stats.get(p) as string} ↗</button></div>)}</>}
 {['论文分析','发表趋势'].includes(view)&&filtered.length>limit&&<button onClick={()=>more(limit+30)}>查看更多</button>}
 </section></>
}

function Solutions({g,path,dialog,index,select}:any){
 const data=React.useMemo(()=>solutionIndex(index),[index])
 const [kind,mode]=React.useState('problem')
 const [key,choose]=React.useState('')
 const [term,search]=React.useState('')
 const [limit,more]=React.useState(30)
 const reverse=kind==='problem'?'method':'problem'
 const rows=data[kind].filter(r=>r.node.name.toLowerCase().includes(term.trim().toLowerCase()))
 const row=rows.find(r=>r.node.id===key)||rows[0]
 const unpaired=row?[...row.node.papers].filter(p=>!row.papers.has(p)):[]
 function switchTo(type:string,id=''){mode(type);choose(id);search('');more(30)}
 function locate(other:any){
  if(scene!==g)return
  dialog.close()
  s.path=path.slice()
  Object.assign(g,{global:false,personal:false,lens:kind,anchor:row.node.id,offset:0,lines:true,minShared:1,example:false,pinned:[row.node.id,other.id],fit:null,refit:true})
  g.reset();focusTree()
 }
 function title(p:any){return <button className="reference" onClick={()=>showPaper(p)}>{paperYear(p)||'—'}　{p.title} ↗</button>}
 return <div className="solutions">
 <div className="row">{['problem','method'].map(type=><button key={type} aria-pressed={kind===type} className={kind===type?'active':''} onClick={()=>switchTo(type)}>{type==='problem'?'按问题':'按方法'} · {data[type].length}</button>)}
 <span className="space"/><small>{data.paired.size} 篇文献同时标注了问题和方法</small></div>
 <p>关联来自同一篇论文的标注。多项标注可能对应不同实验，需核对原文才能判断方法是否解决了问题。</p>
 <details className="solutionPending"><summary>待审核 · {data.pending.length} 项　未计入关联</summary>
 {data.pending.map((v,i)=><article key={i}><strong>{v.label} · {v.text}</strong>{title(v.p)}
 {v.quote?<><blockquote>{v.quote}</blockquote><button onClick={()=>openExtraction(v.p)}>审核摘要分析 ↗</button></>:<p>{v.reason}　请在「导入 → AI 建议」中审核。</p>}</article>)}</details>
 {!data[kind].length?<><p>当前范围还没有{lensNames[kind]}标注。可从论文分析中采纳相关字段，或在地图中手动标注。</p><button onClick={()=>select('论文分析')}>查看论文分析 ↗</button></>:
 <div className="solutionGrid">
 <div><input type="search" placeholder={'查找'+lensNames[kind]} aria-label={'查找'+lensNames[kind]} value={term} onChange={e=>{search(e.target.value);more(30)}}/>
 <div className="solutionList">{rows.slice(0,Math.max(limit,rows.indexOf(row)+1)).map(r=><button key={r.node.id} aria-pressed={r===row} onClick={()=>choose(r.node.id)}>{r.node.name}<small>{r.links.length} 项关联 · {r.node.papers.size} 篇</small></button>)}
 {!rows.length&&<p>未找到匹配项。</p>}{rows.length>limit&&<button onClick={()=>more(limit+30)}>显示更多</button>}</div></div>
 {row&&<div key={row.node.id}><div className="eyebrow">{lensNames[kind]}　/　{row.node.papers.size} 篇</div><h3>{row.node.name}</h3>
 {row.links.map(({node,papers},i)=><article key={node.id}>
 <small>{lensNames[reverse]}</small>
 <div className="row"><button className="reverseLink" onClick={()=>switchTo(reverse,node.id)}>{node.name} ⇄</button>
 <button className="flat" onClick={()=>locate(node)}>地图定位 ↗</button></div>
 <details open={i===0}><summary>共同文献 · {papers.length} 篇</summary>
 {papers.map(p=><div className="solutionProof" key={workId(p)}>{title(p)}
 {[row.node,node].map(n=><div key={n.id}><small>{lensNames[n.kind]}　{[...n.proof.get(p)].join(' / ')}</small></div>)}</div>)}</details></article>)}
 {!!unpaired.length&&<details open={!row.links.length}><summary>缺少{lensNames[reverse]}标注 · {unpaired.length} 篇</summary>
 {unpaired.map(p=><div key={workId(p)}>{title(p)}<button className="flat" onClick={()=>openExtraction(p)}>论文分析 ↗</button></div>)}</details>}
 </div>}</div>}
 </div>
}

function DirectionReport({path,g,select,version}:any){
 const r=React.useMemo(()=>{
  const current=mapIndex({...s,path},false,g.clock,g.until,g.since)
  return directionReport(s,path,current.items)
 },[version,path,g.clock,g.until,g.since])
 const {papers,abstracts,analyzed,cited,index}=r
 const pairs=index.problem.flatMap(row=>row.links.map(link=>({problem:row.node.name,method:link.node.name,count:link.papers.length}))).sort((a,b)=>b.count-a.count)
 const metrics=[['已收录',papers],['有摘要',abstracts],['已分析',analyzed],['报告引用',cited]]
 const ranges=[...new Set(papers.map(paperYear).filter(Boolean))].sort((a,b)=>a-b)
 const span=ranges.length>1?ranges[0]+'–'+ranges.at(-1):ranges[0]
 function ref(p:any){return <button className="reference" onClick={()=>showPaper(p)}>{paperYear(p)||'—'}　{p.title} ↗</button>}
 function head(n:string,name:string,to:string){
  return <div className="row"><small>{n}</small><h3>{name}</h3><span className="space"/><button className="flat" onClick={()=>select(to)}>{to} ↗</button></div>
 }
 function conceptRows(rows:any[],empty:string){
  if(!rows.length)return <p>{empty}</p>
  return rows.slice().sort((a,b)=>b.node.papers.size-a.node.papers.size).map(({node,links})=><details key={node.id}>
   <summary>{node.name}　·　{node.papers.size} 篇</summary>
   <p>{links.length?'共同标注　'+links.map(l=>l.node.name+'（'+l.papers.length+'）').join('、'):'尚无对应标注'}</p>
   {[...node.papers].map(p=><div key={workId(p)}>{ref(p)}<small>{[...node.proof.get(p)].join(' / ')}</small></div>)}
  </details>)
 }
 return <div className="directionReport">
 <div className="eyebrow">方向分析报告　/　{new Date(r.at).toLocaleString()}</div>
 <p>含当前方向及子方向 · {(g.clock==='pub'?'发表':'收录')+' · '+timeScope(g)} · 按文献去重，不含候选</p>
 <div className="reportCoverage">{metrics.map(([name,rows])=><div key={name}><strong>{rows.length}</strong>{name}</div>)}</div>
 {!papers.length?<p>当前范围没有已收录文献。请检查时间范围或先确认收录。</p>:<>
 <p>{span?'已知发表年份 '+span+'。':''} {papers.length-abstracts.length} 篇缺少摘要，{abstracts.length-analyzed.length} 篇有摘要但没有当前有效的结构化分析，其中 {r.outdated.length} 篇内容已变化。</p>
 <details><summary>统计口径与抽样范围</summary>
 <p>已分析指当前标题与摘要匹配最近一次单篇分析，包含尚未审核的分析。报告只引用已采纳字段、已有标注和保存的问题依据，未分析的标注文献也可能被引用。单篇分析最多读取摘要前 8000 字符，跨论文发现问题每次最多对照 8 篇、每篇前 3000 字符。各组可能重叠。</p>
 </details>
 {head('01','研究概况','论文分析')}
 <p>本地样本共标注 {index.problem.length} 个研究问题、{index.method.length} 条技术路线。已核对 {r.bounds.filter(f=>f.label==='关键假设').length} 条关键假设、{r.bounds.filter(f=>f.label==='主要局限').length} 条方法局限，另有 {r.questions.length} 个待解问题附有文献依据。</p>
 {!!pairs.length&&<div className="reportPairs"><small>按共同标注文献数排列 · 最多展示三组</small>
 {pairs.slice(0,3).map(({problem,method,count},i)=><div key={i}><span>{problem}</span><span>{method}</span><strong>{count} 篇</strong></div>)}</div>}
 {index.paired.size>0&&<p>{index.paired.size} 篇文献同时标注了研究问题和技术路线。共同标注不能说明方法有效。</p>}
 {!r.findings.length?<p>尚无可以引用的已审核核心思想。</p>:r.findings.map(f=><details key={workId(f.p)}><summary>{f.text}</summary><blockquote>{f.quote}</blockquote>{ref(f.p)}</details>)}
 {head('02','主要研究问题','问题与方案')}
 {conceptRows(index.problem,'暂无已确认的问题标注。')}
 {head('03','技术路线','技术演进')}
 {conceptRows(index.method,'暂无已确认的方法标注。')}
 {head('04','关键假设与局限','方法对比')}
 {!r.bounds.length?<p>暂无来源已核对的假设或局限。摘要缺少信息不能作为方法缺陷的依据。</p>:boundaryLabels.map(label=><div key={label}>{r.bounds.filter(f=>f.label===label).map(f=><details key={workId(f.p)}>
 <summary><small>{f.label} · {f.basis}</small>　{f.text}</summary>
 <blockquote>{f.quote}</blockquote>{f.reason&&<p>AI 推理依据　{f.reason}</p>}{ref(f.p)}</details>)}</div>)}
 {head('05','值得验证的问题','研究机会')}
 {!r.questions.length&&<p>目前没有附有效文献依据的已保存待解问题。待审候选不会写入报告。</p>}
 {r.questions.map(({entry,folder,evidence})=><details key={entry.id}><summary>{entry.title||'未命名问题'}　·　{entry.stage||'待验证'}</summary>
 <small>{folder.join(' › ')} · {entry.opportunityRef?'已保存的 AI 线索':'个人记录 · 关联文献未经引文核验'}</small>
 {entry.next&&<p>验证办法　{entry.next}</p>}
 {evidence.map(({p,quote},i)=><div key={i}>{quote&&<blockquote>{quote}</blockquote>}{ref(p)}</div>)}</details>)}
 {!!r.excluded&&<p>另有 {r.excluded} 条记录因来源不完整、已变化或超出范围而未引用。原记录仍保留在个人笔记中。</p>}
 <div className="row"><small>06</small><h3>文献依据 · {cited.length} 篇</h3></div>
 {!cited.length?<p>当前没有可引用资料。可在论文分析中提取并审核，或手动标注问题与方法。</p>:<details><summary>查看去重后的完整清单</summary>
 {cited.map(p=><div key={workId(p)}>{ref(p)}<small>{p.authors.slice(0,3).join(' · ')}{p.authors.length>3?' 等':''}　{p.doi}</small></div>)}</details>}
 <p>以上仅反映本地收录样本，不能据此判断整个领域的研究空白。</p>
 </>}
 </div>
}

// Backdrop events target the dialog itself. Reuse Escape guards for unsaved edits.
function bindDrawer(dialog:HTMLDialogElement,react=true){
 dialog.classList.add('slideDrawer')
 let start:PointerEvent|null=null
 const outside=(e:MouseEvent)=>e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left
 dialog.addEventListener('pointerdown',e=>{start=e.button===0&&outside(e)?e:null},true)
 dialog.addEventListener('pointercancel',()=>{start=null})
 dialog.addEventListener('click',e=>{
  const down=start;start=null
  if(!down||!outside(e)||Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)>6)return
  if(dialog.dispatchEvent(new Event('cancel',{cancelable:true}))&&dialog.open)dialog.close()
 })
 if(react){
  const cleanup=dialog.onclose
  dialog.onclose=e=>{
   const finish=()=>cleanup?.call(dialog,e)
   const exit=dialog.getAnimations().find(a=>(a as CSSTransition).transitionProperty==='transform')
   if(exit)exit.finished.then(finish,finish)
   else finish()
  }
 }
}
