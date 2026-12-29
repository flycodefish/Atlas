let newsTimer=0,newsRunning=false,newsError=''
let newsData:any={items:[],status:[]}
let newsLoading=false
let newsQueue=Promise.resolve()
function commitNews(build:()=>any){
 const pending=newsQueue.then(async()=>{
  let next=build()
  if(next.items===newsData.items&&newsBytes(next)>newsCacheLimit)next=pruneStories(next,Date.now())
  await saveNewsCache(next)
  newsData=next
 })
 newsQueue=pending.catch(()=>{})
 return pending
}
function retained(data:any,now=Date.now()){
 const important=new Set<string>()
 for(const {item,score} of rankEvents(s,newsEvents(data.items),queries)){
  if(score>=5||item.count>=2||resetSignal(item))for(const r of item.reports||[item])important.add(r.url)
 }
 return pruneStories(data,now,important)
}
async function startNews(){
 if(newsTimer||newsLoading)return
 newsLoading=true
 try{
  const data=await loadNewsCache()
  if(data&&Array.isArray(data.items)){
   if(data.config)data.config={...newsSettings(data.config.query,data.config.urls.join('\n'),data.config.hours,data.config.industry,data.config.social,data.config.search),autoAI:data.config.autoAI,pushTime:data.config.pushTime}
   data.items=mergeNews([],data.items)
   newsData=retained(data)
   await saveNewsCache(newsData)
   if(typeof indexedDB!=='undefined')localStorage.removeItem(newsKey)
  }
 }catch{newsError='本机新闻缓存加载失败，请重启后重试。';watchPaint();return}
 newsLoading=false
 watchPaint()
 const tick=()=>{
  const now=Date.now(),cfg=newsData.config
  if(s.step<5||newsRunning||newsWriting)return
  if(newsData.items.some(i=>i.keepUntil<=now)){
   commitNews(()=>retained(newsData,now)).then(newsChanged,()=>notify('新闻缓存清理失败'))
   return
  }
  if(!cfg)return
  if(searchPlan(cfg,newsData,false,now).length||fastFeedDue(newsData,now)||ordinaryDue(newsData,now)||socialDue(newsData,now).length)refreshNews(cfg,false)
 }
 newsTimer=window.setInterval(tick,60000)
 setTimeout(tick,8000)
}
async function refreshNews(config:any,manual=true){
 if(newsRunning||newsWriting)return
 const now=Date.now()
 const scheduled=pushDue({...newsData,config},now)
 const allowAI=manual||ordinaryDue(newsData,Date.now())
 newsRunning=true;newsError='';watchPaint()
 try{
  const fresh=await refreshSources(config,newsData,manual)
  let pushed=0
  await commitNews(()=>{
   const next=retained({...fresh,pins:newsData.pins||[],ai:newsData.ai,comparisons:newsData.comparisons,traces:newsData.traces,reads:newsData.reads||[]},now)
   next.daily=newsData.daily
   next.retryDaily=newsData.retryDaily
   if(scheduled){
    const ok=next.reports?.some(r=>!r.error&&!socialItem({sources:[r.name]})&&(!r.at||r.at===next.attempt))
    if(ok){
     next.daily=dailySelection(rankEvents(s,newsEvents(next.items),queries),{...newsData,config},now,s.mode)
     next.retryDaily=0
     pushed=next.daily.urls.length
    }else next.retryDaily=now+1800000
   }
   const signal=recentReset(next.items)
   if(signal&&!newsData.items.some(i=>i.url===signal.url))notify(resetSignal(signal)+' · '+signal.sources[0]+' · 在今日查看')
   return next
  })
  globalThis.recordActivity?.('新闻',manual?'手动刷新新闻':'自动刷新新闻')
  if(pushed)notify('每日推荐已更新 · '+pushed+' 条未读新闻，前往「今日」查看')
 }catch(e){newsError='新闻更新或本地保存失败 · '+String(e)}
 finally{newsRunning=false;newsChanged()}
 if(allowAI&&!newsError&&config.autoAI&&newsData.updated===newsData.attempt){
  const ranked=recommendedNews(readingRank(rankEvents(s,newsEvents(newsData.items),queries),newsData.reads),Date.now(),s.mode)
  const pending=ranked.filter(r=>!r.seen&&!eventReading(newsData,r.item))
  const batch=scheduled&&newsData.daily?.slot===pushSlot(config.pushTime,now)
   ?newsData.daily.urls.map(url=>pending.find(r=>r.item.url===url)?.item).filter(Boolean).slice(0,3)
   :newsBatch(pending,newsData.ai)
  for(const item of batch){
   if(newsData.config!==config||newsRunning||newsWriting||config.autoAI!==newsModelID())break
   if(!await writeNews(item))break
  }
 }
}
let newsWriting='',newsProblem=''
function newsModelID(){
 const state:any=s
 return state.enabled&&state.bound&&state.model?.trim()?contentKey(JSON.stringify([state.bound,state.model])):''
}
function newsChanged(){
 window.dispatchEvent(new Event('atlas-news-ai'))
 watchPaint()
}
async function writeNews(item:any){
 if(newsWriting||newsRunning||!newsReadable(item))return false
 const state:any=s,key=newsStamp(item),model=state.model?.trim()
 newsWriting=key;newsProblem='';newsChanged()
 try{
  if(!newsModelID()||endpoint()!==state.bound)throw Error('请先在设置中连接并保存 AI 模型')
  const result=await modelResponse(state.bound,'chat',JSON.stringify({model,stream:false,messages:[{role:'user',content:newsPrompt(item)}]}),true)
  const entry=parseNewsAI(result.choices?.[0]?.message?.content,item)
  if(![...newsData.items,...newsData.pins||[]].some(i=>newsStamp(i)===key))throw Error('新闻来源已变化，请重新打开')
  await commitNews(()=>({...newsData,ai:{...newsData.ai,[key]:{...entry,model}}}))
  return true
 }catch(e){newsProblem=String(e.message||e).slice(0,180);return false}
 finally{newsWriting='';newsChanged()}
}
function newsDate(t:number){return t?new Date(t).toISOString().slice(0,10):'日期待核实'}
function newsDetail(item:any){
 const opener=document.activeElement as HTMLElement
 const x=window.scrollX,y=window.scrollY
 const d=researchDialog('新闻详情','matchDetail newsDetail',dialog=><NewsStory item={item} d={dialog}/>)
 if(!socialItem(item)){
  try{
   commitNews(()=>({...newsData,reads:recordOpening(item,newsData)})).catch(()=>notify('本机阅读记录保存失败'))
  }catch{notify('本机阅读记录保存失败')}
 }
 const outside=e=>{
  const rect=d.getBoundingClientRect()
  return e.target===d&&(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)
 }
 let pressedOutside=false
 d.onpointerdown=e=>{pressedOutside=outside(e)}
 d.onclick=e=>{if(pressedOutside&&outside(e))dismissStory(d)}
 d.oncancel=e=>{e.preventDefault();dismissStory(d)}
 d.addEventListener('close',()=>{
  if(document.querySelector('.newsDetail[open]'))return
  if(opener?.isConnected)opener.focus({preventScroll:true})
  window.scrollTo({left:x,top:y,behavior:'instant'})
 },{once:true})
}
function dismissStory(d:HTMLDialogElement){
 if(!d.open||d.classList.contains('leaving'))return
 d.classList.add('leaving')
 const finish=()=>{if(d.open)d.close()}
 const exit=d.getAnimations().find(a=>a.animationName==='storyOut')
 if(exit)exit.finished.then(finish,finish)
 else finish()
}
function NewsStory({item:source,d}:any){
 const item=source.primary||source
 const [related]=React.useState(()=>previousStories(source,newsData.reads).slice(0,3))
 const state:any=s
 const paths=state.topics.length?state.topics:[state.path]
 const [,redraw]=React.useReducer(n=>n+1,0)
 React.useEffect(()=>{window.addEventListener('atlas-news-ai',redraw);return ()=>window.removeEventListener('atlas-news-ai',redraw)},[])
 const key=newsStamp(item),ai=newsData.ai?.[key]
 const hits=rankEvents(state,[source],queries)[0].hits
 const [target,choose]=React.useState(0)
 const [saving,lock]=React.useState(false)
 const [chat,showChat]=React.useState(false)
 const [selection,setSelection]=React.useState('')
 const [picked,pickText]=React.useState('')
 const [asking,setAsking]=React.useState(false)
 const launch=React.useRef<HTMLButtonElement>(null)
 function capture(e){
  const range=window.getSelection()
  const inside=range?.rangeCount&&!range.isCollapsed&&e.currentTarget.contains(range.getRangeAt(0).commonAncestorContainer)
  pickText(inside?range.toString().trim().slice(0,600):'')
 }
 function openChat(){
  if(picked&&!asking){setSelection(picked);pickText('');window.getSelection()?.removeAllRanges()}
  showChat(true)
 }
 function hideChat(){
  showChat(false)
  requestAnimationFrame(()=>launch.current?.focus({preventScroll:true}))
 }
 const row={title:item.title,authors:item.authors,doi:item.doi,year:item.date?new Date(item.date).getUTCFullYear():undefined}
 const known=academicNews(item)&&matchIncoming(state.papers,row)
 async function add(){
  lock(true)
  try{
   const existing=matchIncoming(state.papers,row)
   if(existing)return notify(existing.rank==='候选'?'已在待审核列表中':'已收录到文献库')
   if(state.blocked.includes(titleKey(row))||row.doi&&state.blocked.includes(row.doi))throw Error('该论文已被屏蔽')
   const next=structuredClone(state)
   if(stagePaper(next,{...row,source:item.sources.join(' / '),abstract:item.summary,abstractSource:item.summarySource,url:item.url},paths[target])!=='added')return notify('未重复添加，请检查文献库和排除记录')
   await persistLibrary(next,['新闻','论文加入待审核']);literatureTab='待审核';reviewQuery='';pageOffsets.delete('候选');notify('已加入文献 → 待审核，确认收录后进入地图');d.close()
  }catch(e){notify(String(e))}finally{lock(false)}
 }
 return <><header><b>Atlas　/　今日</b><span className="space"/>
 {!window.__TAURI__&&<button onClick={()=>send('news-open',item.url).catch(()=>{})}>查看原文 ↗</button>}
 <button onClick={()=>navigator.clipboard.writeText(item.url).then(()=>notify('已复制链接'),()=>notify('请手动复制链接'))}>复制链接</button>

 <button aria-pressed={isPinned(newsData,source)} disabled={saving} onClick={async()=>{
  lock(true)
  try{
   await commitNews(()=>pruneStories(togglePin(newsData,source),Date.now()))
   newsChanged()
  }catch{notify('收藏更新失败，请检查本机空间')}
  finally{lock(false)}
 }}>{isPinned(newsData,source)?'★ 已收藏':'☆ 收藏'}</button>
 <button className="storyClose" aria-label="关闭新闻详情" title="关闭 · Esc" onClick={()=>dismissStory(d)}>×</button></header>
 <div className={'storyLayout'+(chat?' chatting':'')}>
 <section className="storyBody" onClick={e=>{
  if(chat&&e.target===e.currentTarget&&window.getSelection()?.isCollapsed)hideChat()
 }} onMouseUp={capture} onKeyUp={capture}><small className="storyByline">{item.sources.join(' · ')}　{socialItem(item)&&item.date?new Date(item.date).toLocaleString():newsDate(item.date)}</small><h2>{newsHeadline(newsData,item)}</h2>
 {ai?.headline&&<small>✦ AI 编辑　原题 · {item.title}</small>}
 <NewsTopics story={source}/>
 {!!item.authors.length&&<p className="storyAuthors">{typeof AuthorLinks==="function"?<AuthorLinks paper={item}/>:item.authors.join(' · ')}</p>}
 {socialItem(item)&&<p><small>{resetSignal(item)}　{item.sources.includes('GPT Resets')?'第三方追踪记录':'通过 Teapawt 转发，建议核对 X 原帖'}，不代表个人额度已恢复。</small></p>}
 {!ai&&<> <h3>{item.excerpt?'原文节选':'来源摘要'} · {item.summarySource}</h3><p className="sourceCopy">{item.summary||'来源未提供摘要，请查看原文。'}</p>
</>}
 <div className="newsInsight">
 {ai&&<h3>✦ AI 解读</h3>}
 {ai&&<><p className="storyLead">{ai.summary}</p><details><summary>核对来源引句</summary><blockquote>{ai.quote}</blockquote></details>
 {ai.primer&&<details open={!related.length}><summary>概念背景 · AI</summary><p>{ai.primer}</p></details>}
 {ai.mechanism&&ai.mechanismQuote&&item.summary.includes(ai.mechanismQuote)&&<>
 <h3>技术原理</h3><p>{ai.mechanism}</p>
 {ai.mechanismQuote!==ai.quote&&<details><summary>核对技术依据</summary><blockquote>{ai.mechanismQuote}</blockquote></details>}</>}
 {ai.inference&&<p><b>AI 推测</b>　{ai.inference}</p>}<small>{ai.model} · 引句已匹配原文，解读仅供参考</small></>}
 {newsWriting===key&&<div className="newsPulse"/>}
 {newsReadable(item)?<><p><small>仅发送本条标题与来源摘要或原文节选。个人匹配在本机完成。</small></p>
 <button disabled={!!newsWriting||newsRunning} onClick={()=>writeNews(item)}>{newsWriting===key?'正在解读…':ai?'重新生成':'生成 AI 解读'}</button></>:<p>来源摘要不足，暂不生成。</p>}
 {newsProblem&&<p role="alert">{newsProblem}</p>}</div>
 {!!related.length&&<div className="storyTrail"><h3>此前看过的相关报道</h3>
 {related.map(r=><details key={r.url}><summary>{newsDate(r.date)}　{r.title}</summary>
 <small>{r.topics.join(' · ')}　浏览于 {new Date(r.at).toLocaleDateString()}</small>
 <p>{r.summary}</p>
 {!window.__TAURI__&&newsLink(r.url)&&<button onClick={()=>send('news-open',r.url).catch(()=>{})}>查看原文 ↗</button>}
 <button onClick={()=>navigator.clipboard.writeText(r.url).then(()=>notify('原文链接已复制'),()=>notify('复制失败'))}>复制原文链接</button></details>)}
 </div>}
 {ai&&<details className="originalCopy"><summary>查看{item.excerpt?'原文节选':'来源摘要'} · {item.summarySource}</summary>
 <p className="sourceCopy">{item.summary}</p></details>}
 {!academicNews(item)&&<EventReadout item={item}/>}
 {hits.length>0&&<details><summary>与你的研究 · {hits.length} 项匹配</summary>
 {hits.slice(0,4).map(h=><p key={h.group+h.label}>{h.group} · {h.label}<br/><small>{h.words?(h.via||'标题或摘要')+' 命中「'+h.words.join('、')+'」':'与已记录的论文 DOI 一致'}</small></p>)}</details>}
 {item.fetchWarning&&<small>正文读取失败，保留搜索摘要 · {item.fetchWarning}</small>}
 <small className="sourceAddress">{item.url}</small>
 {known?<p>{known.rank==='候选'?'已在待审核列表中':'已收录 · '+known.rank}</p>:academicNews(item)&&<>
 <label>收录方向<select value={target} onChange={e=>choose(+e.target.value)}>{paths.map((p,i)=><option key={i} value={i}>{p.join(' › ')}</option>)}</select></label>
 <button className="primary" disabled={saving} onClick={add}>加入待审核</button></>}</section>
 {(!chat||picked&&!asking)&&<button ref={launch} className="storyAsk primary" onMouseDown={e=>e.preventDefault()} onClick={openChat}>{picked&&!asking?'✦ 问这段文字':asking?'✦ 回答中…':'✦ 问 AI'}</button>}
 <StoryChat item={item} open={chat} hide={hideChat} selection={selection} setSelection={setSelection} busy={asking} wait={setAsking}/>
 </div></>
}
function NewsFeed(){
 if(newsLoading)return <p>{newsError||'正在读取本机新闻…'}</p>
 return <CachedNewsFeed/>
}
function CachedNewsFeed(){
 const state:any=s,config=newsData.config,items=newsData.items
 const [channel,chooseChannel]=React.useState('今日精选')
 const [topic,focusTopic]=React.useState('')
 const watch=watchRows(state)
 const watchCount=watch.filter(({x})=>x.unread).length
 const following=channel==='我的关注'
 const activeTopic=following&&state.newsTopics?.includes(topic)?topic:''
 const [filter,pick]=React.useState('全部')
 const [requested,setPage]=React.useState(1)
 const stream=React.useRef(null)
 const [query,edit]=React.useState(config?.query??state.topics.map(p=>queries.get(p.at(-1))||p.at(-1))[0]??'')
 const [channels,setChannels]=React.useState(config?.industry??(config?[]:['openai','deepmind','openai-status','hf','qbit']))
 const [social,setSocial]=React.useState(!!config?.social)
 const [priority,setPriority]=React.useState(config?.social?.priority.join(' ')??'@thsottiaux @OpenAIDevs')
 const [regular,setRegular]=React.useState(config?.social?.regular.join(' ')??'@karpathy')
 const [resets,setResets]=React.useState(config?.social?.resets??true)
 const [poll,setPoll]=React.useState(config?.social?.auto??true)
 const signal=recentReset(items)
 const failedSocial=(newsData.reports||[]).filter(r=>r.error&&socialItem({sources:[r.name]}))
 const [rss,feeds]=React.useState(config?.urls.join('\n')||'')
 const [daily,setDaily]=React.useState(!!config?.pushTime)
 const [time,setTime]=React.useState(config?.pushTime||'08:00')
 const [mode,setMode]=React.useState(config?.search?.mode||'free')
 const [budget,setBudget]=React.useState(String(config?.search?.budget??0.5))
 const [crawl,setCrawl]=React.useState(config?.search?.auto??true)
 const [hours,frequency]=React.useState(config?.hours||0)
 const [open,toggle]=React.useState(!config&&!items.length&&!newsData.pins?.length)
 const [personal,sort]=React.useState(true)
 const [automatic,auto]=React.useState(!!config?.autoAI&&config.autoAI===newsModelID())
 const favorites=channel==='我的收藏'
 const events=newsEvents(favorites?newsData.pins||[]:items)
 const ranked=rankEvents(state,events.filter(i=>filter==='全部'||i.sources.includes(filter)),queries).filter(v=>(favorites||inChannel(v,channel))&&(!activeTopic||v.hits.some(h=>h.group==='主题'&&h.label===activeTopic)))
 const picks=[...new Set((config?.pushTime?newsData.daily?.urls||[]:[]).map(url=>events.find(i=>i.url===url||i.reports?.some(r=>r.url===url))).filter(Boolean))]
 const now=Date.now()
 const preferred=personal&&channel!=='X 动态'?recommendedNews(readingRank(ranked,newsData.reads,now),now,state.mode):ranked
 const list=personal?(channel==='今日精选'&&filter==='全部'?blendNews(preferred,state.mode,now):preferred):ranked.slice().sort((a,b)=>b.item.date-a.item.date)
 const {page,total,start,end,rows}=newsPage(list,requested)
 React.useEffect(()=>{if(page!==requested)setPage(page)},[page,requested])
 function turn(n:number){
  setPage(n)
  requestAnimationFrame(()=>{
   const el=stream.current
   el?.focus({preventScroll:true})
   el?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  })
 }
 async function run(){
  try{
   if(mode==='free'&&(config?.social||config?.search)&&!social&&!query.trim()&&!rss.trim()&&!channels.length){
    await commitNews(()=>pruneStories({items:[],status:[],pins:newsData.pins,ai:newsData.ai,traces:newsData.traces,comparisons:newsData.comparisons},Date.now()))
    newsError='';chooseChannel('今日精选');pick('全部');newsChanged();notify('已关闭所有新闻订阅');return
   }
   const settings=newsSettings(query,rss,hours,channels,social?{priority,regular,resets,auto:poll}:null,{mode,budget,auto:crawl})
   if(settings.search&&await send('ds-status')!=='saved')throw Error('请先展开今日搜索配置，填写官方密钥并测试保存')
   if(newsRunning||newsWriting)return
   if(daily&&mode==='ai'&&!crawl)throw Error('仅搜索模式下，每日推荐需要开启定时搜索')
   if(automatic&&!newsModelID())throw Error('请先在设置中连接 AI')
   if(daily&&(!pushSlot(time,Date.now())||(!settings.search&&!settings.query&&!settings.urls.length&&!settings.industry.length)))throw Error('每日推荐需要有效时间和至少一个常规新闻来源')
   settings.pushTime=daily?time:''
   settings.autoAI=automatic?newsModelID():''
   if(config?.search&&!settings.search){
    await commitNews(()=>retained({...newsData,...savedNews(newsData,settings),config:settings,searchChecks:{}}))
   }
   pick('全部');chooseChannel('今日精选');setPage(1);feeds(settings.urls.join('\n'));toggle(false);refreshNews(settings)}
  catch(e){notify(e.message)}
 }
 return <section className="newsDesk" aria-label="科研新闻">
 <div className="row pressHeader"><h1>今日</h1><small>{new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})}</small><span className="space"/>
 <button className="flat" aria-expanded={open} onClick={()=>toggle(!open)}>{open?'收起设置':'订阅设置'}</button>
 <button className="primary" disabled={newsRunning||!!newsWriting} onClick={()=>open?run():config?refreshNews(config):toggle(true)}>{newsRunning?'正在采集…':open?'保存并更新':'刷新新闻'}</button></div>
 {!open&&config&&!config.search&&!config.industry?.length&&<button className="flat" onClick={()=>toggle(true)}>订阅模型发布、服务状态与技术快讯</button>}
 {open&&<fieldset disabled={newsRunning||!!newsWriting}>
 {!window.__TAURI__&&<>
 <strong>新闻采集方式</strong>
 <div className="sourceModes" role="group" aria-label="新闻采集方式">
 {['仅免费来源','仅 DeepSeek 搜索','混合采集'].map((name,i)=>{
  const id=['free','ai','mix'][i]
  return <button key={id} aria-pressed={id===mode} className={id===mode?'active':'flat'} onClick={()=>setMode(id)}>{atlasLocale.t(name)}</button>
 })}</div>
 {mode==='free'?<small>采集仅使用下方订阅。自动解读独立计费，关闭后可避免后台模型调用。</small>:<>
 <div className="newsOptions"><label>每日搜索预算（元）<input type="number" min="0.01" max="10" step="0.01" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
 <label className="newsAuto"><input type="checkbox" checked={crawl} onChange={e=>setCrawl(e.target.checked)}/>定时搜索</label></div>
 <small>今日已预留 {meterDisplay()}。每次采集请求预留 0.005 元，失败也计入，按本机日期重置。保存并更新和手动刷新均触发搜索，单轮最多 8 次。独立测试和模型 Token 另计。</small>
 <p><small>{mode==='ai'?'暂停免费订阅与 X 动态。':'保留免费订阅，优先通过已选官方订阅获取快讯。'}{crawl?'快讯每 15 分钟，模型每小时，技术与开源每 3 小时，前沿与关注方向每 6 小时，技术报告每天一次。':'仅手动搜索。'}搜索仅向 DeepSeek 发送公开主题词、下方检索词及选中的公开报道网址。</small></p>
 </>}
 <SearchTrial/></>}
 <div hidden={mode==='ai'}>
 <div className="industryTitle"><strong>AI 公开资讯 · {channels.length} / {industryFeeds.length}</strong>
 <button className="flat" onClick={()=>setChannels(channels.length===industryFeeds.length?[]:industryFeeds.map(f=>f.id))}>{channels.length===industryFeeds.length?'全部取消':'全部启用'}</button></div>
 {feedGroups.map(group=>{
  const ids=group.feeds.map(f=>f.id),all=ids.every(id=>channels.includes(id))
  return <div key={group.name} className="feedGroup">
  <button className="flat" onClick={()=>setChannels(all?channels.filter(id=>!ids.includes(id)):[...new Set([...channels,...ids])])}>{atlasLocale.t(group.name)} · {all?'取消本组':'选中本组'}</button>
  <div className="industryGrid">{group.feeds.map(f=>{
  const on=channels.includes(f.id),report=newsData.reports?.find(r=>r.name===f.name)
  return <label key={f.id} title={f.url} className={on?'on':''}><input type="checkbox" checked={on} onChange={()=>setChannels(on?channels.filter(id=>id!==f.id):[...channels,f.id])}/>
   <span>{f.name}<small>{atlasLocale.t(f.category)}{report&&' · '+(report.error?'采集失败':report.count+' 条')}</small></span>
  </label>
 })}</div></div>
 })}
 <small>公开资讯独立于学术检索词。服务状态仅跟踪公开事件，无法读取个人额度。保存后生效。</small>
 <div className="socialFeeds">
 <label className="newsAuto"><input type="checkbox" checked={social} onChange={e=>setSocial(e.target.checked)}/>X 动态与 Codex 额度重置</label>
 {social&&<>
 <div className="newsOptions"><label>重点账号<input value={priority} onChange={e=>setPriority(e.target.value)} placeholder="@thsottiaux"/></label>
 <label>普通账号<input value={regular} onChange={e=>setRegular(e.target.value)} placeholder="@karpathy"/></label></div>
 <small>用空格分隔，重点最多 5 个，普通最多 10 个。通过第三方 Teapawt 获取公开帖子，访问时会向该站发送所填账号。无需登录，可能延迟或漏报。</small>
 <label className="newsAuto"><input type="checkbox" checked={resets} onChange={e=>setResets(e.target.checked)}/>订阅 GPT Resets 第三方重置记录</label>
 <label className="newsAuto"><input type="checkbox" checked={poll} onChange={e=>setPoll(e.target.checked)}/>运行时独立更新 · 重点账号及重置记录每 10 分钟，普通账号每小时</label>
 <small>关闭独立更新后仅手动刷新这些来源。公开信号无法确认个人额度。独立更新不触发额外 AI 请求。</small>
 </>}
 </div>
 </div>
 <div className="newsOptions"><label>{mode==='ai'?'关注方向检索词':'学术检索词'}<input maxLength={120} value={query} onChange={e=>edit(e.target.value)} placeholder="例如 decentralized federated learning"/></label>
 <label hidden={mode==='ai'}>免费来源采集<select value={hours} onChange={e=>frequency(+e.target.value)}>{[0,6,24,168].map((n,i)=><option key={n} value={n}>{atlasLocale.t(['仅手动','每 6 小时','每天','每周'][i])}</option>)}</select></label></div>
 <div className="row">{state.topics.slice(0,6).map((p,i)=><button className="flat" key={i} onClick={()=>edit(queries.get(p.at(-1))||p.at(-1))}>{p.at(-1)}</button>)}</div>
 <label hidden={mode==='ai'}>RSS / Atom 订阅<textarea rows={2} value={rss} onChange={e=>feeds(e.target.value)} placeholder="可选 · 每行一个公开 HTTPS 地址，最多 5 个"/></label>
 <label className="newsAuto"><input type="checkbox" checked={daily} onChange={e=>setDaily(e.target.checked)}/>每日推荐 · 应用内提醒</label>
 {daily&&<label>本机时间<input type="time" value={time} onChange={e=>setTime(e.target.value)}/><small>每天额外采集一次，精选过去 24 小时最多 5 条未读新闻。错过后当日启动补发。</small></label>}
 <div className="row"><small>本机保留最近 100 条浏览记录（包括标题、链接和节选），用于关联和排序。</small>
 <button className="flat" disabled={!newsData.reads?.length||newsRunning||!!newsWriting} onClick={async()=>{
  try{await commitNews(()=>({...newsData,reads:[]}));newsChanged();notify('已清空阅读记录')}catch{notify('清空失败')}
 }}>清空阅读记录</button></div>
 <label className="newsAuto"><input type="checkbox" checked={automatic} onChange={e=>auto(e.target.checked)}/>更新后自动生成中文标题与解读</label>
 <small>每次最多 3 条，优先研究匹配与近期行业新闻，仅向已连接的模型发送标题和来源摘要或原文节选。相同内容复用缓存，可能产生 API 费用。</small><br/>
 {config?.pushTime&&newsData.retryDaily>0&&<small>上次定时采集未成功，将在半小时后重试。</small>}
 <p>本机新闻缓存上限 100 MB。普通新闻保留 7 天，研究兴趣匹配、多来源报道和额度重置消息保留 30 天。空间不足时优先清理即将过期的内容。收藏单独保留，直到手动取消。</p>
 <small hidden={mode==='ai'}>检索词发送至 arXiv、OpenAlex 和 Crossref，留空仅采集已选资讯及自定义订阅。停用来源会移除对应普通缓存。自动采集在运行时执行，启动后补检。</small>
 </fieldset>}
 {newsError&&<p role="alert">{newsError}</p>}
 {config&&<div className="pressMeta"><small>{[config.query,atlasLocale.t(config.search?.mode==='ai'?'仅 DeepSeek 搜索':config.search?'混合采集':'仅免费来源'),config.search?atlasLocale.t('今日预留')+' '+meterDisplay():''].filter(Boolean).join(' · ')}　/　{config.search?.mode==='ai'?(config.search.auto?'定时搜索':'手动搜索'):config.hours?'常规每 '+config.hours+' 小时':'常规手动'}{config.social&&config.search?.mode!=='ai'?(config.social.auto?' · X 独立更新':' · X 手动'):''}　/　{newsData.updated?'最近更新 '+new Date(newsData.updated).toLocaleString():'暂无成功更新'}</small>
 {newsData.reports?<details className="newsStatus"><summary>采集记录 · {newsData.reports.length} 个来源 · {newsData.reports.filter(r=>r.error).length} 个失败　{new Date(newsData.lastCheck||newsData.attempt).toLocaleString()}</summary>
 {newsData.reports.map((r,i)=><div key={i}>{r.name}　{r.at?new Date(r.at).toLocaleString():''}　{r.error?(r.error+(items.some(i=>i.sources.includes(r.name))?' · 显示缓存':' · 暂无缓存')):r.count+' 条'}{!r.error&&items.some(item=>item.sources.includes(r.name))&&<button className="flat" onClick={()=>{chooseChannel('今日精选');pick(r.name);setPage(1)}}>只看此来源 ↘</button>}</div>)}</details>:<div className="newsStatus">{newsData.status.join('　 ·　 ')}</div>}</div>}
 {config?.search&&searchLimitReached(config)&&<small role="status">今日搜索预算已用完，付费采集暂停至明天。</small>}
 {config?.autoAI&&<small>{config.autoAI===newsModelID()?'✦ 自动解读已开启':'模型已变更，自动解读暂停，请重新保存订阅设置。'}</small>}
 {newsProblem&&<p role="alert">{newsProblem}</p>}
 {newsWriting&&<small role="status">正在整理中文标题与解读…</small>}
 {(newsRunning||newsWriting)&&<div className="newsPulse"/>}
 {failedSocial.length>0&&!newsRunning&&<small role="status">X 动态与额度重置有 {failedSocial.length} 个来源未能更新，请查看采集记录。失败来源仅显示已有缓存。</small>}
 {!open&&channel==='今日精选'&&watch.length>0&&<details className="dailyPicks">
 <summary>学者与团队 · {watchCount?watchCount+' 篇未读':'全部已读'} · 共 {watch.length} 篇</summary>
 <WatchFeed compact/></details>}
 {signal&&!open&&channel==='今日精选'&&filter==='全部'&&<button className="resetSignal" onClick={()=>newsDetail(signal)}><b>{resetSignal(signal)}</b><span>{signal.title}</span><small>{signal.sources[0]} · {new Date(signal.date).toLocaleString()} ↗</small></button>}
 <div className="channelBar">{[...newsChannels,...(config?.social?['X 动态']:[]),'我的收藏'].map(name=><button key={name} aria-pressed={channel===name} onClick={()=>{chooseChannel(name);focusTopic('');pick('全部');setPage(1)}}>{name==='我的关注'?'关注主题':atlasLocale.t(name)}</button>)}</div>
 {following&&<NewsTopics empty={!list.length} active={activeTopic} select={v=>{focusTopic(v);pick('全部');setPage(1)}}/>}
 {!open&&config?.pushTime&&newsData.daily&&channel==='今日精选'&&filter==='全部'&&<details className="dailyPicks">
 <summary>每日推荐 · {new Date(newsData.daily.slot).toLocaleDateString()}　{picks.length?picks.length+' 条':'暂无可展示的新内容'}</summary>
 {picks.map(i=><button className="flat" key={i.url} onClick={()=>newsDetail(i)}>{newsHeadline(newsData,i)}<small>{storyPreview(newsData,i).slice(0,140)}</small></button>)}
 </details>}
 <div className="pressGrid">
 {!!list.length&&<TopStories key={channel+filter+personal} slides={list.slice(0,5)}/>}
 {!!list.length&&<HotList items={following?list.map(r=>r.item):events}/>}
 <div className="pressList">
 {!!list.length&&<h2 ref={stream} tabIndex={-1} className="streamHeading">{channel==='今日精选'?'新闻速览':channel}<small aria-live="polite">{start+1}–{end} / 共 {list.length} 条</small>{total>1&&<span className="streamSwitch"><button aria-label="上一页" disabled={page===1} onClick={()=>turn(page-1)}>‹</button>{page} / {total}<button aria-label="下一页" disabled={page===total} onClick={()=>turn(page+1)}>›</button></span>}</h2>}
 {!!items.length&&<nav><button className={personal?'active':'flat'} onClick={()=>{sort(true);setPage(1)}}>为你推荐</button><button className={!personal?'active':'flat'} onClick={()=>{sort(false);setPage(1)}}>最新</button><span className="space"/>{[...new Set(['全部','arXiv','OpenAlex','Crossref','RSS',filter])].map(v=><button key={v} className={v===filter?'active':'flat'} onClick={()=>{pick(v);setPage(1)}}>{v==='全部'?atlasLocale.t(v):v}</button>)}</nav>}
 {personal&&channel==='今日精选'&&filter==='全部'&&list.some(r=>r.highlight)&&<small className="mixNote">{state.mode||'均衡'} · 按时效、研究兴趣和近期阅读排序，可在文献的智能推荐页调整偏好</small>}
 {rows.map(({item:i,hits,highlight,signal,seen},n)=>{return <button key={i.url} className={'newsStory'+(!n?' headline':'')} onClick={()=>newsDetail(i)}>
 <small>{seen&&'已读　/　'}{resetSignal(i)&&resetSignal(i)+'　'}{highlight?'拓展阅读　/　':!n?(personal&&hits.length?'推荐　/　':personal?'精选　/　':'最新　/　'):''}{reportLabel(i)}　 {newsDate(i.date)}</small>
 {coverLink(i.cover)&&<Cover item={i}/>}<strong title={i.title}>{newsHeadline(newsData,i)} ↗</strong>{hits.length>0?<em>{hits[0].group} · {hits[0].label.slice(0,60)}</em>:signal&&signal.recent>1&&<em>{signal.reason}</em>}<span>{storyPreview(newsData,i)}</span></button>})}
 {!list.length&&!newsRunning&&following&&<p>{filter!=='全部'?'该来源暂无匹配，试试切换到「全部」。':activeTopic?'暂未采集到与「'+activeTopic+'」相关的新闻。':'暂无匹配新闻。添加感兴趣的主题，或在订阅设置里调整采集来源。'}</p>}
 {!list.length&&!newsRunning&&!following&&<p>{favorites?'在新闻详情中点击「收藏」，即可在这里长期保留。':config?'当前没有可显示的新闻，请检查来源状态或调整订阅。':'选择关注方向或填写订阅地址，保存后开始采集。'}</p>}
 <WorkspacePager label="新闻分页" page={page} total={total} turn={turn}/>
 </div></div>
 </section>
}

