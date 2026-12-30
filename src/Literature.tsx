// Session-only search material. Nothing becomes a paper until the reader chooses it.
const litSession:any={mode:'常规检索',query:'',from:'',to:'',venue:'',author:'',kind:'',sort:'相关度',sources:null,rows:[],errors:[],page:0,history:[],target:'',section:1}
const recSession:any={...litSession,mode:'常规检索',sources:['OpenAlex','Crossref'],seed:''}
function ScholarAccess({box,refresh,disable}:any){
 const [saved,setSaved]=React.useState(false)
 const [key,edit]=React.useState('')
 const [msg,show]=React.useState('')
 const [working,lock]=React.useState(false)
 React.useEffect(()=>{if(!window.__TAURI__)send('serp-status').then(v=>setSaved(v==='saved')).catch(()=>{})},[])
 async function account(clear=false){
  lock(true)
  try{
   if(clear){
    await send('serp-clear');edit('');setSaved(false);disable();show('密钥已清除');return
   }
   const raw=await send('serp-account',key.trim())
   if(!raw)throw Error('请使用新版 Windows 桌面客户端')
   const data=JSON.parse(raw)
   if(data.error)throw Error(data.error)
   edit('');setSaved(true);show('');refresh(data.left)
  }catch(e){show(e.message)}
  finally{lock(false)}
 }
 return <details className="scholarConfig"><summary>SerpApi 设置 · {saved?'已配置':'未配置'}{box.left!=null?' · 上次查询剩余 '+box.left+' 次':''}</summary>
 <small>Google Scholar 通过第三方检索，每次请求可能消耗额度。常规检索每页 1 次，AI 深度检索最多 2 次，科研调研最多 3 次。仅在勾选时使用。</small>
 {window.__TAURI__?<p>当前仅支持 Windows 桌面版。</p>:<div className="row">
 <input type="password" autoComplete="off" aria-label="SerpApi 密钥" placeholder={saved?'留空可刷新余额':'输入 SerpApi API Key'} value={key} onChange={e=>edit(e.target.value)}/>
 <button disabled={working||!key.trim()&&!saved} onClick={()=>account()}>{working?'处理中…':key.trim()||!saved?'验证并保存':'刷新额度'}</button>
 {saved&&<button disabled={working} onClick={()=>account(true)}>清除密钥</button>}
 <button className="flat" onClick={()=>send('news-open','https://serpapi.com/manage-api-key')}>获取密钥 ↗</button></div>}
 <small role="status">{msg}</small>
 </details>
}
function SearchMode({box,reset}:any){
 const root=React.useRef<HTMLDivElement>(null),trigger=React.useRef<HTMLButtonElement>(null)
 const [open,setOpen]=React.useState(false),[sources,expand]=React.useState(false)
 function close(){setOpen(false);expand(false)}
 React.useEffect(()=>{
  if(!open)return
  const outside=e=>{if(!root.current?.contains(e.target))close()}
  document.addEventListener('pointerdown',outside)
  return ()=>document.removeEventListener('pointerdown',outside)
 },[open])
 const all=box.sources.length===paperSources.length
 return <div className="searchMode" ref={root} onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget as Node))close()}}
 onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();trigger.current?.focus()}}}>
 <button type="button" ref={trigger} className="modeToggle" aria-expanded={open} onClick={()=>open?close():setOpen(true)}>{atlasLocale.t(box.mode)} <span aria-hidden="true">⌄</span></button>
 {open&&<div className="modePanel" role="group" aria-label="检索方式">
 {['常规检索','AI 深度检索','科研调研'].map(mode=><button type="button" key={mode} aria-pressed={mode===box.mode} onClick={()=>{
  if(box.mode!==mode)reset({mode,history:[],report:null,rows:[],done:false,errors:[]})
  close();trigger.current?.focus()
 }}>{atlasLocale.t(mode)}<span>{mode===box.mode?'✓':''}</span></button>)}
 <button type="button" className="sourceToggle" aria-expanded={sources} onClick={()=>expand(!sources)}>检索来源 <small>{box.sources.length}/{paperSources.length} {sources?'⌃':'⌄'}</small></button>
 {sources&&<div className="sourceChoices">
 <label><input type="checkbox" checked={all} onChange={()=>reset({sources:all?[]:[...paperSources]})}/>全选</label>
 {paperSources.map(source=><label key={source}><input type="checkbox" checked={box.sources.includes(source)} onChange={e=>reset({sources:e.target.checked?[...box.sources,source]:box.sources.filter(x=>x!==source)})}/>{atlasLocale.t(source)}</label>)}
 <small>SerpApi 已配置时可能消耗额度</small>
 </div>}
 </div>}
 </div>
}
function Literature({changed}:any={}){
 litSession.sources??=[...paperSources]
 const state:any=s,box=literatureTab==='智能推荐'?recSession:litSession
 const [,draw]=React.useReducer(n=>n+1,0)
 const mounted=React.useRef(true)
 React.useEffect(()=>()=>{mounted.current=false},[])
 const update=(patch:any)=>{
  Object.assign(box,patch)
  if(mounted.current)draw()
  else if(document.getElementById('discovery'))watchPaint()
 }
 const paths=libraryTree(state),target=paths.find(p=>JSON.stringify(p)===box.target)||state.path

 const recommend=literatureTab==='智能推荐'
 const seeds=state.papers.filter(p=>p.rank!=='候选'&&p.paths.some(a=>under(a,target)))
 const direction=target.at(-1)
 const seed=seeds.find(p=>workId(p)===box.seed)
 const recQuery=seed?.title||queries.get(direction)||direction
 const ai=box.mode!=='常规检索'
 const status=(busy:string)=>update({busy})
 async function run(more=false,follow=false){
  if(box.busy)return
  const q=(recommend?recQuery:follow?box.follow:box.query)?.trim()
  if(!q||!box.sources.length)return notify('请输入检索内容并选择数据来源')
  if([box.from,box.to].some(v=>v&&!/^[12]\d{3}$/.test(v))||box.from&&box.to&&+box.from>+box.to)return notify('请检查起止年份')

  const errors=[],f={...box},page=more?box.page+1:0
  const previous=follow?box.history:[]
  status('正在检索学术数据库…')
  try{
   if(f.sources.includes(scholarSource)&&(window.__TAURI__||await send('serp-status')!=='saved')){
    f.sources=f.sources.filter(v=>v!==scholarSource)
    const reason='Google Scholar 已跳过，请先在 SerpApi 设置中验证密钥'
    if(!f.sources.length)throw Error(reason)
    errors.push(reason)
   }
   const result=ai?await investigate(q,f,previous,errors,status):{rows:await searchRound(q,f,errors,page)}
   const rows=recommend?recommendLiterature(s,result.rows,target,q):more?combineResults([...box.rows,...result.rows]):result.rows
   update({rows,errors,page,section:more?Math.floor(box.rows.length/8)+1:1,report:result.report,queries:result.queries||[q],history:ai?[...previous,q].slice(-5):[],follow:'',done:true,more:!recommend&&!ai&&result.rows.length>0&&(!more||rows.length>box.rows.length),last:q})
  }catch(e){update({errors:[...errors,String(e.message||e)]})}
  finally{
   if(f.sources.includes(scholarSource)){try{const {left}=JSON.parse(await send('serp-account'));update({left})}catch{update({left:null})}}
   status('')
  }
 }
 async function save(row:any){
  if(box.busy)return
  status('正在写入本地文献库…')
  try{
   if(!libraryTree(s).some(p=>samePath(p,target)))throw Error('收录方向已变化，请重新选择')
   const next=structuredClone(s)
   const {why,quote,category,translation,...paper}=row
   if(paper.doi){
    const reverse=box.rows.flatMap(other=>other.doi&&other.doi!==paper.doi?(other.citationLinks||[]).filter(l=>l.doi===paper.doi).map(l=>({doi:other.doi,title:other.title,source:l.source,direction:l.direction==='引用它'?'参考文献':'引用它'})):[])
    if(reverse.length)paper.citationLinks=[...(paper.citationLinks||[]),...reverse]
   }
   const result=queueDiscovery(next,{...paper,why,quote,category},[literatureTab,paper.source].filter(Boolean).join(' · '),[target])
   if(result==='blocked'||result==='known')throw Error('已收录、已排除或已在待处理列表中')
   await persistLibrary(next)
   changed?.();notify('已加入待处理')
  }catch(e){notify(String(e.message||e))}finally{status('')}
 }
 const reset=(patch:any)=>update({...patch,more:false,section:1})
 const field=(key:string,label:string,props:any={})=><label>{label}<input {...props} value={box[key]} onChange={e=>reset({[key]:e.target.value})}/></label>
 const results=filterLiterature(box.rows,box)
 const {rows,page,total}=newsPage(results,box.section)
 function open(url:string){
  if(!newsLink(url))return
  if(window.__TAURI__)navigator.clipboard.writeText(url).then(()=>notify('链接已复制'))
  else send('news-open',url).catch(()=>notify('无法打开链接'))
 }
 return <section className="literature">


 {recommend?<fieldset disabled={!!box.busy}>
 <h2>发现相关工作</h2>
 <div className="litFilters"><DirectionPicker label="研究方向" paths={paths} value={target} choose={p=>reset({target:JSON.stringify(p),seed:"",done:false,rows:[],errors:[]})}/>
 <label>参考论文<select value={seed?box.seed:''} onChange={e=>reset({seed:e.target.value,done:false,rows:[]})}><option value="">按方向检索</option>{seeds.map(p=><option key={workId(p)} value={workId(p)}>{p.title}</option>)}</select></label></div>
 <small>仅将「{recQuery}」发往 OpenAlex 和 Crossref。在本地结合已收录论文、待解问题匹配，跳过已有和已排除条目。</small>
 <div><button className="primary" disabled={!seed&&target.length<2} onClick={()=>run()}>获取推荐</button>{!seed&&target.length<2&&<small>　请选择具体方向或参考论文</small>}</div>
 </fieldset>:
 <fieldset disabled={!!box.busy}>

 <form className="litQuery searchLine" onSubmit={e=>{e.preventDefault();run()}}>
<div className="litSearchBox"> <input aria-label="文献检索词" maxLength={ai?600:240} value={box.query} onChange={e=>reset({query:e.target.value})} placeholder={ai?'描述想解决的研究问题…':'输入论文标题或关键词，如 decentralized federated learning'}/><SearchMode box={box} reset={reset}/></div>
 <button className="primary">检索 ↗</button></form>

 {box.query.trim()&&<div className="row textChoices"><small>外部检索</small><button className="flat" onClick={()=>open('https://scholar.google.com/scholar?q='+encodeURIComponent(box.query))}>Google Scholar ↗</button>
 <button className="flat" onClick={()=>open('https://ieeexplore.ieee.org/search/searchresult.jsp?queryText='+encodeURIComponent(box.query))}>IEEE Xplore ↗</button></div>}
 <ScholarAccess box={box} refresh={left=>update({left})} disable={()=>reset({left:null,sources:box.sources.filter(v=>v!==scholarSource)})}/>
 <details><summary>IEEE 专项 · Crossref / OpenAlex {box.venue&&" · "+box.venue}</summary>
 <small>筛选 DOI 前缀 10.1109，不直接访问 IEEE Xplore。与其他来源一起勾选时合并展示。</small>
 <div className="row textChoices"><button onClick={()=>reset({sources:[ieeeSource],venue:''})}>仅 IEEE</button>
 {Object.keys(ieeeVenues).map(v=><button key={v} className={box.venue===v?'active':'flat'} onClick={()=>reset({sources:[ieeeSource],venue:box.venue===v?'':v})}>{v}</button>)}</div></details>
 <details><summary>高级筛选 · 年份、作者、期刊与会议</summary>
 <div className="litFilters">{field('from','起始年份',{maxLength:4})}{field('to','截止年份',{maxLength:4})}{field('author','作者')}{field('venue','期刊或会议')}
 <label>类型<select value={box.kind} onChange={e=>reset({kind:e.target.value})}>{['','期刊','会议','预印本','其他'].map(v=><option key={v} value={v}>{atlasLocale.t(v)||'不限'}</option>)}</select></label>
 <label>排序<select value={box.sort} onChange={e=>reset({sort:e.target.value})}>{['相关度','最新','引用量'].map(v=><option key={v} value={v}>{atlasLocale.t(v)}</option>)}</select></label></div>
 <small>筛选会立即应用于现有结果。重新检索可更新来源查询，引用量按各来源原值展示。</small>
 <button className="flat" onClick={()=>reset({from:'',to:'',author:'',venue:'',kind:'',sort:'相关度'})}>清除筛选</button></details>
 {ai&&<small>向已连接模型发送问题、检索词及公开题名和摘要片段。模型可能计费，调研会额外追踪 OpenAlex 引用。</small>}
 </fieldset>}
 {box.busy&&<div role="status">{box.busy}<div className="newsPulse"/></div>}
 {box.errors.map((v,i)=><p key={i} role="alert">{v}</p>)}
 {box.done&&<>
 <p><b>{box.last}</b>　·　{results.length} 篇　{ai&&<small>{box.queries.join(' / ')} · AI 最多分析前 {box.mode==='科研调研'?20:12} 篇，每篇最多 900 字符</small>}</p>
 {!recommend&&<DirectionPicker label="加入方向" paths={paths} value={target} choose={p=>update({target:JSON.stringify(p)})}/>}
 {!!box.report?.length&&<section className="litReport"><h2>调研报告</h2>
 <small>基于题名和摘要生成。引句已匹配材料，分析仍需核实。</small>
 {box.report.map((part,i)=><article key={i}><p>{part.text}</p>{part.refs.map(({row,quote},j)=><details key={j}><summary>{row.title}</summary><blockquote>{quote}</blockquote><button onClick={()=>showPaper({...row,paths:[target],rank:'检索结果',date:'尚未收录',preview:true})}>核对摘要 ↗</button></details>)}</article>)}</section>}
 {ai&&<form className="litQuery" onSubmit={e=>{e.preventDefault();run(false,true)}}><input aria-label="继续追问" maxLength={400} value={box.follow||''} onChange={e=>update({follow:e.target.value})} placeholder="继续追问，例如仅保留无中心服务器的方法"/><button disabled={!!box.busy}>追问</button></form>}
 {!results.length&&<p>暂无符合条件的结果，请检查来源状态、检索词或筛选条件。</p>}
 {rows.map((r,i)=>{
 const mark=paperStatus(state,r)
 return <article className="litResult" key={i}>
 <small>{r.category||r.kind}　·　{r.year||'年份未知'}　·　{r.venue}　{r.source}　{r.citations!=null?'引用 '+r.citations:''}</small>
 <h3><button className="paperTitle" onClick={()=>showPaper({...r,paths:[target],rank:'检索结果',date:'尚未收录',preview:true})}>{r.title} ↗</button></h3>
 {r.translation&&<b>{r.translation}</b>}<p>{r.authors.join(' · ')}</p>
 {r.why&&<p className="litReason">{ai?'AI 判断 · ':''}{r.why}</p>}
 {r.citationLinks?.map(l=><small key={l.doi+l.direction}>{l.direction==='引用它'?'引用了':'被引用于'}《{l.title}》</small>)}
 <details><summary>{r.abstract?r.abstractSource?.includes('搜索片段')?'查看搜索片段':'查看摘要':'来源未提供摘要'}　{r.doi}</summary><p>{r.abstract}</p>
 <small>{[...new Set(r.scholarMeta?.authors.flatMap(a=>a.orgs)||[])].join(' · ')}</small>
 {r.quote&&<blockquote>{r.quote}</blockquote>}</details>
 <div className="row">{mark&&<span className="tag">{mark}</span>}
 {!mark&&<button disabled={!!box.busy} onClick={()=>save(r)}>加入待处理</button>}

 {(r.doi||r.url)&&<button className="flat" onClick={()=>open(r.doi?'https://doi.org/'+r.doi:r.url)}>原文 ↗</button>}</div>
 </article>})}
 <div className="row intakePager"><WorkspacePager label="检索结果分页" page={page} total={total} turn={p=>update({section:p})}/>
 {page===total&&box.more&&<button disabled={!!box.busy} onClick={()=>run(true)}>继续检索</button>}</div>
 </>}
 {recommend&&<div className="litUpdates"><Briefing/></div>}
 </section>
}

