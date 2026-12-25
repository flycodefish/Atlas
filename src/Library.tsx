type Group={name:string;tag:boolean;ids:Set<number>}
type Proposal={basis?:string;evidence?:{id:string;source:string;quote:string}[];removedRefs?:string[];kind?:string;added?:string[];name:string;id:string;path:string[];why:string;ids:string[];status:string;model:string}
type Batch={name:string;refs:string[];path:string[];date:string}
declare function parseLibrary(text:string):any
declare function planLibrary(rows:any[],state:unknown):any
declare function localGroups(rows:any[]):Group[]
declare function commitImport(rows:any[],path:string[],selected:Group[],source:string):Promise<void>
declare function reviewSuggestions(items:Proposal[],status:string):Promise<void>
declare function persistLibrary(next:unknown,activity?:[string,string]):Promise<void>
declare function validateAI(raw:string,refs:string[]):any[]
declare function workId(p:unknown):string
declare function chat(prompt:string,label?:string):Promise<string>
// Keep unfinished work in this window only. commitImport revalidates against the live library.
let importDraft:any=null
function Library(){
 const draft=importDraft
 const state:any=s
 const [plan,setPlan]=React.useState<any>(draft?.plan??null)
 const choices:string[][]=libraryTree(state)
 const [target,setTarget]=React.useState<string[]>(draft?.target&&choices.some(p=>samePath(p,draft.target))?draft.target:state.path)
 const [folder,setFolder]=React.useState<string>(draft?.folder??'')
 const [text,setText]=React.useState<string>(draft?.text??'')
 const [chosen,setChosen]=React.useState<string[]>(draft?.chosen??[])
 const [checks,setChecks]=React.useState<string[]>([])
 const [edits,setEdits]=React.useState<Record<string,string>>({})
 const [message,setMessage]=React.useState('')
 const [filter,setFilter]=React.useState<string>(draft?.filter??'待审')
 const [busy,setBusy]=React.useState(false)
 const [batch,setBatch]=React.useState<number>(draft?.batch??0)
 const groups:Group[]=plan?.groups||[]
 const batches:Batch[]=state.batches||[]
 const [page,setPage]=React.useState<number>(draft?.page??0)
 React.useLayoutEffect(()=>{
  importDraft={plan,target:plan||text||folder?target:null,folder,text,chosen,filter,batch,page}
 },[plan,target,folder,text,chosen,filter,batch,page])
 const mounted=React.useRef(true)
 React.useLayoutEffect(()=>()=>{mounted.current=false},[])
 const scope=state.papers.filter((p:any)=>p.rank!=='候选'&&p.paths.some((a:string[])=>under(a,state.path)))
 const sources=[{path:state.path,name:'当前方向及子方向',date:'全部来源',refs:scope.map(workId)},...batches]
 const active=sources[batch]||sources[0]
 const queue:Proposal[]=state.suggestions||[]
 const papers=new Map<string,any>(state.papers.map((p:any)=>[workId(p),p]))
 const rows=[...new Set<string>(active.refs)].map(id=>papers.get(id)).filter(p=>p&&p.rank!=='候选')
 const slice=rows.slice(page*20,page*20+20)
 const stats=coverage(slice)
 async function enrich(){
  const targets=stats.pending
  if(!targets.length)return
  const n=await fillMissing(targets,(i:number)=>setMessage('正在查询摘要 '+i+' / '+targets.length),()=>mounted.current)
  if(mounted.current)setMessage('已补充 '+n+' 篇摘要，未匹配或请求失败 '+(targets.length-n)+' 篇。')
 }
 const path=folder.trim()?[...target,folder.trim()]:target

 const [parents,setParents]=React.useState<Record<string,string[]>>({})
 function parentOf(q:Proposal){return parents[q.id]||q.path}
 function placement(q:Proposal){
  const parent=parentOf(q)
  const dest=[...parent,(edits[q.id]??q.name).trim()]
  const known=choices.some(p=>samePath(p,dest))
  const options=choices.some(p=>samePath(p,parent))?choices:[parent,...choices]
  return <div className="placement">
   <small>{known?'关联已有节点':'新建路径'} · {dest.join(' › ')}</small>
   <label>调整上级方向<select value={JSON.stringify(parent)} onChange={e=>setParents({...parents,[q.id]:JSON.parse(e.target.value)})}>
    {options.map(p=><option key={JSON.stringify(p)} value={JSON.stringify(p)}>{p.join(' › ')}</option>)}
   </select></label>
   <label>或直接归入已有节点<select value={known?JSON.stringify(dest):''} onChange={e=>{
    if(!e.target.value)return
    const path=JSON.parse(e.target.value)
    setParents({...parents,[q.id]:path.slice(0,-1)});setEdits({...edits,[q.id]:path.at(-1)})
   }}><option value="" disabled>选择完整路径</option>
   {choices.filter(p=>p.length>1).map(p=><option key={JSON.stringify(p)} value={JSON.stringify(p)}>{p.join(' › ')}</option>)}</select></label>
  </div>
 }
 async function run(fn:()=>Promise<void>){
  setBusy(true);setMessage('')
  try{await fn()}catch(e){setMessage(String(e))}finally{setBusy(false)}
 }
 function preview(raw:string,file:string){
  setPlan(null)
  const parsed=parseLibrary(raw),p=planLibrary(parsed.rows,state),groups=localGroups(p.result)
  setPlan({...p,skipped:parsed.skipped,file,groups})
  setChosen(groups.filter(g=>g.tag).slice(0,6).map(g=>g.name))
 }
 function toggle(a:string[],v:string){return a.includes(v)?a.filter(x=>x!==v):[...a,v]}
 async function suggest(field=false){
  if(!state.enabled||!state.bound)throw Error('请先在设置中配置 AI，本地导入不需要模型。')
  if(endpoint()!==state.bound)throw Error('请先保存模型配置。')
  const ids=slice.map(workId)
  if(!ids.length)throw Error('批次文献已移除')
  const model=state.model
  const usable=field?slice:slice.filter(p=>abstractText(p.abstract).trim())
  if(!usable.length){setMessage('本组没有可用摘要，请先补充摘要。');return}
  const batches:any[][]=[]
  let size=0
  for(const p of usable){
   const n=abstractText(p.abstract).length+p.title.length
   if(!batches.length||size+n>24000){batches.push([]);size=0}
   batches.at(-1).push(p);size+=n
  }
  const proposals:any[]=[]
  const before=JSON.stringify(classificationInput(usable,choices))
  for(const [i,group] of batches.entries()){
   setMessage((field?'匹配研究树':'提炼研究问题')+' · '+(i+1)+' / '+batches.length)
   const prompt=libraryPrompt(field,active.path,choices,group,queue)
   const raw=await chat(prompt,field?'匹配研究树':'提炼研究问题')
   if(!mounted.current)return
   const live=new Map(s.papers.filter(p=>p.rank!=='候选').map(p=>[workId(p),p]))
   const current=usable.map(p=>live.get(workId(p)))
   if(current.some(p=>!p)||JSON.stringify(libraryTree(s))!==JSON.stringify(choices)||JSON.stringify(classificationInput(current,choices))!==before){
    setMessage('文献或研究树已变化，请重新生成建议。');return
   }
   proposals.push(...checkedSuggestions(raw,field,group,choices,s))
  }
  if(!proposals.length){setMessage('没有新增且能核对原文的建议，地图未改变。');return}
  const known=new Set<string>()
  const fresh=proposals.filter((q:any)=>{
   const norm=(v:string)=>v.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
   const token=(p:any)=>JSON.stringify([p.path.map(norm),norm(p.name)])
   const key=token(q)
   if(!field&&known.has(key))return false
   if(!field)known.add(key)
   const covered=new Set(queue.filter(v=>(v.kind==='field')===field&&v.status!=='已忽略'&&token(v)===key).flatMap(v=>v.ids))
   q.ids=q.ids.filter((id:string)=>{const k=JSON.stringify([key,id]);if(covered.has(id)||known.has(k))return false;known.add(k);return true})
   q.evidence=q.evidence.filter(e=>q.ids.includes(e.id))
   return q.ids.length
  })
  if(!fresh.length){setMessage('相同依据的建议已存在。');return}
  const additions=(field?fresh:fresh.slice(0,5)).map((q:any)=>({...q,kind:field?'field':'problem',model,id:crypto.randomUUID()}))
  await persistLibrary({...s,suggestions:[...additions,...(state.suggestions||[])]})
  setFilter('待审');setMessage('新增 '+additions.length+' 条待审建议，地图尚未改变。')
 }
 function review(rows:Proposal[],status:string){
  run(async()=>{
   await reviewSuggestions(rows.map(q=>({...q,path:parentOf(q),name:edits[q.id]??q.name})),status)
   setChecks([]);setMessage(status+' '+rows.length+' 条，其余建议保持原状。')
  })
 }
 const visible=queue.filter(q=>q.status===filter)
 const selected=visible.filter(q=>checks.includes(q.id))
 return <section className="library">
 <h1>从已读文献开始</h1>
 <p>在 Zotero 中右键一个分类，选择「导出分类」。推荐 CSV 保留手动标签，也可选 CSL JSON、BibTeX 或 RIS。只解析书目信息。</p>
 <fieldset disabled={busy}>
 <div className="drop"><label>选取本地导出文件<input type="file" accept=".json,.bib,.bibtex,.csv,.ris,.txt" onChange={e=>{
  const file=e.currentTarget.files?.[0];e.currentTarget.value=''
  if(file)run(async()=>{setPlan(null);if(file.size>12*1024*1024)throw Error('请分批导入，每份不超过 12 MB');preview(await file.text(),file.name)})
 }}/></label>
 <details open={!!text||undefined}><summary>或粘贴导出的文本</summary><textarea rows={4} value={text} onChange={e=>{setText(e.target.value);if(plan?.file==='粘贴文本')setPlan(null)}}/><button onClick={()=>run(async()=>preview(text,'粘贴文本'))}>预览</button></details></div>
 {plan&&<div className="card"><h2>{plan.file} · {plan.result.length} 篇</h2>
 <p>已有 {plan.result.filter((p:any)=>p.existing).length} 篇将合并路径，文件内重复 {plan.duplicates}，已排除 {plan.excluded}，无标题或附件 {plan.skipped}。导入后候选将转为相关。</p>
 {plan.matches.length>0&&<details><summary>查看重复匹配 · {plan.matches.length} 条</summary>{plan.matches.map((m:any,i:number)=><p key={i}>{m.source} · {m.reason}　{m.title}{m.previous!==m.title?' → '+m.previous:''}</p>)}</details>}
 {plan.possible.length>0&&<details open><summary>同名待核对 · {plan.possible.length} 条</summary><p>编号或年份冲突，或存在多个匹配，暂按独立条目处理。</p>{plan.possible.map((t:string,i:number)=><p key={i}>{t}</p>)}</details>}
 <label>挂到现有方向<select value={JSON.stringify(target)} onChange={e=>setTarget(JSON.parse(e.target.value))}>{choices.map(p=><option key={JSON.stringify(p)} value={JSON.stringify(p)}>{p.join(' › ')}</option>)}</select></label>
 <label>可选 · 新建子方向<input value={folder} maxLength={80} placeholder="例如，Zotero 分类名" onChange={e=>setFolder(e.target.value)}/></label>
 <h3>本地分组 · 可多选</h3><p>默认选择前六个标签。词组来自重复出现的标题短语。取消全部可只导入文献。</p>
 {groups.map(g=><button key={g.name} className={chosen.includes(g.name)?'active':''} onClick={()=>setChosen(toggle(chosen,g.name))}>{chosen.includes(g.name)?'✓ ':''}{g.name} · {g.ids.size} {g.tag?'标签':'词组'}</button>)}
 <details><summary>核对条目与分组</summary><ol>{plan.result.map((p:any,i:number)=><li key={i}>{p.title} <small>{p.existing?'合并':'新增'}　{groups.filter(g=>chosen.includes(g.name)&&g.ids.has(i)).map(g=>g.name).join(' · ')}</small></li>)}</ol></details>
 <button disabled={!plan.result.length} className="primary" onClick={()=>run(async()=>{
  await commitImport(plan.result,path,groups.filter(g=>chosen.includes(g.name)),plan.file)
  if(!mounted.current){if(importDraft?.plan===plan)importDraft=null;return}
  setBatch(1);setPage(0);setTarget(path);setFolder('');setPlan(null);setText('');setMessage('已加入地图，可直接探索或按需生成建议。')
 })}>确认导入 {plan.result.length} 篇</button><button onClick={()=>setPlan(null)}>取消</button></div>}
 <div className="card"><h2>整理已收录文献</h2>
 <select aria-label="选择整理范围" value={batch} onChange={e=>{setBatch(Number(e.target.value));setPage(0);setMessage('')}}>{sources.map((b,i)=><option key={i} value={i}>{b.path.join(' › ')} · {b.name} · {b.date}</option>)}</select>
 <p>共 {rows.length} 篇 · 每组最多 20 篇，候选文献需先确认收录。</p>
 {rows.length>20&&<select aria-label="选择文献组" value={page} onChange={e=>{setPage(Number(e.target.value));setMessage('')}}>{Array.from({length:Math.ceil(rows.length/20)},(_,i)=><option key={i} value={i}>第 {i*20+1} – {Math.min(rows.length,i*20+20)} 篇</option>)}</select>}
 {slice.length>0&&<>
 <details><summary>本组已有摘要 {stats.complete} / {slice.length} · 缺摘要且无有效 DOI {stats.missing-stats.pending.length}</summary>
 {slice.map(p=><button key={workId(p)} onClick={()=>showPaper(p)}>{abstractText(p.abstract)?'✓':'—'} {p.title} ↗</button>)}</details>
 <button title="仅向 Crossref 和 OpenAlex 发送 DOI，离开导入页会取消未保存的结果" disabled={!stats.pending.length} onClick={()=>run(enrich)}>补充摘要 · {stats.pending.length} 篇</button>
 <button onClick={()=>openAssistant({name:"当前文献组",papers:slice,path:active.path})}>✦ 询问本组文献</button></>}
 {!slice.length&&<p>请先导入、确认收录或选择有文献的批次。</p>}
 <button disabled={!slice.length} className="primary" onClick={()=>run(()=>suggest(true))}>AI 归类子方向</button>
 <button disabled={!slice.length} onClick={()=>run(()=>suggest())}>AI 提议研究问题</button>
 {state.enabled&&<p><small>点击即向 {state.bound} 发送研究树路径、已有及待审问题、本组标题、已有摘要和技术路线标注。长批次会分次请求。缺摘要时仅按标题匹配已有方向，不提炼问题。</small></p>}
 <button onClick={()=>{state.path=active.path;tab='探索';save();render()}}>探索地图 ↗</button>
 </div>
 <output role="status">{busy?(message||'处理中…'):message}</output>
 <h2>AI 建议</h2><p>只有采纳的建议会加入地图。可随时离开，待审建议不会阻碍探索。</p>
 {['待审','已采纳','已忽略'].map(v=><button key={v} className={filter===v?'active':''} onClick={()=>{setChecks([]);setFilter(v)}}>{v} · {queue.filter(q=>q.status===v).length}</button>)}
 {selected.length>0&&<button className="primary" onClick={()=>review(selected,'已采纳')}>采纳勾选的 {selected.length} 项</button>}
 {visible.map(q=><article key={q.id} className="card"><small>{q.kind==='field'?'子方向':'研究问题'} · {q.path.join(' › ')}　/　{q.model}</small>
 {filter==='待审'?<div className="row"><input aria-label="选择建议" type="checkbox" checked={checks.includes(q.id)} onChange={()=>setChecks(toggle(checks,q.id))}/><input aria-label="修改建议" value={edits[q.id]??q.name} onChange={e=>setEdits({...edits,[q.id]:e.target.value})}/></div>:<h3>{q.name}</h3>}
 {filter==='待审'&&q.kind==='field'&&placement(q)}
 {q.basis&&<span className="tag">{q.basis}</span>}
 <p>{q.why}</p><details><summary>依据 · {q.ids.length} 篇文献{q.removedRefs?.length?' · 已移除 '+q.removedRefs.length+' 篇':''}</summary>{q.ids.map(id=>{
  const evidence=q.evidence?.find(e=>e.id===id)
  return <div key={id}><button disabled={!papers.has(id)} onClick={()=>showPaper(papers.get(id))}>{papers.get(id)?.title||'文献已移除'}</button>
  {evidence&&<blockquote>{evidence.source}原文 · {evidence.quote}</blockquote>}</div>
 })}</details>
 {filter==='已采纳'&&<button onClick={()=>run(async()=>{
  if(!confirm(q.added?.length?'将建议退回待审并移除本次新增的文献关联，保留论文和原有分类。':'没有可安全移除的新增关联。建议将退回待审，现有分类保留。'))return
  await persistLibrary(retractProposal(state,q.id));setFilter('待审');setChecks([]);setMessage('已退回待审')
 })}>撤回采纳</button>}
 {filter==='待审'&&<><button onClick={()=>review([q],'已采纳')}>采纳</button><button onClick={()=>review([q],'已忽略')}>忽略</button></>}</article>)}
 </fieldset></section>
}

declare function recordActivity(category:string,message:string):void