async function compareReports(event:any){
 if(newsWriting||newsRunning)return
 const inputs=eventInputs(event),state:any=s,key=eventStamp(event)
 if(inputs.length<2)return
 newsWriting=key;newsProblem='';newsChanged()
 try{
  if(!newsModelID()||endpoint()!==state.bound)throw Error('请先在设置中连接并保存 AI 模型')
  const model=state.model.trim()
  const result=await modelResponse(state.bound,'chat',JSON.stringify({model,stream:false,messages:[{role:'user',content:eventPrompt(inputs)}]}),true)
  const ai=parseEventAI(result.choices?.[0]?.message?.content,inputs)
  if(![...newsEvents(newsData.items),...newsEvents(newsData.pins||[])].some(v=>v.reports&&eventStamp(v)===key))throw Error('报道已变化，请重新打开事件')
  await commitNews(()=>({...newsData,comparisons:{...newsData.comparisons,[key]:{...ai,model}}}))
 }catch(e){newsProblem=String(e.message||e).slice(0,180)}
 finally{newsWriting='';newsChanged()}
}
function EventReadout({item}:any){
 const event=[...newsEvents(newsData.items),...newsEvents(newsData.pins||[])].find(v=>v.reports?.some(r=>r.url===item.url&&newsStamp(r)===newsStamp(item)))
 if(!event)return <small>来源已更新，请返回新闻列表重新打开。</small>
 const inputs=eventInputs(event),key=eventStamp(event),ai=newsData.comparisons?.[key]
 const origin=reportOrigin(item)
 return <section className="reportContext">
 <details><summary>{origin.label}　·　{origin.host}</summary>
 <small>官方来源根据采集渠道和原文域名识别。多方报道表示不同媒体刊载，可能存在转载。来源标签不保证内容准确。</small></details>
 <TraceReading event={event}/>
 {event.reports.length>1&&<>
 <h3>事件时间线 · {event.reports.length} 篇</h3>
 <small>{event.count} 个来源组 · 按标题、摘要、产品版本与时间自动归并，可能存在误差。</small>
 {[...event.reports].reverse().map(r=>{
  const info=reportOrigin(r),stage=eventSignature(r).action
  return <details key={r.url} className="eventReport">
   <summary>{newsDate(r.date)}　{stage&&stage+' · '}{info.label} · {info.host}<br/>{r.title}</summary>
   <p>{r.summary||'来源未提供摘要。'}</p>
   {!window.__TAURI__&&<button className="reference" onClick={()=>send('news-open',r.url).catch(()=>{})}>查看原文 ↗</button>}
   <button className="flat" onClick={()=>navigator.clipboard.writeText(r.url).then(()=>notify('链接已复制'),()=>notify('请手动复制链接'))}>复制链接</button>
   <small>{r.url}</small>
  </details>
 })}
 <h3>✦ 多来源解读</h3>
 {ai&&<><p>{ai.summary}</p>
 {ai.uncertain&&<p><b>待核实</b>　{ai.uncertain}</p>}
 {ai.inference&&<p><b>AI 推测</b>　{ai.inference}</p>}
 <details><summary>核对引句 · {ai.model}</summary>{ai.evidence.map(e=><blockquote key={e.id}>{inputs[e.id-1]?.source}<br/>{e.quote}</blockquote>)}</details></>}
 {inputs.length<2?<small>需要至少两个来源组提供不同且足够长的摘要，暂无可对比材料。</small>:<>
 <small>仅发送 {inputs.length} 篇标题、域名与每篇最多 1200 字符的摘要片段。</small>
 {newsWriting===key&&<div className="newsPulse"/>}
 <button disabled={!!newsWriting||newsRunning} onClick={()=>compareReports(event)}>{newsWriting===key?'正在对比…':ai?'重新解读':'对比报道'}</button></>}
 </>}
 </section>
}

