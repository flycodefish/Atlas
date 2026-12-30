type Memo={questionEvidence?:{id:string;stamp:string;quote:string}[];opportunityRef?:string;removedRefs?:string[];id:string;kind:string;title:string;body:string;stage:string;next:string;refs:string[];updated:string;created:string}
type Folder={path:string[];level:number;entries:Memo[];watched?:boolean}
declare const masteryLevels:string[],entryKinds:string[],ideaStages:string[]
declare function personalAt(state:unknown,path:string[]):Folder
declare function personalChange(state:unknown,path:string[],patch:object):unknown
declare function personalList(state:unknown,term:string,filter:string):Folder[]
declare function stopClock(g:any):void
declare function syncClock(g:any):void
declare function closeDrawer():void
declare function focusTree():void
declare function zoomPath(g:any,path:string[]):void
declare function showPaper(p:unknown):void
function openNotebook(g:any,path:string[]|null,seed:Memo|null=null){
 if(g){stopClock(g);syncClock(g);closeDrawer()}
 const dialog=document.createElement('dialog')
 dialog.className='paperPanel notebook'
 dialog.setAttribute('aria-label','个人研究记录')
 document.body.append(dialog)
 dialog.onclose=()=>{ReactDOM.unmountComponentAtNode(dialog);dialog.remove()}
 ReactDOM.render(<Notebook seed={seed} initial={path} dialog={dialog} g={g}/>,dialog)
 bindDrawer(dialog)
 dialog.showModal()
}
function Notebook({initial,dialog,g,seed}:{seed:Memo|null;initial:string[]|null;dialog:HTMLDialogElement;g:any}){
 const state:any=s
 const [,refreshLog]=React.useReducer(n=>n+1,0)
 const [folder,setFolder]=React.useState(initial)
 const [draft,write]=React.useState<Memo|null>(seed)
 const [term,setTerm]=React.useState('')
 const [filter,select]=React.useState('全部')
 const [msg,status]=React.useState('')
 const [busy,lock]=React.useState(false)
 const [dirty,mark]=React.useState(!!seed&&!seed.id)
 const [refTerm,findRef]=React.useState('')
 const rec=folder?personalAt(state,folder):null
 const papers:any[]=state.papers.filter((p:any)=>p.rank!=='候选')
 const lookup=new Map<string,any>(papers.map(p=>[p._id,p]))
 const watching=state.topics.some((p:string[])=>JSON.stringify(p)===JSON.stringify(folder))
 const visible=personalList(state,term,filter)
 const leave=()=>!busy&&(!dirty||confirm('放弃尚未保存的修改？'))
 function close(){if(leave())dialog.close()}
 React.useLayoutEffect(()=>{
  dialog.oncancel=e=>{e.preventDefault();close()}
  dialog.onkeydown=e=>e.stopPropagation()
 })
 function navigate(p:string[]|null,entry:Memo|null=null){
  if(!leave())return
  mark(false);setFolder(p);write(entry);findRef('');status('');dialog.scrollTop=0
 }
 async function commit(patch:object){
  if(!folder||busy)return
  lock(true)
  try{
   validateQuestionDraft(state,folder,(patch as any).entry)
   await persistLibrary(personalChange(state,folder,patch),['研究记录','更新笔记或掌握程度'])
   document.dispatchEvent(new Event('researchchange'))
   mark(false);write(null);status('已保存到本机');dialog.scrollTop=0
   if(g)focusTree()
   if(seed&&(patch as any).entry&&document.querySelector('.cross[open]')){dialog.close();notify('笔记已保存')}
  }catch(e){status(String(e))}finally{lock(false)}
 }
 function edit(p:Partial<Memo>){mark(true);status('');write({...draft!,...p})}
 function view(path:string[]){
  if(!leave())return
  dialog.close();if(!g){tab='探索';go(path);return}g.personal=true;g.since=g.until=0;zoomPath(g,path)
 }
 function entryCard(e:Memo,path:string[]){
  return <article className="card" key={e.id}>
  <small>{e.kind}　{e.stage}　·　{new Date(e.updated).toLocaleString()}</small>
  {e.title&&<h3>{e.title}</h3>}<p>{e.body}</p>
  {e.next&&<p>下一步　{e.next}</p>}
  {!!e.removedRefs?.length&&<small>已移除 {e.removedRefs.length} 篇关联文献</small>}{e.refs.map(id=>lookup.has(id)?<button className="reference" key={id} onClick={()=>showPaper(lookup.get(id))}>{lookup.get(id).title} ↗</button>:<small key={id}>关联文献已移除</small>)}
  <div className="row"><button onClick={()=>navigate(path,e)}>编辑</button>
  {!folder&&<button onClick={()=>view(path)}>定位方向 ↗</button>}
  {folder&&<button onClick={()=>{if(confirm('删除这条记录？'))commit({remove:e.id})}}>删除</button>}</div>
  </article>
 }
 const idea=draft&&['研究想法','待解问题'].includes(draft.kind)
 return <><header><button onClick={()=>navigate(null)}>我的记录</button><span className="space"/><button aria-label="关闭笔记" onClick={close}>×</button></header>
 <section><fieldset disabled={busy}>
 {folder&&rec?<><small>{folder.slice(0,-1).join(' › ')}</small><h2>{folder.at(-1)}</h2>
 {draft?<form onSubmit={e=>{e.preventDefault();commit({entry:{...draft,stage:idea?draft.stage||ideaStages[0]:'',next:idea?draft.next:''}})}}>
 <label>记录类型<select value={draft.kind} onChange={e=>edit({kind:e.target.value})}>{entryKinds.map(x=><option key={x} value={x}>{atlasLocale.t(x)}</option>)}</select></label>
 <input value={draft.title} placeholder="标题（选填）" maxLength={160} onChange={e=>edit({title:e.target.value})}/>
 <textarea onKeyDown={e=>{if(e.ctrlKey&&e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit()}}} autoFocus required rows={7} maxLength={30000} value={draft.body} placeholder={idea?'你观察到什么现象？如何验证？':'记录理解、证据或自己的判断…'} onChange={e=>edit({body:e.target.value})}/>
 {idea&&<><label>验证进度<select value={draft.stage||ideaStages[0]} onChange={e=>edit({stage:e.target.value})}>{ideaStages.map(x=><option key={x} value={x}>{atlasLocale.t(x)}</option>)}</select></label>
 <input value={draft.next} placeholder="下一步准备做什么？" onChange={e=>edit({next:e.target.value})}/></>}
 <details><summary>关联文献 · {draft.refs.length} 篇</summary>
 <input placeholder="搜索已收录的论文标题" value={refTerm} onChange={e=>findRef(e.target.value)}/>
 {draft.refs.map(id=><button type="button" key={id} onClick={()=>edit({refs:draft.refs.filter(x=>x!==id)})}>{lookup.get(id)?.title||'文献已移除'} ×</button>)}
 {papers.filter(p=>!draft.refs.includes(p._id)&&(refTerm?p.title.toLowerCase().includes(refTerm.toLowerCase()):p.paths.some((a:string[])=>folder.every((v,i)=>a[i]===v)))).slice(0,16).map(p=><button type="button" key={p._id} onClick={()=>edit({refs:[...draft.refs,p._id]})}>＋ {p.title}</button>)}</details>
 <button className="primary" type="submit">保存记录</button><button type="button" onClick={()=>navigate(folder)}>取消</button></form>:
 <><label>我对这个方向的掌握程度<select value={rec.level} onChange={e=>commit({level:Number(e.target.value)})}>{masteryLevels.map((l,i)=><option value={i} key={l}>{atlasLocale.t(l)}</option>)}</select></label>
 <button className={watching?'active':''} onClick={()=>commit({follow:!watching})}>{watching?'✓ 持续关注':'＋ 持续关注'}</button>
 <button onClick={()=>view(folder)}>在图上查看 ↗</button>
 <h3>添加记录</h3>
 {entryKinds.map(kind=><button key={kind} onClick={()=>navigate(folder,{id:'',title:'',body:'',kind,refs:[],stage:'',next:'',created:'',updated:''})}>＋ {atlasLocale.t(kind)}</button>)}
 {rec.entries.map(e=>entryCard(e,folder))}</>}
 </>:<>
 <div className="eyebrow">PERSONAL　 /　 RESEARCH LOG</div><h2>我的研究记录</h2>
 <p>按方向整理个人判断，掌握程度由你自己标记。记录保存在本地，并随工作空间导出。</p>
 <button className="primary" onClick={()=>navigate(g?.index.root||state.path)}>记录当前方向</button>
 <button className="portraitOpen" onClick={()=>openPortrait(g,()=>{status('画像已更新');refreshLog()})}>个人研究画像 ↗</button>
 <input placeholder="搜索方向、笔记正文或下一步" value={term} onChange={e=>setTerm(e.target.value)}/>
 <select aria-label="筛选记录" value={filter} onChange={e=>select(e.target.value)}>{['全部','持续关注',...entryKinds,...ideaStages,...masteryLevels].map(v=><option key={v} value={v}>{atlasLocale.t(v)}</option>)}</select>
 <small>{visible.length} 个方向 · {visible.reduce((n,r)=>n+r.entries.length,0)} 条记录</small>
 {visible.map(r=><div className="memoGroup" key={JSON.stringify(r.path)}><small>{r.path.join(' › ')}</small><h3>{r.path.at(-1)} · {masteryLevels[r.level]} {r.watched?'☆':''}</h3>
 <button onClick={()=>navigate(r.path)}>管理记录</button><button onClick={()=>view(r.path)}>定位方向 ↗</button>
 {r.entries.map(e=>entryCard(e,r.path))}</div>)}</>}
 </fieldset><output role="status">{msg}</output></section></>
}

