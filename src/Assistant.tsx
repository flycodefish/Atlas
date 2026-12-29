const assistantRooms=new Map<string,any>()
function openAssistant(context?:any){
 if(s.step!==5||document.querySelector('.assistantPanel[open]'))return
 const g=tab==='探索'?scene:null
 if(g){stopClock(g);syncClock(g)}
 const nested=!!document.querySelector('dialog[open]')
 const dialog=document.createElement('dialog')
 dialog.className='paperPanel notebook assistantPanel'
 dialog.setAttribute('aria-label','AI 科研助手')
 dialog.onkeydown=e=>e.stopPropagation()
 function dismiss(){
  if(!dialog.open||dialog.classList.contains('leaving'))return
  if(!prefsUI.motion||matchMedia('(prefers-reduced-motion: reduce)').matches){dialog.close();return}
  dialog.classList.add('leaving')
  const exit=dialog.animate([{transform:getComputedStyle(dialog).transform},{transform:'translateX(101%)'}],
   {duration:230/prefsUI.speed,easing:'cubic-bezier(.4,0,.8,.35)',fill:'forwards'})
  exit.finished.then(()=>dialog.close(),()=>dialog.close())
 }
 const outside=(e:MouseEvent)=>e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left
 let pressedOutside=false
 dialog.onpointerdown=e=>{pressedOutside=e.button===0&&outside(e)}
 dialog.onclick=e=>{if(pressedOutside&&outside(e))dismiss();pressedOutside=false}
 dialog.oncancel=e=>{e.preventDefault();dismiss()}
 dialog.onclose=()=>{ReactDOM.unmountComponentAtNode(dialog);dialog.remove()}
 document.body.append(dialog)
 ReactDOM.render(<Assistant {...{context,dialog,g,nested,dismiss}}/>,dialog)
 dialog.showModal()
}
window.addEventListener('keydown',e=>{
 if(e.ctrlKey&&e.key.toLowerCase()==='j'&&s.step===5&&!document.querySelector('dialog[open]')){
  e.preventDefault();openAssistant()
 }
})
function turnEvidence(turn:any){
 return turn.items.flatMap((x:any)=>x.refs||[x])
}
function evidenceKeys(turn:any){
 return Array.from(new Set(turnEvidence(turn).map((r:any)=>r.key)))
}
function useResearchOption(name:string){
 const key='atlas.assistant.'+name
 const [value,setValue]=React.useState(()=>{
  try{return localStorage.getItem(key)!=='off'}catch{return true}
 })
 return [value,(next:boolean)=>{
  setValue(next)
  try{localStorage.setItem(key,next?'on':'off')}catch{}
 }] as const
}
function ScopePicker({options,value,choose,disabled}:any){
 const [open,setOpen]=React.useState(false)
 const [query,search]=React.useState('')
 const [cursor,move]=React.useState(0)
 const root=React.useRef<HTMLDivElement>(null)
 const field=React.useRef<HTMLInputElement>(null)
 const words=query.trim().toLowerCase().split(/\s+/)
 const rows=options.filter(o=>words.every(w=>o.title.toLowerCase().includes(w)))
 const active=Math.min(cursor,rows.length-1)
 const current=options.find(o=>o.id===value)||options[0]
 function start(){
  if(open||disabled)return
  search('');move(Math.max(0,options.indexOf(current)));setOpen(true)
 }
 function close(){setOpen(false);search('');field.current?.blur()}
 function pick(o:any){
  if(!o||disabled)return
  close()
  if(o.id!==value)choose(o.id)
 }
 React.useLayoutEffect(()=>{
  if(!open)return
  root.current?.querySelector('[data-cursor=true]')?.scrollIntoView?.({block:'nearest'})
 },[open,active,query])
 React.useEffect(()=>{
  if(!open)return
  const outside=(e:Event)=>{if(!root.current?.contains(e.target as Node))close()}
  document.addEventListener('pointerdown',outside)
  return ()=>document.removeEventListener('pointerdown',outside)
 },[open])
 function keys(e:React.KeyboardEvent){
  if(e.nativeEvent.isComposing||e.keyCode===229)return
  if(!['ArrowUp','ArrowDown','Enter','Escape'].includes(e.key)||(!open&&e.key==='Escape'))return
  e.preventDefault();e.stopPropagation()
  if(!open){start();return}
  if(e.key==='Escape')close()
  else if(e.key==='Enter')pick(rows[active])
  else move(Math.max(0,Math.min(rows.length-1,active+(e.key==='ArrowDown'?1:-1))))
 }
 return <div ref={root} className="scopePicker">
 <div className="scopeField" onClick={()=>{field.current?.focus();start()}}>
 <input ref={field} disabled={disabled} role="combobox" aria-label="文献范围" aria-autocomplete="list" aria-expanded={open} aria-controls="atlasScopeList" aria-activedescendant={open&&active>=0?'scopeOption'+active:undefined} autoComplete="off"
  title={current.title} value={open?query:current.title} placeholder="搜索研究方向或路径" onFocus={start} onBlur={close} onKeyDown={keys}
  onChange={e=>{setOpen(true);search(e.target.value);move(0)}}/>
 {!open&&<small>{current.count} 篇</small>}<i aria-hidden="true"/></div>
 {open&&<div className="scopeOptions" id="atlasScopeList" role="listbox" aria-label="可选文献范围" onMouseDown={e=>e.preventDefault()}>
 {rows.map((o,i)=><div key={o.id} id={'scopeOption'+i} role="option" aria-selected={o.id===value} data-cursor={active===i} onClick={()=>pick(o)}>
 <span>{o.title}</span><small>{o.count} 篇</small></div>)}
 {!rows.length&&<p role="status">未找到匹配方向</p>}
 </div>}
 </div>
}
function ConversationPicker({room,list,disabled,choose}:any){
 const [open,show]=React.useState(false)
 const [query,search]=React.useState('')
 const root=React.useRef<HTMLDivElement>(null)
 const trigger=React.useRef<HTMLButtonElement>(null)
 const title=(r:any)=>{
  if(r.name)return r.name
  if(!r.test&&r.turns[0]?.question)return r.turns[0].question
  return atlasLocale.t(r.test?'自动测试':'新会话')
 }
 const matches=React.useMemo(()=>{
  const term=query.trim().toLowerCase()
  if(!open||!term)return list
  return list.filter(r=>title(r).toLowerCase().includes(term)||r.turns.some(t=>[t.question,...t.items.map(i=>i.text)].some(v=>v?.toLowerCase().includes(term))))
 },[list,open,query])
 function close(){show(false);trigger.current?.focus()}
 React.useLayoutEffect(()=>{
  if(!open)return
  const el=root.current!
  el.querySelector('input')?.focus({preventScroll:true})
  function outside(e:Event){if(!el.contains(e.target as Node))show(false)}
  document.addEventListener('pointerdown',outside)
  document.addEventListener('focusin',outside)
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside)}
 },[open])
 function keys(e:React.KeyboardEvent){
  if(!open||e.nativeEvent.isComposing)return
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
  const rows=Array.from(root.current!.querySelectorAll<HTMLButtonElement>('.roomRow'))
  const i=rows.indexOf(e.target as HTMLButtonElement)
  if(e.key==='Enter'&&i<0&&e.target!==trigger.current){e.preventDefault();rows[0]?.click()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault()
   if(i===0&&e.key==='ArrowUp')root.current?.querySelector('input')?.focus()
   else rows[e.key==='ArrowDown'?Math.min(i+1,rows.length-1):i<0?rows.length-1:i-1]?.focus()
  }
 }
 return <div className="roomPicker" ref={root} onKeyDown={keys}>
 <button type="button" className="roomTrigger" aria-label="切换历史会话" title={title(room)} disabled={disabled} aria-expanded={open} ref={trigger} onClick={()=>{search('');show(!open)}}>
 <span>{title(room)}</span><small>{room.turns.length} 轮</small><i aria-hidden="true"/></button>
 {open&&<div className="roomPopup">
 <input aria-label="搜索会话" placeholder="搜索会话标题或内容" value={query} onChange={e=>search(e.target.value)}/>
 <div className="roomRows">{matches.map(r=><button type="button" className="roomRow" key={r.id} title={title(r)} aria-current={room===r?'true':undefined} disabled={disabled} onClick={()=>{close();if(room!==r)choose(r)}}>
 <span>{title(r)}</span><small>{r.turns.length} 轮</small></button>)}
 {!matches.length&&<p role="status">未找到匹配会话</p>}</div></div>}
 </div>
}
function Assistant({context,dialog,g,nested,dismiss}:any){
 const memory=useMemories()
 const state:any=s
 const origin=context?.path||g?.index.root||state.path
 const base=g?.index.root||origin
 const library=React.useMemo(()=>state.papers.filter((p:any)=>p.rank!=='候选'),[state.papers])
 const local=g?g.index.items:library.filter((p:any)=>p.paths.some((a:string[])=>under(a,base)))
 const period=g?.until||g?.since?' · '+timeScope(g):''
 const branches=React.useMemo(()=>{
  const paths=libraryTree(state)
  const counts=new Map<string,number>()
  const papers=library.filter(p=>{
   if(!period)return true
   const time=stampOf(p,g.clock)
   return time&&(!g.since||time>=g.since)&&(!g.until||time<=g.until)
  })
  for(const p of papers){
   const seen=new Set<string>()
   for(const a of p.paths)for(let n=1;n<=a.length;n++)seen.add(JSON.stringify(a.slice(0,n)))
   for(const k of seen)counts.set(k,(counts.get(k)||0)+1)
  }
  return {papers,options:paths.map(a=>({id:JSON.stringify(a),path:a,title:a.join(' › ')+period,count:counts.get(JSON.stringify(a))||0}))}
 },[library,state.topics,state.folders,state.personal,period,g?.clock])
 const options=[
  ...(context?[{id:'context',title:context.name,count:context.papers.length}]:[]),
  {id:'local',title:atlasLocale.t('当前方向')+' · '+base.join(' › ')+period,count:local.length},
  {id:'all',title:atlasLocale.t('全部已收录文献'),count:library.length},
  ...branches.options.filter(o=>o.id!==JSON.stringify(base))
 ]
 const [selection,setSelection]=React.useState(context?'context':local.length||!library.length?'local':'all')
 const branch=branches.options.find(o=>o.id===selection)
 const path=branch?.path||(selection==='local'?base:origin)
 const scope=selection==='context'?context:selection==='all'?{name:'全部已收录文献',papers:library}:
  {name:'当前方向'+period,papers:branch?branches.papers.filter(p=>p.paths.some(a=>under(a,path))):local}
 const [agent,setAgent]=useResearchOption('agent')
 const [online,setOnline]=useResearchOption('online')
 const [fullText,setFullText]=useResearchOption('fullText')

 const live=new Map(state.papers.map((p:any)=>[workId(p),p]))
 const records=scope.papers.map((p:any)=>live.get(workId(p))||p)
 const stats=React.useMemo(()=>coverage(records),[selection,state.papers])
 const label=scope.name==='全部已收录文献'?scope.name:scope.name+' · '+path.join(' › ')
 const key=JSON.stringify([state.bound,state.model,label,selection==='context'&&context?context.papers.map(workId):null])
 if(!assistantRooms.has(key))assistantRooms.set(key,{list:[newConversation()],loading:true})
 const shelf=assistantRooms.get(key)
 const room=shelf.list[0]
 const [,refresh]=React.useReducer((i:number)=>i+1,0)
 React.useLayoutEffect(()=>{room.refresh=refresh;return ()=>{room.refresh=null}},[room])
 React.useEffect(()=>{
  shelf.refresh=refresh
  if(!shelf.started){shelf.started=true;loadConversations(key,shelf)}
  return ()=>{shelf.refresh=null}
 },[shelf])
 function selectRoom(next:any,remove=false){
  shelf.list=[next,...shelf.list.filter((v:any)=>v!==next&&(!remove||v!==room)&&(v.turns.length||v.draft))]
  saveConversations(key,shelf,remove?room.id:undefined)
  refresh()
 }
 const testing=!!(room.test?.running||room.test?.waiting)
 const [citation,setCitation]=React.useState<any>(null)
 function previewCitation(el:HTMLElement,r:any){
  const box=el.getBoundingClientRect(),panel=dialog.getBoundingClientRect()
  const width=Math.min(350,panel.width-32)
  const left=Math.max(panel.left+12,Math.min(box.left-width/2,panel.right-width-12))
  const above=box.top>innerHeight/2
  setCitation({r,style:{width,left,maxHeight:Math.min(230,innerHeight/2-20),...(above?{bottom:innerHeight-box.top+6}:{top:box.bottom+6})}})
 }

 const [editing,setEditing]=React.useState(false)
 const [notice,setNotice]=React.useState('')
 const retry=room.retry
 const current=retry?room.turns.slice(0,-1):room.turns
 const last=current.at(-1)
 const cost=React.useMemo(()=>{
  const turns=room.turns.filter((t:any)=>!t.personal).slice(room.digest?.count||0)
  return contextCost(room.digest?.text||'')+contextCost(conversationMessages(turns))
 },[room,room.turns.length,room.digest,room.turns.at(-1)])
 const percent=Math.round(cost/160)
 const questionText=retry?.question||room.draft.trim()
 const anchor=React.useMemo(()=>conversationAnchor(current),[room,last,retry])
 const {topic,web,compare,query,unresolved}=assistantFollowup(questionText,ignorePersonalContext(questionText)?undefined:anchor)
 const sources=React.useMemo(()=>assistantSources(records,query,last&&!topic?turnEvidence(last).map((x:any)=>x.key):[]),[room,room.draft,last,state.papers])
 const route=assistantRoute(questionText,retry?retry.route==="web":room.web,last?.route)
 const ready=state.enabled&&state.model&&state.bound
 const reason=shelf.loading?'正在载入会话…':!ready?'请先在设置中保存并启用模型。':!agent&&route==='local'&&!sources.length?'当前范围没有可用论文，请切换范围或先导入文献。':''
 const input=React.useRef<HTMLTextAreaElement>(null)
 const prepared=React.useRef(false)
 React.useEffect(()=>{
  if(prepared.current||!context?.prompt||selection!=='context'||shelf.loading)return
  prepared.current=true
  if(!room.draft&&!room.busy&&!testing&&!room.retry){
   draft(context.prompt)
   input.current?.focus()
  }
 },[shelf.loading,selection,room])
 function draft(v:string){if(!v)room.web=undefined;room.cursor=null;room.draft=v;room.error='';refresh()}
 function reuseQuestion(value:string){
  if(testing||shelf.loading||room.draft.trim())return
  room.web=undefined
  draft(value)
  input.current?.focus()
 }
 async function ask(){
  const question=questionText
  if(!question||room.busy||reason)return
  if(route==='fresh'){room.error='时效性问题需要联网核实，请允许本次联网或改问一般原理。';refresh();return}
  const controller=new AbortController()
  room.controller=controller
  const signal=controller.signal
  if(!retry)room.web=undefined
  if(!retry)room.inputs.push(question)
  room.cursor=null
  room.pending=question
  if(!retry)room.draft=''
  room.preview=''
  room.stage=''
  room.busy=true;room.error='';refresh();input.current?.focus({preventScroll:true})
  const progress=(line:string)=>{if(signal.aborted)return;room.trace=line;room.refresh?.()}
  room.trace=''
  try{
   if(endpoint()!==state.bound)throw Error('模型地址已变化，请先保存设置。')
   const bound=state.bound,model=state.model
   const request=(prompt:string,status:string,final=false)=>{
    signal.throwIfAborted()
    if(!state.enabled||state.bound!==bound||state.model!==model||endpoint()!==bound)throw Error('模型配置已变化，请重新提问。')
    room.stage=status
    room.refresh?.()
    return chat(final&&typeof atlasLocale!=="undefined"?atlasLocale.prompt(prompt):prompt,status,state,true,final?(text:string)=>{
     if(signal.aborted)return
     room.preview=text
     if(!room.frame)room.frame=requestAnimationFrame(()=>{room.frame=null;room.refresh?.()})
    }:undefined,signal)
   }
   const active=()=>!signal.aborted&&s===state&&state.bound===bound&&state.model===model&&state.enabled
   const supplement=!testing&&online&&!/只查库|只查本地|仅查本地|仅限本地|只使用本地|只用本地|不(?:用|要|需|允许)?联网|禁止联网|离线|别联网/.test(question)?async(rows:any,report:any,trace:any)=>{
    const filled=await supplementResearchSources(rows,state,active,report,trace)
    if(fullText){
     const keys=new Set(filled.filter((x:any)=>!x.abstract).map((x:any)=>x.key))
     if(keys.size){
      try{
       const result=await completeOpenPapers(state,keys,active,(prompt:string)=>request(prompt,'生成 AI 摘要'),report)
       trace.push('公开原摘要 '+result.original+' 篇 · AI 生成 '+result.generated+' 篇')
      }catch{trace.push('公开摘要未保存，继续使用已有资料')}
     }
    }
    if(!active())throw Error('模型或工作空间已变化')
    return filled
   }:undefined
   if(unresolved&&route==='web')throw Error('没有明确的前文主题，请补充具体问题或关键词。')

   if(compare&&room.failedWeb)throw Error('最近一次联网查询未成功，暂无新结果可比较。')
   if(compare&&!web.length)throw Error('当前话题缺少可对照的联网结果，请先联网搜索具体主题，再进行比较。')
   const history=ignorePersonalContext(question)?[]:await conversationContext(retry?{turns:current,digest:room.digest}:room,request)
   if(room.digest)room.refresh?.()
   if(!active())throw Error('模型配置已变化，请重新提问。')
   const available=testing||route==='web'?[]:matchMemories(question,readMemories())
   const plan=await planAssistantTurn({question,history,route,compare,agent,hasMemory:!!available.length,request})
   const mode=plan.route
   if(mode==='fresh'&&!room.draft&&!testing)room.draft=question
   if(mode==='fresh')throw Error('这次需要核实最新资料，请打开「本次联网」后重新发送。')
   if(mode==='local'&&!records.length)throw Error('当前范围没有可用论文，请切换文献范围。')
   const memories=()=>plan.memory?available:[]
   const chosen=mode==='general'||(mode==='local'&&!agent)?memories():[]
   const result=mode==='web'?await onlineAnswer(query,request,progress,bound,history,signal)
    :mode==='general'?await generalAnswer(question,history,chosen,request)
    :agent
    ? await runResearchAgent({plan,papers:records,state,supplement,readBody:!testing&&fullText?async sources=>{
      const pool=sources.map(x=>records.find(p=>workId(p)===x.key)).filter(Boolean)
      const result=await prepareReading(pool,query,!!supplement)
      if(!active())throw Error('模型或工作空间已变化')
      return result
     }:undefined,scope:label,web,question:query,history,memories,sources,request,progress})
    : answerWithWeb(readAssistant(await request(researchAnswerPrompt(label,query,history,sources.concat(web),!!web.length,undefined,chosen),'对照 '+sources.length+' 篇本地文献',true),sources.concat(web),!web.length),web)
   signal.throwIfAborted()
   if(retry){
    room.turns.pop()
    if(room.digest?.count>room.turns.filter((t:any)=>!t.personal).length)room.digest=undefined
   }
   room.failedWeb=false
   room.turns.push({question,topic,publicTopic:topic==="客户端漂移",route:mode,personal:chosen.length>0,...result})
   if(!testing)saveConversations(key,shelf,undefined,room)
   room.pending=''
   }catch(e){
   if(signal.aborted){room.pending='';room.error='已停止生成';return}
   if(route==='web')room.failedWeb=true;room.error=e instanceof Error?e.message:String(e);if(!testing&&window.atlasChatLog)saveConversations(key,shelf,undefined,room)}
  finally{
   room.retry=null;room.controller=null;room.busy=false;room.preview='';room.refresh?.()

  }
 }
 React.useEffect(()=>()=>{if(room.test?.running){room.test.running=false;room.draft=''}},[room])
 React.useEffect(()=>{
  if(!testing||room.test.waiting||room.busy)return
  const timer=setTimeout(()=>{
   if(!room.test.running)return
   runAssistantCheckStep(room,ask,reason).then(()=>{
    saveConversations(key,shelf,undefined,room)
    room.refresh?.()
   })
  },150)
  return ()=>clearTimeout(timer)
 })
 React.useEffect(()=>{
  if(retry&&!room.busy){
   if(reason||route==='fresh'){room.retry=null;room.error=reason||'需要重新允许联网';refresh()}
   else ask()
  }
 },[retry])
 React.useEffect(()=>{setEditing(false);setNotice('')},[room])
 const byId=React.useMemo(()=>new Map(state.papers.map((p:any)=>[workId(p),p])),[state.papers])
 const paperFor=(x:any)=>byId.get(x.key)
 const openSource=(r:any)=>r.url?send('news-open',r.url):showPaper(paperFor(r))
 function note(turn:any){
  ensureIds(state)
  const refs=Array.from(new Set<string>(turnEvidence(turn).map(paperFor).filter((p:any)=>p&&p.rank!=='候选').map((p:any)=>p._id)))
  const body='AI 问答 · '+state.model+'\n'+turn.question+'\n\n'+answerText(turn)
  openNotebook(g,path,{id:'',kind:'研究笔记',title:turn.question.slice(0,160),body,stage:'',next:'',created:'',updated:'',refs})
 }
 function visit(page:string){
  dialog.close()
  if(page==='设置')settingsGroup='ai'
  if(tab!==page){tab=page;render()}
  if(page==='设置'){showSettingsGroup('ai');window.scrollTo(0,0)}
 }
 const log=React.useRef<HTMLDivElement>(null)
 const previousRoom=React.useRef(room.id)
 React.useLayoutEffect(()=>{
  if(previousRoom.current!==room.id&&typeof revealPanel==='function')revealPanel(log.current)
  previousRoom.current=room.id
 },[room.id])
 const follow=React.useRef(true)
 React.useLayoutEffect(()=>{follow.current=true},[room,room.pending])
 React.useLayoutEffect(()=>{if(log.current&&follow.current)log.current.scrollTop=log.current.scrollHeight},[room,room.turns.length,room.busy,room.error,room.stage,room.trace,room.preview])
 return <><header className="chatTop"><strong>AI 科研助手</strong>
 <ConversationPicker key={room.id} room={room} list={shelf.list} choose={selectRoom} disabled={testing||room.busy||shelf.loading}/>
 <button disabled={testing||room.busy||shelf.loading} onClick={()=>selectRoom(newConversation())}>新建</button>
 <button aria-expanded={editing} onClick={()=>{setEditing(!editing)}}>管理</button>
 <button aria-label="关闭助手" onClick={dismiss}>关闭</button></header>
 {editing&&<div className="chatManage">
 <form onSubmit={e=>{e.preventDefault();room.name=String(new FormData(e.currentTarget).get('title')||'').trim();saveConversations(key,shelf,undefined,room);setEditing(false)}}>
 <input aria-label="会话名称" name="title" maxLength={60} placeholder="会话名称" defaultValue={room.name}/><button disabled={testing||room.busy}>保存名称</button></form>
 <button disabled={testing||room.busy||!room.turns.length} onClick={async()=>{try{if(await send('chat-export',assistantLog(room)))setNotice('已导出 Markdown')}catch{setNotice('导出失败')}}}>导出 Markdown</button>
 <button disabled={testing||room.busy||shelf.loading} onClick={()=>{if(window.confirm('删除当前会话及草稿？此操作无法撤销。'))selectRoom(shelf.list[1]||newConversation(),true)}}>删除当前</button>
 </div>}
 {citation&&<aside role="tooltip" className="citationCard" style={citation.style}><strong>{citation.r.year} {citation.r.title}</strong>{citation.r.quote}</aside>}
 <section ref={log} onCopy={copyAssistantMath} onScroll={e=>{if(citation)setCitation(null);const el=e.currentTarget;follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<60}}>

 <h2>{selection==='all'?'全部已收录文献':path.at(-1)}</h2>
 <ScopePicker options={options} value={selection} disabled={testing||room.busy} choose={setSelection}/>
 <details><summary>资料概况与会话说明</summary><small>原摘要 {stats.complete} / {records.length} 篇 · AI 摘要 {records.filter((p:any)=>!abstractText(p.abstract)&&p.aiAbstract?.text).length} 篇 · 有 DOI 可尝试补充 {stats.pending.length} 篇</small>
 <p>按标题、作者和摘要匹配文献。引文会与本轮资料核对，观点仍需判断。会话保存在本机，长对话自动压缩并保留原文，可能增加模型调用。</p></details>
 {!nested&&<details><summary>常用功能</summary>
 <button onClick={()=>visit('导入')}>归类与问题审核 ↗</button>
 <button onClick={()=>{visit('探索');openCross(scene)}}>交叉分析 ↗</button>
 <button onClick={()=>visit('今日')}>科研简报 ↗</button>
 <button onClick={()=>visit('设置')}>模型设置 ↗</button></details>}
 {selection==='context'&&context?.prompt&&room.draft!==context.prompt&&<button disabled={!!room.draft||testing||room.busy} onClick={()=>reuseQuestion(context.prompt)}>填入问题 · {context.prompt}</button>}
 {!room.turns.length&&!room.pending&&<><h3>想了解什么？</h3>
 {['现有方法解决了哪些问题？','对比这些工作的假设和局限。','还有哪些值得验证的研究问题？'].map(v=><button key={v} disabled={testing||shelf.loading||!!room.draft.trim()} onClick={()=>reuseQuestion(atlasLocale.t(v))}>{atlasLocale.t(v)}</button>)}
 </>}
 {room.turns.length>room.visible&&<button onClick={()=>{follow.current=false;room.visible+=30;refresh()}}>查看更早的对话</button>}
 {room.turns.slice(-room.visible).map((turn:any,i:number)=><article key={room.turns.length+i-Math.min(room.visible,room.turns.length)}>
 <h3 style={{whiteSpace:'pre-wrap'}}>{turn.question}</h3>
 {turn.trace?.length>1?<details className="answerTrace"><summary>{atlasLocale.status(turn.trace.at(-1))} · 检索过程</summary>
 {turn.trace.slice(0,-1).map((line:string,n:number)=><div key={n}>{atlasLocale.status(line)}</div>)}</details>:<small>{atlasLocale.status(turn.trace?.[0])}</small>}
 {turn.items.map((x:any,j:number)=><div key={j}>
 {x.heading&&<h4>{x.heading}</h4>}
 <div className="answerParagraph"><AnswerBody text={x.text.trimEnd()}/>{assistantCitations(x,evidenceKeys(turn)).map((r:any)=>
 <button className="reference inlineCitation" key={r.key} onMouseEnter={e=>previewCitation(e.currentTarget,r)} onMouseLeave={()=>setCitation(null)} onFocus={e=>previewCitation(e.currentTarget,r)} onBlur={()=>setCitation(null)} aria-label={'查看论文 '+r.title}
 disabled={!r.url&&!paperFor(r)} onClick={()=>{setCitation(null);openSource(r)}}>[{evidenceKeys(turn).indexOf(r.key)+1}]</button>)}</div>
 </div>)}
 {turn.route!=='general'&&!turn.insufficient&&<details><summary>{turn.route==='web'?'查看联网证据':turnEvidence(turn).some((r:any)=>r.url)?'查看本地证据与网页片段':'查看原文证据'} · {new Set(turnEvidence(turn).map((r:any)=>r.key)).size} 篇</summary>
 {turnEvidence(turn).map((r:any,j:number,all:any[])=>all.findIndex(v=>v.key===r.key)!==j?null:
 <div key={r.key}><button className="reference" disabled={!r.url&&!paperFor(r)} onClick={()=>openSource(r)}>[{evidenceKeys(turn).indexOf(r.key)+1}] {r.year||''} {r.title} ↗</button>
 {Array.from(new Set<string>(all.filter(v=>v.key===r.key).map(v=>v.quote))).map(q=><blockquote key={q}>{all.find(v=>v.key===r.key&&v.quote===q)?.section&&<small>{all.find(v=>v.key===r.key&&v.quote===q)?.section} · </small>}{q}</blockquote>)}</div>)}
 </details>}
 {!!turn.skipped&&<small>已略过 {turn.skipped} 条未通过引文检查的内容</small>}
 <div className="turnActions" role="group" aria-label="回答操作">
 <button onClick={async()=>{try{await navigator.clipboard.writeText(answerText(turn));setNotice('已复制回答和引文')}catch{setNotice('复制失败，请选择文字复制')}}}>复制</button>
 {turn===room.turns.at(-1)&&!room.test&&<button disabled={room.busy||!!retry||!ready} onClick={()=>{room.retry=turn;refresh()}}>重新生成</button>}
 <button disabled={testing||shelf.loading||!!room.draft.trim()} title={room.draft.trim()?'请先处理输入框中的草稿':'填入原问题，编辑后手动发送'} onClick={()=>reuseQuestion(turn.question)}>编辑问题</button>
 <button title={'编辑为笔记 · '+path.at(-1)} onClick={()=>note(turn)}>编辑为笔记</button></div>
 {memory.enabled&&<ProposeMemory question={turn.question}/>}</article>)}
 {room.test?.rows.some((r:any)=>r.missing)&&<aside aria-label="未完成的测试题">
 <strong>未完成的测试题</strong>
 {room.test.rows.map((r:any,i:number)=>r.missing&&<p key={i}>第 {i+1} 问 · {r.q}<br/>{r.issue}</p>)}
 </aside>}
 {room.pending&&<article><h3 style={{whiteSpace:'pre-wrap'}}>{room.pending}</h3>
 {room.trace&&<small>{atlasLocale.status(room.trace)}</small>}
 {room.busy&&<><div role="status">{room.preview?'生成中 · 引文待核对':atlasLocale.status(room.stage)+'…'}</div>
 <AnswerBody text={room.preview||""}/></>}
 </article>}
 <output role="status">{atlasLocale.status(room.error||reason)}</output>
 </section>
 <footer>
 {room.test&&<div>
 <details><summary>自动测试 {room.test.rows.length}/{assistantChecks.length} · {testing?'运行中':room.test.rows.length===assistantChecks.length?'已结束':'已停止'} · {room.test.rows.filter((r:any)=>r.issue).length} 项需核对</summary>
 <div style={{maxHeight:'22vh',overflow:'auto'}}><small>仅检查流程与关键字，内容正确性需人工判断。{room.digest?'已触发压缩':'尚未触发压缩'}</small>
 {room.test.rows.map((r:any,i:number)=><div key={i}>{i+1}. {r.q} · {r.issue||(r.insufficient?'未找到直接证据':'已回答')}</div>)}</div></details>
 {room.test.running&&<button onClick={()=>{room.test.running=false;room.draft='';refresh()}}>停止后续提问</button>}</div>}
 {!testing&&!room.busy&&<button className="agentToggle" role="switch" type="button" aria-checked={route==='web'} disabled={assistantRoute(room.draft,true)!=='web'} onClick={()=>{room.web=route!=='web';room.error='';refresh()}}>
 <span aria-hidden="true"/>本次联网 <small>{route==='web'?'学术检索发送主题词 · DeepSeek 网页搜索发送前 240 字，另计费':route==='fresh'?'需要联网核实最新信息':agent?'自动判断 · 模型或本地文献':route==='general'?'模型知识':'本地文献'}</small></button>}
 {route!=='web'&&memory.enabled&&room.draft.trim()&&matchMemories(room.draft,memory).length>0&&<small>本次将按需参考相关记忆 · 输入“不参考记忆”可跳过</small>}
 <details hidden={testing} className="researchOptions">
 <summary>检索设置 · {agent?(online?(fullText?'智能检索 · 按需补摘要及公开正文':'智能检索 · 按需补摘要'):'智能检索 · 仅本地资料'):'快速问答'}</summary>
 {window.atlasChatLog&&<small>会话自动保存至 Atlas-Chat-Logs（本机明文）</small>}
 {window.atlasDev&&<>
 <button type="button" disabled={testing||room.busy||shelf.loading||!ready||!records.length} onClick={()=>{
  const next=newConversation()
  next.test={running:true,rows:[]}
  next.draft=assistantChecks[0]
  selectRoom(next)
 }}>一键测试 · {assistantChecks.length} 问</button>
 <small>新建独立会话，使用当前模型、文献范围及联网搜索，会消耗 API 额度。关闭助手停止后续提问。</small></>}

 <button className="agentToggle" type="button" role="switch" aria-checked={agent}
  disabled={room.busy} onClick={()=>setAgent(!agent)}>
  <span aria-hidden="true"/>智能检索 <small>问答最多 5 次调用</small>
 </button>
 {agent&&<button className="agentToggle" type="button" role="switch" aria-checked={online} disabled={room.busy} onClick={()=>setOnline(!online)}>
 <span aria-hidden="true"/>按需补摘要 <small>仅向 Crossref / OpenAlex 发送 DOI · 每轮最多 4 篇</small></button>}
 {agent&&<button className="agentToggle" type="button" role="switch" aria-checked={fullText} disabled={room.busy} onClick={()=>setFullText(!fullText)}>
 <span aria-hidden="true"/>按需阅读正文 <small>本机 PDF、Zotero 及已缓存正文，联网时查询 arXiv / Europe PMC。节选发送给模型</small></button>}
 </details>
 {route==='local'&&room.draft.trim()&&!!sources.length&&<details><summary>初选资料 · {sources.length} 篇</summary>
 {sources.map((x:any)=><button className="reference" key={x.key} onClick={()=>showPaper(paperFor(x))}>{x.abstract?'摘要':'仅书目'} · {x.title}</button>)}</details>}
 <textarea ref={input} aria-label="研究问题" disabled={testing||shelf.loading} maxLength={2000} rows={2} value={room.draft} onChange={e=>draft(e.target.value)} placeholder={room.busy?'可先写下一条，回复结束后手动发送':'Enter 发送 · Ctrl + Enter 换行 · ↑ ↓ 查看历史'} onKeyDown={e=>{
  if(e.nativeEvent.isComposing||e.keyCode===229)return
  if(e.key==='Enter'){
   e.preventDefault()
   if(!e.ctrlKey){if(!room.busy)ask();return}
   const el=e.currentTarget
   if(el.value.length-el.selectionEnd+el.selectionStart<2000){
    el.setRangeText('\n',el.selectionStart,el.selectionEnd,'end')
    draft(el.value)
   }
  }else if((e.key==='ArrowUp'||e.key==='ArrowDown')&&recallAssistantInput(room,e.key)){
   e.preventDefault();refresh()
  }
 }}/>
 <div className="chatMeter"><small title="仅估算会话历史，模型上下文还包含本轮材料与提示词">历史上下文 ≈ {percent}%{percent>=100?' · 下轮压缩':''}</small>
 {notice&&<button onClick={()=>setNotice('')}>{notice} ×</button>}
 {room.busy&&<button disabled={room.controller?.signal.aborted} onClick={()=>{if(room.test)room.test.running=false;room.controller?.abort();room.stage="正在停止";refresh()}}>停止生成</button>}</div>
 {shelf.logError&&<small role="alert">{shelf.logError}</small>}
 {shelf.error&&<small role="alert">{shelf.error}</small>}
 {room.digest&&<details><summary>已压缩早期 {room.digest.count} 轮 · {room.digest.fallback?'含本地节选':'查看摘要'}</summary><small style={{display:'block',maxHeight:'12vh',overflow:'auto'}}>{room.digest.text}</small></details>}
 <div className="row"><details className="sendScope"><summary>发送至 {state.bound||'未配置'} · 查看范围</summary><small>{route==='web'||route==='fresh'?('问题、会话上下文及检索片段'+(topic?' · 主题 '+topic:'')):!agent&&route==='general'?'问题及会话上下文':'范围、问题、会话上下文、'+(agent?"相关方向定义、最多 48 篇候选标题、方向、路线与关联问题标题、18 篇书目、摘要节选及已缓存的分析"+(fullText?"、最多 2 篇正文节选":"")+(online&&fullText?"，必要时额外发送 1 篇公开正文节选":""):"最多 6 篇书目和摘要节选")}</small></details>
 <button className="primary" disabled={testing||!!reason||room.busy||!room.draft.trim()} onClick={ask}>{room.busy?'分析中…':'发送'}</button></div></footer></>
}