async function readTrace(event:any){
 if(newsWriting||newsRunning)return
 const key=eventStamp(event),cfg=newsData.config,state:any=s,identity=newsModelID()
 newsWriting='trace-'+key;newsProblem='';newsChanged()
 try{
  if(!identity||endpoint()!==state.bound)throw Error('请先在设置中连接并保存 AI 模型')
  const check=()=>{
   if(cfg!==newsData.config||newsModelID()!==identity||endpoint()!==state.bound||
    ![...newsEvents(newsData.items),...newsEvents(newsData.pins||[])].some(v=>v.reports&&eventStamp(v)===key))throw Error('设置或报道已变化，请重新打开新闻')
  }
  check()
  const {inputs,note}=await traceMaterials(event,cfg)
  check()
  const model=state.model.trim()
  const result=await modelResponse(state.bound,'chat',JSON.stringify({model,stream:false,messages:[{role:'user',content:tracePrompt(inputs)}]}),true)
  check()
  const ai=parseTrace(result.choices?.[0]?.message?.content,inputs)
  const traces=Object.fromEntries([[key,{...ai,note,model}],...Object.entries(newsData.traces||{}).filter(([k])=>k!==key).slice(0,29)])
  await commitNews(()=>({...newsData,traces}))
 }catch(e){newsProblem=String(e.message||e).slice(0,180)}
 finally{newsWriting='';newsChanged()}
}
function TraceReading({event}:any){
 const key=eventStamp(event),ai=newsData.traces?.[key],busy=newsWriting==='trace-'+key
 const paid=['mix','ai'].includes(newsData.config?.search?.mode)
 return <section className="newsInsight">
 <h3>原文与技术解读</h3>
 {ai&&<>
 {ai.note&&<small>{ai.note}</small>}
 {ai.points.map(p=><div key={p.id}>
 <small>{p.label} · {p.source} · {p.kind}</small>
 <p>{p.text}</p>
 <details><summary>核对引句</summary><blockquote>{p.quote}</blockquote>
 {newsLink(p.url)&&(!window.__TAURI__?<button className="reference" onClick={()=>send('news-open',p.url).catch(()=>{})}>{p.title} ↗</button>:<small>{p.url}</small>)}</details>
 </div>)}
 {ai.analysis&&<p><b>AI 技术分析</b>　{ai.analysis}</p>}
 <p><b>仍待验证</b>　{ai.limits}</p>
 <small>{ai.model} · 引句已匹配材料，观点由 AI 归纳。</small>
 </>}
 <small>{paid?'可按型号补查官网，最多 1 次搜索和 1 次正文读取，计入搜索预算。':'仅使用已采集材料，不调用付费搜索。'}发送至多 4 份标题、来源和片段，模型调用可能计费。</small>
 {busy&&<div className="newsPulse"/>}
 <button disabled={!!newsWriting||newsRunning} onClick={()=>readTrace(event)}>{busy?'正在追溯与解读…':ai?'重新追溯':'追溯来源并解读'}</button>
 </section>
}