declare function crossRows(index:any,base:string[],anchor:string):any
declare function mapIndex(state:any,global:boolean,clock:string,until:number,since?:number):any
declare function timeScope(g:any):string
declare function stampLabel(v:number):string
type MatrixChoice={label:string;id:string;group?:boolean}
function matrixOptions(axis:any[],kind:string){
 const groups=new Map<string,MatrixChoice>()
 const labels=axis.map(({node})=>{
  for(const name of labelGroups(s.labelCatalog,kind,node.name))groups.set(name,{label:name,id:'group:'+name,group:true})
  return {id:node.id,label:node.name}
 })
 return [...groups.values(),...labels]
}
function filterAxis(axis:any[],kind:string,filter:any){
 const q=filter.query.trim().toLowerCase()
 return axis.filter(({node})=>{
  const groups=labelGroups(s.labelCatalog,kind,node.name)
  return filter.ids.length?filter.ids.includes(node.id)||groups.some(v=>filter.ids.includes('group:'+v)):
   [node.name,...groups].some(v=>v.toLowerCase().includes(q))
 })
}
function MatrixFilter({label,options,value,change}:any){
 const [open,setOpen]=React.useState(false)
 const root=React.useRef<HTMLDivElement>(null)
 const input=React.useRef<HTMLInputElement>(null)
 const {ids,query}=value
 const chosen=options.filter(o=>ids.includes(o.id))
 const matches=options.filter(o=>o.label.toLowerCase().includes(query.trim().toLowerCase()))
 function toggle(id:string){
  change({query:'',ids:ids.includes(id)?ids.filter(v=>v!==id):[...ids,id]})
  input.current?.focus()
 }
 React.useEffect(()=>{
  if(!open)return
  const close=(e:Event)=>{if(!root.current?.contains(e.target as Node))setOpen(false)}
  document.addEventListener('pointerdown',close,true)
  return ()=>document.removeEventListener('pointerdown',close,true)
 },[open])
 return <div className="axisPicker" ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false)}} onKeyDown={e=>{
  if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false)}
 }}>
 <div className="axisInput">
 <input ref={input} aria-label={'筛选'+label} aria-expanded={open} value={query}
  placeholder={chosen.length?chosen.map(o=>o.label).join('、'):'全部'+label+' · 搜索或多选'}
  title={chosen.map(o=>o.label).join('、')}
  onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)}
  onChange={e=>{change({ids,query:e.target.value});setOpen(true)}}
  onKeyDown={e=>{if(e.nativeEvent.isComposing)return
   if(e.key==='Enter'&&open&&matches.length){e.preventDefault();toggle(matches[0].id)}
   if(e.key==='ArrowDown'){e.preventDefault();setOpen(true);root.current?.querySelector<HTMLButtonElement>('.axisMenu button')?.focus()}
  }}/>
 {ids.length>0&&<small>{ids.length}</small>}
 {ids.length||query?<button aria-label={'清除'+label} onClick={()=>{change({ids:[],query:''});setOpen(false)}}>×</button>:
 <button aria-label={'展开'+label} onClick={()=>setOpen(!open)}>▾</button>}
 </div>
 {open&&<div className="axisMenu" onMouseDown={e=>e.preventDefault()}>
 {matches.map(o=><button key={o.id} aria-pressed={ids.includes(o.id)} onClick={()=>toggle(o.id)}>
 <span>{ids.includes(o.id)?'✓':'＋'}</span>{o.group?'分组 · ':''}{o.label}</button>)}
 {!matches.length&&<small>没有匹配的{label}</small>}
 </div>}
 </div>
}
function LabelMatrix({root,g,dialog,focus=[]}:any){
 const seed=(kind:string)=>focus.find((v:any)=>v.kind===kind)
 const group=(kind:string)=>seed(kind)?.children?seed(kind).name:g.lens===kind?g.labelGroup||'':''
 const initial=(kind:string)=>({query:'',ids:group(kind)?['group:'+group(kind)]:seed(kind)?[seed(kind).id]:[]})
 const [rowPage,pageRows]=React.useState(0)
 const [colPage,pageCols]=React.useState(0)
 const [problem,setProblem]=React.useState(()=>initial('problem'))
 const [method,setMethod]=React.useState(()=>initial('method'))
 const [pair,choose]=React.useState<string[]>([seed('problem')?.id,seed('method')?.id])
 const [rev,refresh]=React.useReducer(n=>n+1,0)
 React.useEffect(()=>{document.addEventListener('researchchange',refresh);return ()=>document.removeEventListener('researchchange',refresh)},[])
 const axes=React.useMemo(()=>{
  const papers=mapIndex({...s,path:root},false,g.clock,g.until,g.since).items
  return solutionIndex(conceptIndex(papers,s.suggestions,root,false))
 },[rev])
 const allRows=filterAxis(axes.problem,'problem',problem)
 const allCols=filterAxis(axes.method,'method',method)
 const r=Math.min(rowPage,Math.max(0,Math.ceil(allRows.length/24)-1))
 const c=Math.min(colPage,Math.max(0,Math.ceil(allCols.length/12)-1))
 const rows=allRows.slice(r*24,r*24+24)
 const cols=allCols.slice(c*12,c*12+12)
 const jump=(node:any)=>{dialog.close();focusConcept(g,node)}
 const a=rows.find((r:any)=>r.node.id===pair[0])?.node
 const b=cols.find((r:any)=>r.node.id===pair[1])?.node
 const shared=a&&b?[...a.papers].filter(p=>b.papers.has(p)):[]
 const title=a&&b?a.name+' × '+b.name:''
 const reset=()=>{choose([]);pageCols(0);pageRows(0)}
 return <div className="labelMatrix">
 <h2>问题 × 技术路线</h2>
 <p>{root.join(' › ')} · {axes.paired.size} 篇同时标注问题和路线（筛选前）。数字表示共同文献数，0 仅表示本范围内未发现共同标注。</p>
 <div className="matrixFilters">
 <MatrixFilter label="问题" options={matrixOptions(axes.problem,'problem')} value={problem} change={v=>{setProblem(v);reset()}}/>
 <MatrixFilter label="路线" options={matrixOptions(axes.method,'method')} value={method} change={v=>{setMethod(v);reset()}}/>
 </div>
 <div className="matrixNav">
 <small>{allRows.length} 个问题 × {allCols.length} 条路线</small>
 {allRows.length>24&&<><button disabled={!r} onClick={()=>pageRows(r-1)}>上一组问题</button><button disabled={(r+1)*24>=allRows.length} onClick={()=>pageRows(r+1)}>下一组问题</button></>}
 {allCols.length>12&&<><button disabled={!c} onClick={()=>pageCols(c-1)}>上一组路线</button><button disabled={(c+1)*12>=allCols.length} onClick={()=>pageCols(c+1)}>下一组路线</button></>}
 {(problem.ids.length+method.ids.length>0||problem.query||method.query)&&<button onClick={()=>{setProblem({query:'',ids:[]});setMethod({query:'',ids:[]});reset()}}>清除筛选</button>}
 </div>
 {rows.length&&cols.length?<div className="matrixScroll" key={r+'-'+c}><table><thead><tr><th scope="col">研究问题</th>{cols.map(({node}:any)=><th scope="col" key={node.id}><button title="定位到路线图" onClick={()=>jump(node)}>{node.name} ↗</button></th>)}</tr></thead>
 <tbody>{rows.map(({node,links}:any)=>{
  const counts=new Map<string,number>(links.map((l:any)=>[l.node.id,l.papers.length]))
  return <tr key={node.id}><th scope="row"><button title="定位到问题地图" onClick={()=>jump(node)}>{node.name} ↗</button></th>{cols.map(({node:m}:any)=>{
   const n=counts.get(m.id)||0
   return <td key={m.id}><button aria-pressed={node===a&&m===b} aria-label={node.name+' × '+m.name+' · '+n+' 篇'} style={n?{'--density':Math.min(55,10+Math.log2(n)*10)+'%'} as any:undefined} className={n?'populated':''} onClick={()=>choose([node.id,m.id])}>{n}</button></td>
  })}</tr>
 })}</tbody></table></div>:<p>当前筛选下缺少研究问题或技术路线。可在论文详情补充标注，或调整筛选条件和时间范围。</p>}
 {title&&<article><h3>{title}</h3>
 <small>{shared.length?'共同文献 · '+shared.length+' 篇':'暂无共同标注，可比较两侧文献并检索补充证据。'}</small>
 <button onClick={()=>openAssistant({name:title,path:root,papers:shared.length?shared:[...new Set([...a.papers,...b.papers])],prompt:shared.length?'依据这些论文，比较「'+b.name+'」如何应对「'+a.name+'」，区分直接证据和局限。':'联网检索有没有用「'+b.name+'」解决「'+a.name+'」的工作，区分直接证据和相邻研究。'})}>✦ {shared.length?'分析共同文献':'准备联网检索'}</button>
 {!shared.length&&[a,b].map(node=><details key={node.id}><summary>{node.name} · {node.papers.size} 篇</summary>{[...node.papers].map(p=><button className="reference" key={workId(p)} onClick={()=>showPaper(p)}>{p.title} ↗</button>)}</details>)}
 {!!shared.length&&<button onClick={()=>networkPanel(shared)}>查看合作网络</button>}
 {shared.map(p=><button className="reference" key={workId(p)} onClick={()=>showPaper(p)}>{p.title} ↗</button>)}</article>}
 </div>
}
function openCross(g:any,matrix=false,focus:any[]=[]){
 if(g){stopClock(g);syncClock(g);closeDrawer()}
 const dialog=document.createElement('dialog')
 dialog.className='paperPanel notebook cross'
 dialog.setAttribute('aria-label','交叉分析')
 document.body.append(dialog)
 dialog.onclose=()=>{ReactDOM.unmountComponentAtNode(dialog);dialog.remove()}
 dialog.onkeydown=e=>e.stopPropagation()
 const root=g.index.root
 const index=mapIndex({...s,path:root},true,g.clock,g.until,g.since)
 ReactDOM.render(<Cross focus={focus} matrix={matrix} dialog={dialog} g={g} index={index} root={root}/>,dialog)
 bindDrawer(dialog)
 dialog.showModal()
}
function Cross({dialog,g,index,root,matrix,focus}:any){
 const [grid,showGrid]=React.useState(!!matrix)
 const [visited,setVisited]=React.useState(!!matrix)
 const [revision,refresh]=React.useReducer(n=>n+1,0)
 React.useEffect(()=>{document.addEventListener('researchchange',refresh);return ()=>document.removeEventListener('researchchange',refresh)},[])
 const snapshot=React.useMemo(()=>revision?mapIndex({...s,path:root},true,g.clock,g.until,g.since):index,[revision])
 const branches=Array.from<any>(snapshot.branches.values()).filter(b=>b.papers.size)
 const [a,setA]=React.useState(root)
 const [b,setB]=React.useState<string[]>([])
 const [cell,choose]=React.useState<number[]>([])
 const left=snapshot.get(a),right=b.length?snapshot.get(b):null
 const valid=left?.papers.size&&right?.papers.size&&left!==right
 const rows=React.useMemo(()=>valid?compareBranches(snapshot,left,right):[],[left,right,revision])
 const selected=rows[cell[0]]?.groups[cell[1]]
 const names=[a.join(' › '),b.join(' › ')]
 const title=names.join(' × ')
 const scope=valid?[...new Set<any>([...left.papers,...right.papers])]:[]
 const question='比较「'+names[0]+'」与「'+names[1]+'」的研究问题、方法和适用条件。分别给出两侧证据，区分共同标注与实际效果，说明哪些迁移假设仍需验证。'
 function capture(){
  ensureIds(s)
  const refs=[...new Set<any>([...left.papers].filter(p=>right.papers.has(p)).slice(0,4).concat([...left.papers].slice(0,2),[...right.papers].slice(0,2)))]
  openNotebook(g,a,{id:'',kind:'研究想法',title:title.slice(0,160),body:question,stage:'待验证',next:'核对两组文献的假设和评价指标。',refs:refs.map(p=>p._id).filter(Boolean),created:'',updated:''})
 }
 return <><header><button onClick={()=>dialog.close()}>‹ 返回地图</button><strong>交叉分析</strong><span className="space"/><small>{timeScope(g)}</small></header>
 <section><fieldset>
 <div className="matrixTabs"><button aria-pressed={grid} onClick={()=>{setVisited(true);showGrid(true)}}>问题 × 技术路线</button><button aria-pressed={!grid} onClick={()=>showGrid(false)}>领域对比</button></div>
 {visited&&<div hidden={!grid}><LabelMatrix root={root} g={g} dialog={dialog} focus={focus}/></div>}
 <div hidden={grid}>
 <h2>领域对比</h2><p>从全图选择两个方向，含各自子方向。沿用地图时间范围。</p>
 <div className="pairPick">
 <DirectionPicker label="领域 A" paths={branches.map(x=>x.path)} value={a} choose={v=>{setA(v);choose([])}}/>
 <button disabled={!b.length} onClick={()=>{setA(b);setB(a);choose([])}}>交换</button>
 <DirectionPicker label="领域 B" paths={branches.map(x=>x.path)} value={b} allLabel="选择方向" choose={v=>{setB(v);choose([])}}/>
 </div>
 {!valid?<p role="status">{left===right?'请选择两个不同方向。':!branches.length?'当前时间范围内没有已收录文献。':'请分别选择两个有文献的方向。'}</p>:<>
 {(under(a,b)||under(b,a))&&<small>两个方向有上下级关系，子方向的论文也计入上级。</small>}
 <table className="pairTable"><thead><tr><th>维度</th>{['仅 A','共同','仅 B'].map(n=><th key={n}>{n}</th>)}</tr></thead>
 <tbody>{rows.map((r,i)=><tr key={r.name}><th>{r.name}</th>{r.groups.map((items,j)=><td key={j}><button aria-label={r.name+' · '+['仅 A','共同','仅 B'][j]+' · '+items.length} aria-pressed={cell[0]===i&&cell[1]===j} onClick={()=>choose([i,j])}>{items.length}</button></td>)}</tr>)}</tbody></table>
 <small>点击数字查看论文。共同问题与路线按相同标注统计，学者身份需核实，0 不表示研究空白。</small>
 <div className="row"><button className="primary" onClick={()=>openReview(g,dialog,left,right)}>AI 摘要分析</button>
 <button onClick={()=>openAssistant({name:title,path:a,papers:scope,prompt:question})}>询问两组文献</button>
 <button onClick={capture}>起草研究想法 · 存入 A</button>
 <button onClick={()=>networkPanel(scope)}>查看合作网络</button></div>
 {selected&&<article key={cell.join('-')}><h3>{rows[cell[0]].name} · {['仅 A','共同','仅 B'][cell[1]]} · {selected.length} 项</h3>
 {!selected.length&&<p>该项没有匹配记录。</p>}
 {selected.map(x=>cell[0]===0?<button className="reference" key={x.key} onClick={()=>showPaper(x.papers[0])}>{x.label} ↗</button>:<details key={x.key}><summary>{x.label} · {x.papers.length} 篇</summary>{x.papers.map(p=><button className="reference" key={workId(p)} onClick={()=>showPaper(p)}>{left.papers.has(p)?right.papers.has(p)?'A+B':'A':'B'} · {p.title} ↗</button>)}</details>)}</article>}
 </>}
 </div></fieldset></section></>
}