// Keep TeX out of Markdown emphasis, tables and code. Only trusted KaTeX output
// is inserted after sanitizing the model's Markdown.
function assistantMarkup(text:string){
 const formulas:string[]=[]
 const parser=new marked.Marked({breaks:true,extensions:[{
  name:'atlasMath',level:'inline',
  start(src:string){return src.search(/\$|\\[[(]/)},
  tokenizer(src:string){
   const m=/^(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\((.+?)\\\)|\$([^\n$]+?)\$)/.exec(src)
   if(m)return {type:'atlasMath',raw:m[0]}
  },
  renderer(token:any){return '<span>'+('ATLASFORMULA'+(formulas.push(token.raw)-1))+'</span>'}
 }],renderer:{html(){return ''},image({text}:any){return text},link({tokens}:any){return this.parser.parseInline(tokens)}}})
 const fragment=DOMPurify.sanitize(parser.parse(text),{RETURN_DOM_FRAGMENT:true,ALLOWED_TAGS:['span','p','b','i','em','strong','code','pre','br','blockquote','ul','ol','li','hr','h1','h2','h3','h4','h5','h6','del','table','thead','tbody','tr','td','th'],ALLOWED_ATTR:['align','start'],ALLOW_DATA_ATTR:false})
 for(const el of fragment.querySelectorAll('span')){
  const raw=formulas[Number(el.textContent.slice(12))]
  if(!raw)continue
  const display=raw.startsWith('$$')||raw.startsWith('\\[')
  const n=raw.startsWith('$')&&!display?1:2
  el.dataset.tex=raw
  el.className=display?'atlasEquation':'atlasInlineMath'
  try{katex.render(raw.slice(n,-n),el,{displayMode:display,trust:false,throwOnError:true,maxSize:10,maxExpand:500,strict:'error'})}
  catch{el.textContent=raw}
 }
 const box=document.createElement('div')
 box.append(fragment)
 return box.innerHTML
}
const AnswerBody=React.memo(function AnswerBody({text}:{text:string}){
 try{return <div className="atlasMarkdown" dangerouslySetInnerHTML={{__html:assistantMarkup(text)}}/>}
 catch{return <div style={{whiteSpace:'pre-wrap'}}>{text}</div>}
})
function answerText(turn:any){
 return turn.items.map((item:any)=>[item.heading?'### '+item.heading:'',item.text,
  ...(item.refs||[item]).filter((r:any)=>r.title).map((r:any)=>'> '+[r.title,r.url,r.quote].filter(Boolean).join(' · '))].filter(Boolean).join('\n\n')).join('\n\n')
}
function copyAssistantMath(event:React.ClipboardEvent){
 const selection=window.getSelection()
 if(!selection?.rangeCount||selection.isCollapsed)return
 const fragment=selection.getRangeAt(0).cloneContents()
 if(!fragment.querySelector('[data-tex]'))return
 fragment.querySelectorAll('[data-tex]').forEach(el=>el.replaceWith(el.getAttribute('data-tex')||''))
 fragment.querySelectorAll('p,h4,blockquote,br,article').forEach(el=>el.after('\n'))
 event.clipboardData.setData('text/plain',fragment.textContent||'')
 event.preventDefault()
}

function newConversation(data:any={}){
 const turns=data.turns||[]
 return {id:data.id||crypto.randomUUID(),name:data.name||"",turns,test:data.test,digest:data.digest,visible:30,
  inputs:turns.map((t:any)=>t.question),draft:'',busy:false,error:''}
}
// Never persist credentials, UI callbacks, pending requests or drafts.
async function loadConversations(key:string,shelf:any){
 try{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const open=indexedDB.open('atlas-assistant-history',1)
   open.onupgradeneeded=()=>open.result.createObjectStore('chats')
   open.onerror=()=>reject(open.error)
   open.onsuccess=()=>resolve(open.result)
  })
  const get=(id:string)=>new Promise<any>((resolve,reject)=>{
   const r=db.transaction('chats').objectStore('chats').get(id)
   r.onsuccess=()=>resolve(r.result)
   r.onerror=()=>reject(r.error)
  })
  const ids=await get(key)
  if(ids?.length){
   const rows=await Promise.all(ids.map(get))
   shelf.list=rows.map((row,i)=>newConversation(row||{id:ids[i]}))
  }
  shelf.db=db
 }catch{shelf.error='历史会话存储不可用，本次仅在内存中保留。'}
 finally{shelf.loading=false;shelf.refresh?.()}
}
function saveConversations(key:string,shelf:any,remove?:string,room?:any){
 if(typeof window!=='undefined'&&window.atlasChatLog&&(remove||room)){
  send('chat-log',JSON.stringify(remove?[remove,null]:[room.id,assistantLog(room)])).catch(()=>{
   shelf.logError='会话文件写入失败，请检查日志目录。';shelf.refresh?.()
  })
 }
 if(!shelf.db)return
 const failed=()=>{shelf.error='会话保存失败，请检查本机可用空间。';shelf.refresh?.()}
 let tx
 try{
  tx=shelf.db.transaction('chats','readwrite')
  tx.onabort=failed
  tx.oncomplete=()=>{if(shelf.error){shelf.error='';shelf.refresh?.()}}
  const store=tx.objectStore('chats')
  if(room)store.put({id:room.id,name:room.name,turns:room.turns,test:room.test?{rows:room.test.rows,running:false}:undefined,digest:room.digest},room.id)
  if(remove)store.delete(remove)
  store.put(shelf.list.map((v:any)=>v.id),key)
 }catch{tx?.abort();failed()}
}