function NewsTopics({story,empty,active,select}:any){
 const state:any=s
 const saved=state.newsTopics||[]
 const [raw,type]=React.useState('')
 const [busy,lock]=React.useState(false)
 const [message,report]=React.useState('')
 const [expanded,expand]=React.useState(!!empty||!saved.length)
 React.useEffect(()=>{if(empty)expand(true)},[empty])
 const related=(label:string)=>!story||(story.reports||[story]).some(r=>topicMatches(label,r))
 const groups=newsTopicGroups.map(([name,...labels])=>[name,...labels.filter(related)]).filter(g=>g.length>1)
 const custom=saved.filter(v=>!newsTopicGroups.some(g=>g.slice(1).includes(v))&&related(v))
 if(custom.length)groups.push(['自定义关键词',...custom])
 async function change(value:string,remove=false){
  if(busy)return
  lock(true)
  try{
   const label=newsTopicLabel(value)
   const key=newsTopicKey(label)
   const previous=saved.find(v=>newsTopicKey(v)===key)
   if(!remove&&previous){report('已关注「'+previous+'」');select?.(previous);return}
   if(!remove&&saved.length>=100)throw Error('最多关注 100 个新闻主题')
   const next=remove?saved.filter(v=>v!==previous):[...saved,label]
   await persistLibrary({...s,newsTopics:next},['新闻','更新关注主题'])
   if(!remove)type('')
   report((remove?'已取消关注':'已关注')+'「'+label+'」')
   if(!story)expand(true)
   select?.(remove?'':label)
   newsChanged()
  }catch(e){report(String(e.message||e))}
  finally{lock(false)}
 }
 const editor=<>
 <form onSubmit={e=>{e.preventDefault();change(raw)}}>
 <input aria-label="自定义新闻关键词" maxLength={60} placeholder="输入公司、模型或关键词，如去中心化 FL" value={raw} onChange={e=>type(e.target.value)}/>
 <button className="primary" disabled={busy||!raw.trim()}>＋ 关注</button>
 </form>
 {groups.map(([name,...labels])=><div className="topicGroup" key={name}>
 <small>{name}</small>{labels.map(v=><button type="button" key={v} disabled={busy} aria-pressed={saved.includes(v)} onClick={()=>change(v,saved.includes(v))}>{saved.includes(v)?'✓ ':'＋ '}{v}</button>)}
 </div>)}
 <small>从已采集及后续更新的新闻中匹配。点击已勾选的主题可取消关注。</small>
 <output role="status">{message}</output>
 </>
 if(story)return <details className="topicPanel storyTopics"><summary>＋ 关注相关主题</summary>{editor}</details>
 const people=watchList(state)
 return <section className="topicPanel">
 <div className="topicGroup"><b>关注主题</b>
 <button aria-pressed={!active} onClick={()=>select('')}>全部关注</button>
 {saved.map(v=><button key={v} aria-pressed={active===v} onClick={()=>select(v)}>{v}</button>)}
 <button className="flat" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?'收起管理':'＋ 添加或管理'}</button>
 </div>
 {expanded&&editor}
 <div className="topicGroup">
 <button className="flat" onClick={()=>{tab='探索';render()}}>研究方向 · {state.topics.length} ↗</button>
 <button className="flat" onClick={()=>{tab='学者';render()}}>学者与团队 · {people.length} ↗</button>
 <small>全部关注也会匹配研究兴趣、问题与关注成果。</small>
 {expanded&&!!people.length&&<small>已关注　{people.map(p=>p.name).join("、")}</small>}
 </div>
 </section>
}
