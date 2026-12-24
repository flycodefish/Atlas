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
 <label>记录类型<select value={draft.kind} onChange={e=>edit({kind:e.target.value})}>{entryKinds.map(x=><option key={x}>{x}</option>)}</select></label>
 <input value={draft.title} placeholder="标题（选填）" maxLength={160} onChange={e=>edit({title:e.target.value})}/>
 <textarea autoFocus required rows={7} maxLength={30000} value={draft.body} placeholder={idea?'你观察到什么现象？如何验证？':'记录理解、证据或自己的判断…'} onChange={e=>edit({body:e.target.value})}/>
 {idea&&<><label>验证进度<select value={draft.stage||ideaStages[0]} onChange={e=>edit({stage:e.target.value})}>{ideaStages.map(x=><option key={x}>{x}</option>)}</select></label>
 <input value={draft.next} placeholder="下一步准备做什么？" onChange={e=>edit({next:e.target.value})}/></>}
 <details><summary>关联文献 · {draft.refs.length} 篇</summary>
 <input placeholder="搜索已收录的论文标题" value={refTerm} onChange={e=>findRef(e.target.value)}/>
 {draft.refs.map(id=><button type="button" key={id} onClick={()=>edit({refs:draft.refs.filter(x=>x!==id)})}>{lookup.get(id)?.title||'文献已移除'} ×</button>)}
 {papers.filter(p=>!draft.refs.includes(p._id)&&(refTerm?p.title.toLowerCase().includes(refTerm.toLowerCase()):p.paths.some((a:string[])=>folder.every((v,i)=>a[i]===v)))).slice(0,16).map(p=><button type="button" key={p._id} onClick={()=>edit({refs:[...draft.refs,p._id]})}>＋ {p.title}</button>)}</details>
 <button className="primary" type="submit">保存记录</button><button type="button" onClick={()=>navigate(folder)}>取消</button></form>:
 <><label>我对这个方向的掌握程度<select value={rec.level} onChange={e=>commit({level:Number(e.target.value)})}>{masteryLevels.map((l,i)=><option value={i} key={l}>{l}</option>)}</select></label>
 <button className={watching?'active':''} onClick={()=>commit({follow:!watching})}>{watching?'✓ 持续关注':'＋ 持续关注'}</button>
 <button onClick={()=>view(folder)}>在图上查看 ↗</button>
 <h3>添加记录</h3>
 {entryKinds.map(kind=><button key={kind} onClick={()=>navigate(folder,{id:'',title:'',body:'',kind,refs:[],stage:'',next:'',created:'',updated:''})}>＋ {kind}</button>)}
 {rec.entries.map(e=>entryCard(e,folder))}</>}
 </>:<>
 <div className="eyebrow">PERSONAL　 /　 RESEARCH LOG</div><h2>我的研究记录</h2>
 <p>按方向整理个人判断，掌握程度由你自己标记。记录保存在本地，并随工作空间导出。</p>
 <button className="primary" onClick={()=>navigate(g?.index.root||state.path)}>记录当前方向</button>
 <button className="portraitOpen" onClick={()=>openPortrait(g,()=>{status('画像已更新');refreshLog()})}>个人研究画像 ↗</button>
 <input placeholder="搜索方向、笔记正文或下一步" value={term} onChange={e=>setTerm(e.target.value)}/>
 <select aria-label="筛选记录" value={filter} onChange={e=>select(e.target.value)}>{['全部','持续关注',...entryKinds,...ideaStages,...masteryLevels].map(v=><option key={v}>{v}</option>)}</select>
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
function openCross(g:any){
 if(g){stopClock(g);syncClock(g);closeDrawer()}
 const dialog=document.createElement('dialog')
 dialog.className='paperPanel notebook cross'
 dialog.setAttribute('aria-label','交叉探索')
 document.body.append(dialog)
 dialog.onclose=()=>{ReactDOM.unmountComponentAtNode(dialog);dialog.remove()}
 dialog.onkeydown=e=>e.stopPropagation()
 const root=g.index.root
 const index=mapIndex({...s,path:root},true,g.clock,g.until,g.since)
 ReactDOM.render(<Cross dialog={dialog} g={g} index={index} root={root}/>,dialog)
 bindDrawer(dialog)
 dialog.showModal()
}
function Cross({dialog,g,index,root}:any){
 const scopes=root.map((_:string,i:number)=>root.slice(0,i+1)).reverse()
 const [base,setBase]=React.useState(()=>scopes.find((p:string[])=>Array.from(index.get(p)?.children||[]).filter(label=>index.get([...p,label]).papers.size).length>1)||root)
 const [anchor,setAnchor]=React.useState('')
 const [limit,more]=React.useState(8)
 const {branches,left,rows}=crossRows(index,base,anchor||JSON.stringify(root.slice(0,base.length+1)))
 function card(row:any){
  const {right,shared,links,examples}=row
  const a=left.path.at(-1),b=right.path.at(-1)
  const refs:any[]=Array.from(new Set([...shared,...links.flatMap((l:any)=>l.papers),...examples]))
  const question=shared.length?'这些共同文献如何同时处理「'+a+'」与「'+b+'」？两者的评价目标是否存在冲突？':'「'+a+'」中的方法能否用于「'+b+'」？哪些前提需要重新验证？'
  function capture(){
   dialog.close()
   openNotebook(g,left.path,{id:'',kind:'研究想法',title:(a+' × '+b).slice(0,160),body:question+'\n对照方向　'+right.path.join(' › '),stage:'待验证',next:'对照两组文献的假设、评价指标与失败情形，再检索已有交叉工作。',refs:refs.slice(0,8).map(p=>p._id).filter(Boolean),created:'',updated:''})
  }
  return <article className="card" key={right.key}>
   <small>{shared.length} 篇共同文献　·　{links.length} 条作者线索</small>
   <h3>{a} × {b}</h3>
   {!shared.length&&!links.length&&<small>仅供对照，当前文献没有直接关联证据。</small>}
   <p>{question}</p>
   <details><summary>查看依据与摘要 · {refs.length} 篇</summary>
   {links.map((l:any)=><p key={l.id}>{l.name} · {l.id.startsWith('name:')?'同名待核实':l.id}　[{l.papers.map((p:any)=>refs.indexOf(p)+1).join(', ')}]</p>)}
   {refs.map((p,i)=><button className="reference" key={i} onClick={()=>showPaper(p)}>[{i+1}] {shared.includes(p)?'共同':left.papers.has(p)?a:b} · {p.title} ↗</button>)}</details>
   <button className="primary" onClick={()=>openReview(g,dialog,left,right)}>AI 摘要分析</button>
   <button onClick={capture}>起草研究想法</button>
   <button onClick={()=>{dialog.close();zoomPath(g,right.path)}}>探索对侧方向 ↗</button>
  </article>
 }
 return <><header>交叉探索<span className="space"/><button aria-label="关闭" onClick={()=>dialog.close()}>×</button></header>
 <section><fieldset><div className="eyebrow">CROSS　 /　 {g.clock==='pub'?'发表时间':'收录时间'} · {timeScope(g)}</div>
 <h2>方向之间的联系</h2>
 <label>比较范围<select value={base.length} onChange={e=>{setBase(root.slice(0,Number(e.target.value)));setAnchor('');more(8)}}>
 {scopes.map((p:string[])=><option key={p.length} value={p.length}>{p.join(' › ')}</option>)}</select></label>
 {rows.length?<><label>从这个方向出发<select value={left.key} onChange={e=>{setAnchor(e.target.value);more(8)}}>
 {branches.map((b:any)=><option key={b.key} value={b.key}>{b.path.at(-1)} · {b.papers.size} 篇</option>)}</select></label>
 <p>优先展示共同收录的论文，其次比较两侧独有论文的作者。问题由本地规则生成，不能据此认定研究空白。</p>
 <small>草稿归入「{left.path.at(-1)}」，最多预选 8 篇文献，编辑后可自行保存。</small>
 {rows.slice(0,limit).map(card)}
 {rows.length>limit&&<button onClick={()=>more(limit+8)}>更多方向</button>}</>:<p>此范围至少需要两个有已收录文献的子方向。可以切换到上级范围、放宽时间限制，或先导入并归类文献。</p>}
 </fieldset></section></>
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
  dialog.close();parent.close()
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
