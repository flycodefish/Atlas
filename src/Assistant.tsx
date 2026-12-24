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
function Assistant({context,dialog,g,nested,dismiss}:any){
 const state:any=s
 const path=context?.path||g?.index.root||state.path
 const library=state.papers.filter((p:any)=>p.rank!=='候选')
 const local=g?g.index.items:library.filter((p:any)=>p.paths.some((a:string[])=>under(a,path)))
 const scopes=[
  ...(context?[context]:[]),
  {name:'当前方向'+(g?.until||g?.since?' · '+timeScope(g):''),papers:local},
  {name:'全部已收录文献',papers:library}
 ]
 const [index,setIndex]=React.useState(!context&&!local.length&&library.length?1:0)
 const scope=scopes[index]
 const label=scope.name==='全部已收录文献'?scope.name:scope.name+' · '+path.join(' › ')
 const key=JSON.stringify([state.bound,state.model,label,index===0&&context?context.papers.map(workId):null])
 if(!assistantRooms.has(key))assistantRooms.set(key,{turns:[],draft:'',busy:false,error:''})
 const room=assistantRooms.get(key)
 if(assistantRooms.size>32)for(const [k,v] of assistantRooms){if(k!==key&&!v.busy&&!v.draft){assistantRooms.delete(k);break}}
 const [,refresh]=React.useReducer((i:number)=>i+1,0)
 React.useLayoutEffect(()=>{room.refresh=refresh;return ()=>{if(room.refresh===refresh)room.refresh=null}},[room])
 const last=room.turns.at(-1)
 const sources=React.useMemo(()=>assistantSources(scope.papers,room.draft,last?.items.map((x:any)=>x.key)),[room,room.draft,last])
 const ready=state.enabled&&state.model&&state.bound
 const reason=!ready?'请先在设置中保存并启用模型。':!sources.length?'当前范围没有可用论文，请切换范围或先导入文献。':''
 function draft(v:string){room.draft=v;room.error='';refresh()}
 async function ask(){
  const question=room.draft.trim()
  if(!question||room.busy||reason)return
  room.busy=true;room.error='';refresh()
  try{
   if(endpoint()!==state.bound)throw Error('模型地址已变化，请先保存设置。')
   const raw=await chat(assistantPrompt(label,question,room.turns,sources),'对照 '+sources.length+' 篇本地文献')
   room.turns.push({question,...readAssistant(raw,sources)})
   if(room.turns.length>12)room.turns.shift()
   room.draft=''
  }catch(e){room.error=String(e)}
  finally{room.busy=false;room.refresh?.()}
 }
 const byId=React.useMemo(()=>new Map(state.papers.map((p:any)=>[workId(p),p])),[state.papers])
 const paperFor=(x:any)=>byId.get(x.key)
 function note(turn:any){
  ensureIds(state)
  const refs=Array.from(new Set<string>(turn.items.map(paperFor).filter((p:any)=>p&&p.rank!=='候选').map((p:any)=>p._id)))
  const body='AI 问答 · '+state.model+'\n'+turn.question+'\n\n'+turn.items.map((x:any)=>x.text+'\n《'+x.title+'》 “'+x.quote+'”').join('\n\n')
  openNotebook(g,path,{id:'',kind:'研究笔记',title:turn.question.slice(0,160),body,stage:'',next:'',created:'',updated:'',refs})
 }
 function visit(page:string){
  dialog.close()
  if(tab!==page){tab=page;render()}
 }
 const log=React.useRef<HTMLDivElement>(null)
 React.useLayoutEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[room,room.turns.length,room.busy,room.error])
 return <><header><strong>✦　AI 科研助手</strong><span className="space"/>
 <button disabled={room.busy} onClick={()=>{room.turns=[];draft('')}}>清空对话</button>
 <button aria-label="关闭助手" onClick={dismiss}>×</button></header>
 <section ref={log}>
 <div className="eyebrow">{tab}　 /　 本地文献问答</div>
 <h2>{path.at(-1)}</h2>
 <select aria-label="文献范围" value={index} onChange={e=>setIndex(Number(e.target.value))}>
 {scopes.map((opt:any,i:number)=><option key={i} value={i}>{opt.name} · {opt.papers.length} 篇</option>)}</select>
 {!nested&&<details open={!room.turns.length}><summary>常用功能</summary>
 <button onClick={()=>visit('导入')}>归类与问题审核 ↗</button>
 <button onClick={()=>{visit('探索');openCross(scene)}}>交叉探索与摘要分析 ↗</button>
 <button onClick={()=>visit('今日')}>科研简报 ↗</button>
 <button onClick={()=>visit('设置')}>模型设置 ↗</button></details>}
 {!room.turns.length&&<><h3>想了解什么？</h3>
 {['现有方法解决了哪些问题？','对比这些工作的假设和局限。','还有哪些值得验证的研究问题？'].map(v=><button key={v} disabled={room.busy} onClick={()=>draft(v)}>{v}</button>)}
 <p>按标题、作者和摘要关键词匹配，优先参考上一轮来源。助手会核对引文是否出现在本轮资料中，观点仍需判断。每个范围最多保留最近 12 轮，退出应用后清除。</p></>}
 {room.turns.map((turn:any,i:number)=><article key={i}>
 <h3>{turn.question}</h3>
 {turn.items.map((x:any,j:number)=><div key={j}><p>{x.text}</p>
 <blockquote>{x.quote}</blockquote>
 <button className="reference" disabled={!paperFor(x)} onClick={()=>showPaper(paperFor(x))}>{x.year||''} {x.title} ↗</button></div>)}
 {!!turn.skipped&&<small>已略过 {turn.skipped} 条未通过引文检查的内容</small>}
 <button onClick={()=>note(turn)}>编辑为笔记 · {path.at(-1)}</button></article>)}
 <output role="status">{room.error||reason||(room.busy?'正在核对资料，关闭侧栏后仍会继续…':'')}</output>
 </section>
 <footer><details><summary>本轮资料 · {sources.length} 篇</summary>
 {sources.map((x:any)=><button className="reference" key={x.key} onClick={()=>showPaper(paperFor(x))}>{x.abstract?'摘要':'仅书目'} · {x.title}</button>)}</details>
 <textarea aria-label="研究问题" maxLength={2000} rows={2} disabled={room.busy} value={room.draft} onChange={e=>draft(e.target.value)} placeholder="输入问题或继续追问…　Ctrl + Enter 发送" onKeyDown={e=>{if(e.ctrlKey&&e.key==='Enter')ask()}}/>
 <div className="row"><small>发送至 {state.bound||'未配置'} · 范围、问题、近 3 轮对话及最多 6 篇书目和摘要节选</small>
 <button className="primary" disabled={!!reason||room.busy||!room.draft.trim()} onClick={ask}>{room.busy?'分析中…':'发送'}</button></div></footer></>
}