function openReview(g:any,parent:HTMLDialogElement,left:any,right:any){
 const dialog=document.createElement('dialog')
 dialog.className='paperPanel notebook analysisPanel'
 dialog.setAttribute('aria-label','AI 摘要分析')
 document.body.append(dialog)
 dialog.onkeydown=e=>e.stopPropagation()
 dialog.onclose=()=>{ReactDOM.unmountComponentAtNode(dialog);dialog.remove()}
 ReactDOM.render(<Review {...{dialog,parent,g,left,right}}/>,dialog)
 bindDrawer(dialog)
 dialog.showModal()
}
function Review({dialog,parent,g,left,right,initialResult=null}:any){
 const [{list,missing}]=React.useState(()=>reviewSources(left,right))
 const [busy,lock]=React.useState(false)
 const [error,fail]=React.useState('')
 const [result,update]=React.useState<any>(initialResult)
 const [chosen,pick]=React.useState<number[]>([])
 const names=[left.path.at(-1),right.path.at(-1)]
 const ready=list.length>=2&&[0,1].every(n=>list.some((r:any)=>r.side===n||r.side===2))
 async function run(){
  if(busy)return
  lock(true);fail('')
  try{
   if(!s.enabled||endpoint()!==s.bound)throw Error('请先在设置中连接 AI 并保存模型配置。')
   const data=checkedReview(await chat(reviewPrompt(names,list),'对照 '+list.length+' 篇论文摘要'),list)
   if(dialog.open){update(data);pick([])}
  }catch(e){if(dialog.open)fail(String(e))}finally{if(dialog.open)lock(false)}
 }
 function draft(){
  const selected=result.valid.filter((_:any,i:number)=>chosen.includes(i))
  const idea=selected.some((x:any)=>x.kind==='研究机会')
  ensureIds(s)
  const refs=new Set<string>()
  const body=selected.map((x:any)=>{
   const quotes=x.evidence.map((e:any)=>{
    const paper=list[e.id-1].paper
    refs.add(paper._id)
    return '《'+paper.title.slice(0,120)+'》 “'+e.quote+'”'
   })
   return '【'+x.kind+'】'+x.text+'\n'+quotes.join('\n')
  }).join('\n\n')
  dialog.close()
  openNotebook(g,left.path,{id:'',title:names.join(' × ').slice(0,160),body:'AI 摘要分析 · '+s.model+' · '+new Date().toLocaleDateString()+'\n'+body,kind:idea?'研究想法':'研究笔记',stage:idea?'待验证':'',next:'',refs:[...refs],created:'',updated:''})
 }
 return <><header>AI 摘要分析<span className="space"/><button onClick={()=>dialog.close()}>返回</button></header>
 <section><fieldset><h2>{names.join(' × ')}</h2>
 <p>两侧独有和共同文献分别按年份从新到旧轮流选取。缺少摘要的 {missing} 篇已跳过。</p>
 <details><summary>预览发送内容 · {list.length} 篇</summary>
 {list.map((r:any,i:number)=><div key={i}><small>[{i+1}] {names[r.side]||'共同'} · {r.year||'年份未知'}</small><h3>{r.paper.title.slice(0,400)}</h3><p>{r.abstract}</p></div>)}</details>
 {!ready?<p>至少需要两篇有摘要的不同论文，且两个方向都要有覆盖。请先补充摘要或放宽时间范围。</p>:!s.enabled?<p>请先在设置中连接 AI。</p>:<>
 <small>点击分析将向 {s.bound} 发送方向名、标题、年份及每篇最多 3000 字符的摘要，使用 {s.model}，可能产生费用。</small>
 <button className="primary" disabled={busy} onClick={run}>{busy?'正在对照摘要…':result?'重新分析':'开始分析'}</button></>}
 <output role="status">{error}</output>
 {result&&<><p>已核对引文是否出现在摘要中，判断仍需你确认。已略过 {result.skipped} 条不符合要求的内容。</p>
 {result.valid.map((x:any,i:number)=><article className="card" key={i}>
 <label><input type="checkbox" checked={chosen.includes(i)} onChange={()=>pick(chosen.includes(i)?chosen.filter(n=>n!==i):[...chosen,i])}/>{x.kind}{x.kind==='研究机会'?' · 待验证':''}</label><p>{x.text}</p>
 {x.evidence.map((e:any,k:number)=><div key={k}><small>“{e.quote}”</small><button className="reference" onClick={()=>showPaper(list[e.id-1].paper)}>[{e.id}] {list[e.id-1].paper.title} ↗</button></div>)}</article>)}
 <button className="primary" disabled={!chosen.length||busy} onClick={draft}>编辑选中内容 · {chosen.length}</button>
 <p>草稿归入「{names[0]}」，点击保存后才写入本机。</p></>}
 </fieldset></section></>
}
