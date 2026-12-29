function Evolution({papers,concepts,onCompare}:any){
 const {links,routes}=React.useMemo(()=>evolutionData(papers,concepts),[papers,concepts])
 const [route,change]=React.useState('')
 const [kind,filter]=React.useState('全部')
 const [active,focus]=React.useState('')
 const [target,pick]=React.useState('')
 const [rel,setRel]=React.useState('改进')
 const [note,write]=React.useState('')
 const [cut,until]=React.useState(0)
 const [playing,play]=React.useState(false)
 const [offsets,page]=React.useState<Record<string,number>>({})
 const [error,status]=React.useState('')
 const [busy,lock]=React.useState(false)
 const frame=React.useRef<HTMLDivElement>(null)
 const pool:any[]=routes.get(route)||papers
 const groups=new Map<number,any[]>()
 for(const p of pool){
  const y=paperYear(p)
  if(!groups.has(y))groups.set(y,[])
  groups.get(y)!.push(p)
 }
 const years=[...groups.keys()].sort((a,b)=>(a||9999)-(b||9999))
 const dated=years.filter(Boolean)
 const columns=years.filter(y=>!cut||y&&y<=cut)
 const nodes=new Map<any,any>()
 let height=158
 columns.forEach((y,i)=>{
  const rows=groups.get(y)!,start=offsets[y]||0
  rows.slice(start,start+5).forEach((p,j)=>{
   nodes.set(p,{x:20+i*260,y:72+j*80})
   height=Math.max(height,150+j*80)
  })
 })
 const selected=papers.find((p:any)=>workId(p)===active)
 const other=papers.find((p:any)=>workId(p)===target)
 const visible=links.filter((e:any)=>kind==='全部'||(kind==='人工标注'?e.manual:e.kind===kind))
 const edges=visible.filter((e:any)=>nodes.has(e.source)&&nodes.has(e.target))
 const related=visible.filter((e:any)=>e.source===selected||e.target===selected)
 const width=columns.length*260
 const existing=other&&selected?.lineage?.find((l:any)=>l.target===target&&l.kind===rel)
 React.useEffect(()=>{write(existing?.note||'')},[active,target,rel,existing?.note])
 React.useEffect(()=>{
  if(!playing)return
  const id=setTimeout(()=>{
   const next=dated[dated.indexOf(cut)+1]
   if(next)until(next);else play(false)
  },1800)
  return ()=>clearTimeout(id)
 },[playing,cut])
 React.useLayoutEffect(()=>{
  if(cut&&frame.current)frame.current.scrollLeft=frame.current.scrollWidth
 },[cut])
 function select(p:any){
  play(false);focus(workId(p));pick('');write('');status('')
 }
 async function save(p:any,ref:any,type:string,text:string,remove=false){
  lock(true);status('')
  try{await saveRelation(p,ref,type,text,remove);write('');status(remove?'已移除标注':'关系已保存')}
  catch(e){status(String(e))}finally{lock(false)}
 }
 if(!papers.length)return <p>该方向暂未收录论文。</p>
 return <div className="evolution">
 <div className="evoFilters">
 <select aria-label="技术路线" value={route} onChange={e=>{change(e.target.value);page({});until(0);play(false);focus('')}}><option value="">所有路线 · {papers.length} 篇</option>
 {Array.from(routes.entries()).map(([name,rows]:any)=><option key={name} value={name}>{name} · {rows.length}</option>)}</select>
 <select aria-label="关系类型" value={kind} onChange={e=>filter(e.target.value)}>{['全部','引用','同路线','人工标注','继承','改进','交叉','竞争'].map(k=><option key={k} value={k}>{atlasLocale.t(k)}</option>)}</select>
 <button disabled={dated.length<2} onClick={()=>{if(!playing){until(dated[0]);focus('')}play(!playing)}}>{playing?'暂停':'逐年展开'}</button>
 <button onClick={()=>{play(false);until(0)}}>全部年份</button>
 </div>
 {route&&pool.length>1&&<button onClick={()=>onCompare(pool.slice().sort((a,b)=>paperYear(b)-paperYear(a)).slice(0,6).map(workId))}>对比该路线最近 {Math.min(pool.length,6)} 篇</button>}
 <p className="legend">实线从被引论文指向引用者　·　虚线连接同一路线相邻工作　·　金色为人工标注</p>
 {!routes.size&&<p>暂无技术路线。可在论文分析中采纳「技术路线」，或在地图中手动标注文献。</p>}
 <small>按发表年份排列。相邻或引用均不能证明技术继承。每列最多显示 5 篇，点击论文查看全部相关连线。</small>
 <div className="evoFrame" ref={frame}><div style={{width,height,position:'relative'}}>
 <svg aria-hidden="true" width={width} height={height}>
 {edges.map((e:any)=>{
  const a=nodes.get(e.source),b=nodes.get(e.target),side=a.x===b.x
  const dir=b.x>=a.x?1:-1
  const x1=a.x+(side||dir>0?188:0),x2=b.x+(side?188:dir>0?0:188)
  const gap=side?52:(x2-x1)/2
  const bend=Math.abs(x2-x1)>260?-39:0
  const d='M'+x1+','+(a.y+29)+' C'+(x1+gap)+','+(a.y+29)+' '+(side?x2+gap:x2-gap)+','+(b.y+29)+' '+x2+','+(b.y+29)
  return <path key={e.key} d={d} className={(e.manual?'manual':e.kind==='同路线'?'route':'citation')+(active&&!related.includes(e)?' dim':'')} markerEnd={e.kind==='引用'?'url(#evoArrow)':undefined}/>
 })}
 <defs><marker id="evoArrow" markerWidth="7" markerHeight="7" refX="7" refY="3" orient="auto"><polygon points="0 0,7 3,0 6" fill="var(--accent)"/></marker></defs>
 </svg>
 {columns.map((y,i)=>{
  const n=groups.get(y)!.length,start=offsets[y]||0
  return <div className="evoYear" key={y} style={{left:20+i*260}}>{y||'年份未知'}　<small>{n} 篇</small>
  {n>5&&<button onClick={()=>{page({...offsets,[y]:start+5<n?start+5:0});focus('')}}>{start/5+1}/{Math.ceil(n/5)} ›</button>}</div>
 })}
 {Array.from(nodes.entries()).map(([p,pos])=><button key={workId(p)} style={{left:pos.x,top:pos.y}} className={'evoWork '+(p===selected?'chosen':'')} title={p.title} onClick={()=>select(p)}><i>{p.rank==='核心'?'◆':'●'}</i><span>{p.title}</span></button>)}
 </div></div>
 {!selected?<p>◆ 为你标记的核心论文。选择论文后可查看摘要、标注关系或发起对比。</p>:<>
 <h3>{selected.title}</h3>
 <button onClick={()=>showPaper(selected)}>查看摘要 ↗</button>
 <button onClick={()=>openExtraction(selected)}>结构化分析 ↗</button>
 <p>当前关系筛选下关联 {related.length} 条 · 包括图外的本方向文献</p>
 {related.map((e:any)=>{
  const peer=e.source===selected?e.target:e.source
  return <div className="relation" key={e.key}><small>{e.manual?'人工标注':e.kind==='引用'?'OpenAlex':'路线标注'}</small>
  <p>{e.kind==='引用'?(e.target===selected?'本篇引用':'本篇被引用于'):e.kind==='同路线'?'同路线':e.target===selected?'本篇相对下文 · '+e.kind:'下文相对本篇 · '+e.kind}　{peer.title}</p>
  {e.kind!=='引用'&&<blockquote>{e.note}</blockquote>}
  <button onClick={()=>showPaper(peer)}>查看对方</button><button onClick={()=>onCompare([active,workId(peer)])}>对比两篇</button>
  {e.manual&&<button disabled={busy} onClick={()=>save(e.target,e.source,e.kind,'',true)}>删除标注</button>}</div>
 })}
 <details open={!related.length||!!target}><summary>选择另一篇论文 · 对比或标注关系</summary>
 <select aria-label="关联论文" value={target} onChange={e=>pick(e.target.value)}><option value="">选择对照论文</option>
 {papers.filter((p:any)=>p!==selected).map((p:any)=><option key={workId(p)} value={workId(p)}>{paperYear(p)||'—'} · {p.title}</option>)}</select>
 <button disabled={!other} onClick={()=>onCompare([active,target])}>对比两篇</button>
 <label>本篇相对于对照论文<select value={rel} onChange={e=>setRel(e.target.value)}>{['继承','改进','交叉','竞争'].map(k=><option key={k} value={k}>{atlasLocale.t(k)}</option>)}</select></label>
 <textarea placeholder="记录关系依据，例如原文段落或实验差异" value={note} maxLength={600} onChange={e=>write(e.target.value)}/>
 <button className="primary" disabled={busy||!other||!note.trim()} onClick={()=>save(selected,other,rel,note)}>{existing?'更新标注':'保存标注'}</button></details>
 <output role="status">{error}</output></>}
 </div>
}
function Comparison({papers,selected,compare,dimensions,dimension,onDiscover}:any){
 const [term,search]=React.useState('')
 const [pending,show]=React.useState(false)
 const [focus,onlyBounds]=React.useState(false)
 const {busy,msg,setMsg,run}=useResearch()
 const mounted=React.useRef(true)
 React.useEffect(()=>()=>{mounted.current=false},[])
 const [limit,more]=React.useState(40)
 const keys=selected??papers.slice(0,3).map(workId)
 const rows=keys.map((id:string)=>papers.find((p:any)=>workId(p)===id)).filter(Boolean)
 const todo=rows.filter(p=>researchText(p)&&!boundaryReady(p))
 const visibleFields=focus?boundaryLabels:dimensions
 async function checkBounds(){
  let done=0,skipped=0
  for(const p of todo){
   if(!mounted.current)break
   setMsg('正在核对 '+(done+1)+' / '+todo.length)
   await analyzeBounds(p)
   done++
   if(!boundaryReady(p))skipped++
  }
  if(mounted.current){show(true);setMsg('已处理 '+done+' 篇'+(skipped?'，其中 '+skipped+' 篇部分信息不足。':'。'))}
 }
 const matches=papers.filter((p:any)=>p.title.toLowerCase().includes(term.trim().toLowerCase()))
 const toggle=(arr:string[],v:string)=>arr.includes(v)?arr.filter(k=>k!==v):[...arr,v]
 if(!papers.length)return <p>请先在该方向收录文献。</p>
 return <div className="comparison">
 <details open={rows.length<2}><summary>选择论文 · {rows.length} / 6　{selected===null?'默认按评级和年份选取':''}</summary>
 <input value={term} placeholder="按标题查找" onChange={e=>search(e.target.value)}/>
 <button onClick={()=>compare([])}>清空选择</button>
 {matches.slice(0,limit).map((p:any)=>{
  const id=workId(p)
  return <label key={id}><input type="checkbox" checked={keys.includes(id)} disabled={keys.length>=6&&!keys.includes(id)} onChange={()=>compare(toggle(keys,id))}/>{paperYear(p)||'—'}　{p.title}</label>
 })}
 {matches.length>limit&&<button onClick={()=>more(limit+40)}>更多</button>}</details>
 <details><summary>选择对比维度 · {dimensions.length} / 9</summary>
 {researchFields.map((f:string)=><button key={f} aria-pressed={dimensions.includes(f)} className={dimensions.includes(f)?'active':''} onClick={()=>dimension(toggle(dimensions,f))}>{atlasLocale.t(f)}</button>)}</details>
 <div className="boundPanel">
 <button className={focus?'active':''} aria-pressed={focus} onClick={()=>onlyBounds(!focus)}>{focus?'返回所选维度':'只看假设与局限'}</button>
 <button className="primary" disabled={!todo.length||busy} onClick={()=>{onlyBounds(true);run(checkBounds)}}>{busy?'正在分析…':'分析假设与局限 · '+todo.length+' 篇'}</button>
 <p>仅发送待分析论文的标题和摘要前 8000 字符。新论文同步提取九项，旧论文仅补查缺项。摘要未提及或信息不足，均不能据此判断方法有缺陷。</p>
 {focus&&<p>「作者明示」由模型标注，需核对原文。「AI 推断」是待验证的判断，采纳后仍保留来源。</p>}
 <output role="status">{msg}</output>
 </div>
 <button disabled={rows.filter((p:any)=>researchText(p)).length<2} onClick={()=>onDiscover(keys)}>用所选论文探索研究机会 ↗</button>
 <label><input type="checkbox" checked={pending} onChange={e=>show(e.target.checked)}/>显示待审核内容</label>
 {rows.length>0&&!rows.some((p:any)=>analysisState(p)==='已分析')&&<p>所选论文尚无可用的结构化结果。可从列标题下方进入分析，或在「论文分析」批量提取。</p>}
 <p>展开单元格查看摘要原文。点击列标题查看论文，进入分析可修订和审核。</p>
 {!rows.length||!visibleFields.length?<p>请选择论文和维度。</p>:<div className="compareScroll"><table>
 <thead><tr><th>对比维度</th>{rows.map((p:any)=><th key={workId(p)}><button className="reference" onClick={()=>showPaper(p)}>{paperYear(p)||'—'} · {p.title} ↗</button><button onClick={()=>openExtraction(p)}>分析与修订</button><button onClick={()=>compare(toggle(keys,workId(p)))}>移除</button></th>)}</tr></thead>
 <tbody>{visibleFields.map((label:string)=><tr key={label}><th>{label}</th>
 {rows.map((p:any)=>{
  const field=comparisonField(p,label,pending)
  if(boundaryLabels.includes(label))return <td key={workId(p)} className="boundaryCell">
   {field.missing?<small>{field.missing}</small>:<>
   <small data-origin={field.basis}>{field.basis} · {field.status}</small><div>{field.text}</div>
   <details><summary>核对原句{field.reason?'与推理':''}</summary><blockquote>{field.quote}</blockquote>{field.reason&&<p>AI 推理依据　{field.reason}</p>}</details></>}
   {analysisState(p)==='已分析'&&p.analysis.fields.some(f=>f.label===label)&&<button className="flat" disabled={busy} onClick={()=>openExtraction(p,label)}>审核与修订 ↗</button>}
  </td>
  return <td key={workId(p)}>{field.missing?<small>{field.missing}</small>:<details><summary>{field.status==='待审'?'待审 · ':''}{field.text}</summary><blockquote>{field.quote}</blockquote></details>}</td>
 })}</tr>)}</tbody></table></div>}
 </div>
}
