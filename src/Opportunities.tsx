function Opportunities({g,path,papers,sample,setSample,onCompare}:any){
 const state:any=s
 const {busy,msg,run}=useResearch()
 const [term,search]=React.useState('')
 const [limit,more]=React.useState(30)
 const [category,filter]=React.useState('全部')
 const available=React.useMemo(()=>papers.filter((p:any)=>researchText(p)),[papers])
 const selected=available.filter((p:any)=>sample===null||sample.includes(workId(p))).slice(0,8)
 const ids=selected.map(workId)
 const sources=questionSources(selected,state.papers)
 const key=opportunityKey(path,sources)
 const result=cachedQuestions(state,key,sources)
 const [hidden,toggleHidden]=React.useState(false)
 const entries=personalAt(state,path).entries
 const token=(item:any)=>JSON.stringify([key,questionToken(item.question)])
 const existing=(item:any)=>entries.find(e=>e.opportunityRef===token(item))
 const visible=result?.items.filter(item=>!!item.ignored===hidden)||[]
 async function ignore(item:any){
  const live=questionSources(state.papers.filter(p=>ids.includes(workId(p))&&p.paths.some(a=>under(a,path))),state.papers)
  if(opportunityKey(path,live)!==key||cachedQuestions(state,key,live)!==result)throw Error('论文或审核状态已变化，请重新打开方向主页。')
  const next={...result,items:result.items.map(v=>v===item?{...v,ignored:!v.ignored}:v)}
  await persistLibrary({...state,opportunities:state.opportunities.map(r=>r===result?next:r)})
  document.dispatchEvent(new Event('researchchange'))
 }
 const lookup=new Map<string,any>(selected.map((p:any)=>[workId(p),p]))
 const matches=available.filter((p:any)=>p.title.toLowerCase().includes(term.trim().toLowerCase()))
 const clues=selected.flatMap((p:any)=>['主要局限','关键假设','潜在改进'].map(label=>({p,label,field:comparisonField(p,label)}))).filter((x:any)=>x.field.text)
 function choose(keys:string[]|null){setSample(keys);filter('全部');toggleHidden(false)}
 function references(item:any){return Array.from(new Set<string>(item.evidence.map((e:any)=>e.key)))}
 function capture(item:any,kind='待解问题'){
  const saved=existing(item)
  if(saved)return openNotebook(g,path,saved)
  ensureIds(state)
  const evidence=item.evidence.map((e:any)=>'《'+lookup.get(e.key).title+'》\n“'+e.quote+'”').join('\n')
  const body=['AI 选题线索 · '+item.kind+' · '+result.model,item.question,'观察与推断\n'+item.reason,'需要核实\n'+item.caution,'摘要依据\n'+evidence].join('\n\n')
  openNotebook(g,path,{id:'',kind,opportunityRef:token(item),questionEvidence:item.evidence.map(e=>({id:lookup.get(e.key)._id,stamp:paperKey(lookup.get(e.key)),quote:e.quote})),title:item.question.slice(0,160),body,stage:'待验证',next:item.test,refs:references(item).map(k=>lookup.get(k)._id),created:'',updated:''})
 }
 return <div className="opportunity">
 <div className="eyebrow">RESEARCH QUESTIONS　/　跨论文分析</div>
 <h3>这组研究还留下哪些问题？</h3>
 <p>只对照所选摘要。候选问题及其新颖性需要进一步检索和验证。</p>
 <p>当前方向有 {available.length} 篇可用摘要，{papers.length-available.length} 篇缺少摘要。默认优先选取核心和近期文献。</p>
 <details><summary>选取依据 · {selected.length} / 8 篇</summary>
 <fieldset disabled={busy}>
 <input placeholder="搜索论文标题" value={term} onChange={e=>{search(e.target.value);more(30)}}/>
 <button onClick={()=>choose([])}>清空选择</button><button onClick={()=>choose(null)}>恢复默认</button>
 {matches.slice(0,limit).map((p:any)=>{
  const id=workId(p)
  return <label key={id}><input type="checkbox" checked={ids.includes(id)} disabled={!ids.includes(id)&&ids.length>=8} onChange={()=>choose(ids.includes(id)?ids.filter((k:string)=>k!==id):[...ids,id])}/>{paperYear(p)||'—'} · {p.title}</label>
 })}
 {matches.length>limit&&<button onClick={()=>more(limit+30)}>更多</button>}</fieldset></details>
 <div className="questionScope"><strong>独立依据 · {sources.length} 篇</strong>
 {sources.length<selected.length&&<span>　已合并 {selected.length-sources.length} 条重复摘要或关联版本，仅用于本轮计数。优先选较新版本。</span>}</div>
 {!!clues.length&&<details><summary>从已审核内容出发 · {clues.length} 条本地线索</summary>
 {clues.map(({p,label,field}:any)=><div key={workId(p)+label}><p>{label}　{field.basis&&field.basis+" · "}{field.text}</p><button className="reference" onClick={()=>showPaper(p)}>{p.title} ↗</button></div>)}</details>}
 {!result&&<><details><summary>预览发送资料 · {sources.length} 篇</summary>
 {sources.map((x:any)=><div key={x.key}><h3>{x.year||'—'} · {x.title}</h3><p>{x.abstract}</p></div>)}</details>
 <small>点击后向 {state.bound||'配置的模型'} 发送方向路径、标题、年份和每篇前 3000 字符摘要。个人笔记与审核修订不发送。</small>
 <div><button className="primary" disabled={busy||sources.length<2||!state.enabled} onClick={()=>run(()=>discoverOpportunities(path,selected))}>{busy?'正在对照摘要…':'✦ 发现研究机会'}</button></div>
 {sources.length<2&&<p>请至少选择两篇有摘要的独立成果。缺少摘要时可在导入页批量补充。</p>}
 {!state.enabled&&<p>请先在设置中启用模型。</p>}</>}
 <output role="status">{msg}</output>
 {result&&<>
 <p>{result.model}　·　{new Date(result.at).toLocaleString()}　·　已缓存至本机</p>
 <small>仅核对摘要引文，研究判断与新颖性仍需验证。{result.skipped?'已过滤 '+result.skipped+' 条重复或未通过核验的建议。':''}</small>
 {!result.items.length?<p>这组摘要没有产生可核实的研究问题。可替换样本文献后再试。</p>:<>
 <div className="row"><button className={!hidden?'active':''} onClick={()=>{toggleHidden(false);filter('全部')}}>候选与已保存 · {result.items.filter(x=>!x.ignored).length}</button>
 <button className={hidden?'active':''} onClick={()=>{toggleHidden(true);filter('全部')}}>已忽略 · {result.items.filter(x=>x.ignored).length}</button></div>
 {!visible.length&&<p>{hidden?'暂无已忽略的问题。':'当前候选均已忽略，可在「已忽略」中恢复。'}</p>}
 <div className="opportunityFilters">{['全部',...opportunityKinds].map(kind=><button key={kind} className={category===kind?'active':''} onClick={()=>filter(kind)} disabled={kind!=='全部'&&!visible.some((x:any)=>x.kind===kind)}>{kind}</button>)}</div>
 {visible.map((item:any,i:number)=>category==='全部'||item.kind===category?<article key={token(item)}>
 <div className="eyebrow">{String(i+1).padStart(2,'0')}　/　{item.kind}　·　{hidden?'已忽略':existing(item)?'已保存 · '+existing(item).kind:'待验证'}</div>
 <h2>{item.question}</h2>
 <h3>为什么值得验证</h3><p>{item.reason}</p>
 <div className="researchCols"><div><h3>需要核实</h3><p>{item.caution}</p></div><div><h3>最小验证实验</h3><p>{item.test}</p></div></div>
 <details><summary>逐条核对摘要 · {references(item).length} 篇</summary>
 {item.evidence.map((e:any,j:number)=><div key={j} className="questionEvidence"><small>依据 {j+1}　·　{paperYear(lookup.get(e.key))||"年份未知"}</small><blockquote>{e.quote}</blockquote><button className="reference" onClick={()=>showPaper(lookup.get(e.key))}>{lookup.get(e.key).title} ↗</button></div>)}</details>
 {!hidden&&<button className="primary" disabled={busy} onClick={()=>capture(item)}>{existing(item)?'查看已保存记录':'编辑为待解问题'}</button>}
 {!hidden&&!existing(item)&&<button disabled={busy} onClick={()=>capture(item,'研究想法')}>编辑为研究想法</button>}
 {!existing(item)&&<button disabled={busy} onClick={()=>run(()=>ignore(item))}>{hidden?'恢复候选':'忽略'}</button>}
 <button onClick={()=>onCompare(references(item).slice(0,6))}>对比依据文献{references(item).length>6?'（前 6 篇）':''} ↗</button>
 </article>:null)}</>}
 </>}
 </div>
}