function DirectionPicker({label,paths,value,choose,allLabel=''}:any){
 const [open,toggle]=React.useState(false)
 const [parent,setParent]=React.useState<string[]>([])
 const [query,search]=React.useState('')
 const root=React.useRef<HTMLDivElement>(null),trigger=React.useRef<HTMLButtonElement>(null),input=React.useRef<HTMLInputElement>(null)
 const list=React.useRef<HTMLDivElement>(null)
 const key=(p:string[])=>JSON.stringify(p)
 const branches=new Set(paths.map(p=>key(p.slice(0,-1))))
 const normalize=(v:string)=>v.normalize('NFKC').toLowerCase().trim()
 const words=normalize(query).split(/\s+/).filter(Boolean)
 const rows=paths.filter(p=>words.length?words.every(w=>normalize(p.join(' ')).includes(w)):p.length===parent.length+1&&under(p,parent))
 const preview=open&&parent.length&&!words.length?parent:value
 const title=preview.join(' › ')||allLabel
 function browse(p:string[]){setParent(p);search('');input.current?.focus({preventScroll:true})}
 function close(){toggle(false);trigger.current?.focus({preventScroll:true})}
 function activate(p:string[]){if(branches.has(key(p)))browse(p);else pick(p)}
 function pick(p:string[]){if(!samePath(p,value))choose(p);close()}
 React.useEffect(()=>{
  if(!open)return
  const outside=(e:Event)=>{if(!root.current?.contains(e.target as Node))toggle(false)}
  document.addEventListener('pointerdown',outside)
  document.addEventListener('focusin',outside)
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside)}
 },[open])
 React.useLayoutEffect(()=>{
  if(!open)return
  input.current?.focus({preventScroll:true})
  const panel=list.current
  if(panel){
   const chosen=panel.querySelector('[aria-current=true]') as HTMLElement
   panel.scrollTop=chosen?chosen.offsetTop-panel.clientHeight/2:0
   if(panel.getBoundingClientRect().bottom>window.innerHeight)root.current?.scrollIntoView({block:'start'})
  }
 },[open,parent,query])
 function keyboard(e:React.KeyboardEvent){
  if(e.nativeEvent.isComposing)return
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
  const buttons=Array.from(list.current?.querySelectorAll<HTMLButtonElement>('.dirName')||[])
  const index=buttons.indexOf(e.target as HTMLButtonElement)
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault()
   const next=index+(e.key==='ArrowDown'?1:-1)
   if(next<0)input.current?.focus()
   else buttons[Math.min(next,buttons.length-1)]?.focus()
  }else if(e.key==='ArrowRight'&&index>=0&&branches.has(key(rows[index]))){e.preventDefault();browse(rows[index])}
  else if(e.key==='ArrowLeft'&&index>=0&&parent.length){e.preventDefault();browse(parent.slice(0,-1))}
  else if(e.key==='Enter'&&e.target===input.current){e.preventDefault();if(rows.length===1)activate(rows[0]);else buttons[0]?.focus()}
 }
 return <div className="dirPicker" ref={root}>
 <span>{label}</span>
 <button type="button" ref={trigger} className="dirTrigger" title={title} aria-label={label+' · '+title} aria-expanded={open} onClick={()=>{if(!open)browse(value.slice(0,-1));toggle(!open)}}>
 <span>{preview.length>2?'… › ':''}{preview.slice(-2).join(' › ')||allLabel}</span><b>{open?'⌃':'⌄'}</b></button>
 {open&&<div className="dirPanel" onKeyDown={keyboard}>
 <input ref={input} type="search" aria-label="搜索全部方向" placeholder="搜索全部方向，如 联邦学习" value={query} onChange={e=>search(e.target.value)}/>
 <div className="dirTrail">
 {allLabel&&<button type="button" className="dirAll" onClick={()=>pick([])}>{allLabel}</button>}
 <button type="button" onClick={()=>browse([])}>{allLabel?'根目录':'全部'}</button>
 {parent.map((part,i)=><React.Fragment key={i}><span>›</span><button type="button" onClick={()=>browse(parent.slice(0,i+1))}>{part}</button></React.Fragment>)}
 </div>
 <div className="dirList" ref={list}>
 {!words.length&&parent.length>0&&<div className="dirLevel"><button type="button" onClick={()=>browse(parent.slice(0,-1))}>← 上一级</button><button type="button" onClick={()=>pick(parent)}>选定「{parent.at(-1)}」</button></div>}
 {rows.map(p=><div className="dirRow" key={key(p)}>
 <button type="button" className="dirName" title={p.join(' › ')} aria-current={samePath(p,value)} onClick={()=>activate(p)}>
 <span>
 {samePath(p,value)&&'✓　'}{p.at(-1)}
 {!!words.length&&p.length>1&&<small>{p.slice(0,-1).join(' › ')}</small>}</span>
 {branches.has(key(p))&&<span className="dirNext">展开 ›</span>}</button>
 </div>)}
 {!rows.length&&<p>未找到匹配方向</p>}
 </div>
 </div>}
 </div>
}
