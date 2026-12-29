function openPortrait(g:any,changed:()=>void){
 researchDialog('个人研究画像','researchHome portrait',dialog=><Portrait {...{g,dialog,changed}}/>)
}
function Portrait({g,dialog,changed}:any){
 const state:any=s
 const [fields,edit]=React.useState(()=>portraitFields(state))
 const [opened,expand]=React.useState('')
 const [term,search]=React.useState('')
 const [limit,more]=React.useState(12)
 const [tab,pick]=React.useState('知识积累')
 const [busy,lock]=React.useState(false)
 const [msg,status]=React.useState('')
 const [edits,revise]=React.useState<Record<number,string>>({})
 const [preview,show]=React.useState<any>(null)
 const [version,bump]=React.useReducer(n=>n+1,0)
 const stats=React.useMemo(()=>portraitStats(state),[version,state.papers,state.personal,state.topics])
 const input=portraitInput(stats),key=contentKey(JSON.stringify(input))
 const analysis=state.portrait?.analysis
 const fresh=analysis?.key===key
 const dirty=JSON.stringify(fields)!==JSON.stringify(portraitFields(state))
 const unsaved=dirty||Object.keys(edits).length>0
 const rows=stats.rows.filter(r=>r.path.join(' › ').toLowerCase().includes(term.trim().toLowerCase()))
 const hints={interests:'目前关注的问题或方向',skills:'能独立完成的工作，以及仍需协助的部分',resources:'可用算力、设备、数据和时间限制',goal:'近期要解决的问题或希望达到的目标'}
 function leave(){return !busy&&(!unsaved||confirm('放弃尚未保存的修改？'))}
 React.useLayoutEffect(()=>{
  dialog.oncancel=(e:Event)=>{if(!leave())e.preventDefault()}
  dialog.onclick=(e:MouseEvent)=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left&&leave())dialog.close()}
 })
 async function run(task:()=>Promise<void>){
  if(busy)return
  lock(true);status('')
  try{await task();changed();bump();status('已保存到本机')}
  catch(e){status(String(e))}
  finally{lock(false)}
 }
 async function saveAnalysis(data:any){
  await persistLibrary({...state,portrait:{...portraitFields(state),analysis:data}})
 }
 function generate(){
  run(async()=>{
   checkResearchAI()
   const current=()=>contentKey(JSON.stringify(portraitInput(portraitStats(state))))
   if(!preview||preview.key!==current()||preview.bound!==state.bound||preview.model!==state.model)throw Error('统计或模型配置已变化，请重新预览。')
   const raw=await chat(portraitPrompt(preview.rows),'整理个人研究画像')
   if(preview.key!==current()||state.portrait?.analysis!==analysis)throw Error('统计或画像已变化，请重新预览。')
   const items=parsePortrait(raw,preview.rows)
   await saveAnalysis({items,key,at:new Date().toISOString(),model:preview.model})
   show(null);revise({})
  })
 }
 function review(item:any,next:string){
  run(async()=>{
   if(!fresh||contentKey(JSON.stringify(portraitInput(portraitStats(state))))!==analysis.key)throw Error('统计已变化，请更新分析。')
   const text=next==='已采纳'?(edits[item.id]??item.text).trim():item.text
   if(!text)throw Error('请填写修订内容。')
   await saveAnalysis({...analysis,items:analysis.items.map(v=>v===item?{...v,original:v.original||v.text,status:next,text}:v)})
   const copy={...edits};delete copy[item.id];revise(copy)
  })
 }
 return <><header><button disabled={busy} onClick={()=>{if(leave())dialog.close()}}>← 我的记录</button><span className="space"/><span>本机工作空间</span></header>
 <section><div className="eyebrow">RESEARCH PROFILE　/　ATLAS</div><h1>个人研究画像</h1>
 <div className="reportCoverage">{[['收录文献',stats.papers],['已自评方向',stats.marked],['研究笔记',stats.notes],['成果与已验证想法',stats.outputs+stats.verified]].map(([label,n])=><div key={label}><strong>{n}</strong>{label}</div>)}</div>
 <fieldset disabled={busy}>
 <nav>{['知识积累','能力与目标','AI 辅助分析'].map(t=><button key={t} className={t===tab?'active':''} onClick={()=>{pick(t);status('');show(null)}}>{atlasLocale.t(t)}</button>)}</nav>
 <output role="status">{busy?'正在处理…':msg}</output>
 {tab==='知识积累'&&<>
 <p>收录量包含子方向，跨方向文献在总数中只计一次。掌握程度由你标记，不随文献数量变化。笔记和成果按记录所在方向统计。</p>
 <input type="search" placeholder="查找研究方向" value={term} onChange={e=>{search(e.target.value);more(12)}}/>
 {!rows.length&&<p>{term?'没有匹配的方向。':'关注方向、收录文献或添加研究记录后，这里会显示你的积累。'}</p>}
 {rows.slice(0,limit).map(r=><article key={r.key}>
 <div className="portraitLine"><div><small>{r.follow?'★ 已关注　':''}{r.path.slice(0,-1).join(' › ')}</small><h3>{r.path.at(-1)}</h3></div>
 <label>掌握程度<select aria-label={r.path.join(' › ')+'掌握程度'} value={r.level} onChange={e=>{const level=Number(e.target.value);run(async()=>{await persistLibrary(personalChange(state,r.path,{level}));if(g&&scene===g)focusTree()})}}>{masteryLevels.map((l,i)=><option key={l} value={i}>{l}</option>)}</select></label></div>
 <p>收录 {r.works.size} 篇　·　笔记 {r.notes}　·　个人成果 {r.outputs}　·　已验证想法 {r.verified}</p>
 {r.works.size>0&&<details open={opened===r.key} onToggle={e=>{if(e.currentTarget.open)expand(r.key);else expand(v=>v===r.key?'':v)}}>
 <summary>收录依据 · {r.works.size} 篇</summary>
 {opened===r.key&&[...r.works].map(id=>{const p=stats.lookup.get(id);return <button className="reference" key={id} onClick={()=>showPaper(p)}>{paperYear(p)||'—'}　{p.title} ↗</button>})}</details>}
 {r.entries.length>0&&<details><summary>查看个人依据 · {r.entries.length} 条</summary>{r.entries.map(e=><details key={e.id}><summary>{e.kind}　{e.title||'未命名'}　{e.stage}</summary><p>{e.body}</p></details>)}</details>}
 </article>)}
 {rows.length>limit&&<button onClick={()=>more(limit+12)}>查看更多方向</button>}</>}
 {tab==='能力与目标'&&<>
 <p>以下信息可选填，仅保存在本机并随工作空间导出。分享工作空间前请检查内容。</p>
 <div className="portraitFields">{Object.entries(portraitLabels).map(([k,label])=><label key={k}>{label}<textarea rows={4} maxLength={2000} value={fields[k]} placeholder={hints[k]} onChange={e=>{edit({...fields,[k]:e.target.value});status('')}}/></label>)}</div>
 <button className="primary" disabled={!dirty} onClick={()=>run(async()=>{await persistLibrary({...state,portrait:{...state.portrait,...fields}})})}>保存个人资料</button></>}
 {tab==='AI 辅助分析'&&<>
 <p>仅整理已有自评、成果或已验证想法的方向，最多 12 个。不会发送笔记正文、成果标题、文献内容或「能力与目标」中的任何字段。建议不会修改掌握程度。</p>
 {!input.length?<p>尚无足够依据。请先标记掌握程度或添加实践记录。</p>:!fresh&&<>
 {!state.enabled&&<p>可继续使用本地画像。如需分析，请先在设置中启用模型。</p>}
 {analysis&&<p>依据已变化，旧分析暂停使用。重新生成将替换旧版及其修订内容。</p>}
 <button disabled={!state.enabled||!!Object.keys(edits).length} onClick={()=>show({key,rows:input,bound:state.bound,model:state.model})}>预览发送内容</button>
 {preview&&<div className="portraitPreview"><strong>{preview.model}　·　{preview.bound}</strong>
 <pre>{portraitPrompt(preview.rows)}</pre><button className="primary" onClick={generate}>发送以上内容并生成草稿</button><button onClick={()=>show(null)}>取消</button></div>}</>}
 {analysis&&<><small>{fresh?'当前分析':'旧版分析'}　{analysis.model} · {new Date(analysis.at).toLocaleString()}</small>
 {analysis.items.map(item=>{
  const r=fresh&&input[item.id-1]
  return <article key={item.id}><small>{item.status} · {r?r.方向.join(' › '):'依据已变化'}</small>
  {r&&<p>自评 {r.自评}　·　收录 {r.收录}　·　笔记 {r.笔记}　·　成果 {r.个人成果}　·　已验证想法 {r.已验证想法}</p>}
  <textarea aria-label={'画像建议 '+item.id} rows={3} maxLength={500} disabled={!r||item.status==='已忽略'} value={edits[item.id]??item.text} onChange={e=>{const copy={...edits};if(e.target.value===item.text)delete copy[item.id];else copy[item.id]=e.target.value;revise(copy)}}/>
  {item.original&&item.original!==item.text&&<details><summary>查看原始建议</summary><p>{item.original}</p></details>}
  {r&&<>{item.status!=='已忽略'&&<button className="primary" onClick={()=>review(item,'已采纳')}>{item.status==='已采纳'?'保存修订':'采纳'}</button>}
  <button onClick={()=>review(item,item.status==='已忽略'?'待审':'已忽略')}>{item.status==='已忽略'?'恢复待审':'忽略'}</button></>}
  </article>
 })}</>}
 </>}
 </fieldset></section></>
}

const matchHelp=[
 '已有自评达到「熟悉」或以上，或记录了个人成果、已验证的研究想法。',
 '问题依据与已有积累共享论文，或目标是已有积累方向的直接子方向或同一上级下的相邻方向。',
 '没有匹配到以上联系，但方向已关注，或方向名称、问题包含你填写的兴趣词。'
]
function showMatchGuide(g:any,kind?:string){
 researchDialog('方向匹配依据','paperGlass matchDetail',d=><><header>匹配依据<span className="space"/><button onClick={()=>d.close()}>×</button></header>
 <section><h2>{kind||'方向如何匹配？'}</h2>
 <p>只查看当前地图范围内已收录的文献。方向需要有文献支持的待解问题或已确认的问题标注。缺少证据的方向会留空。</p>
 {matchKinds.map((v,i)=><div key={v}><h3>{v}</h3><p>{matchHelp[i]}</p></div>)}
 <p>按深耕、拓展、探索依次归类，每个方向只出现一次。类别内按关联问题数排列。兴趣可用逗号或换行分隔，至少两个字符。时间筛选只限定文献，使用当前个人画像。</p>
 <button className="primary" onClick={()=>{d.close();openPortrait(g,()=>{if(scene===g)focusTree()})}}>编辑个人画像 ↗</button></section></>)
}
function openMatch(g:any,row:any){
 researchDialog('方向匹配详情','paperGlass matchDetail',d=><><header>{row.kind}<span className="space"/><button onClick={()=>d.close()}>×</button></header>
 <section><small>{row.path.slice(0,-1).join(' › ')}</small><h2>{row.path.at(-1)}</h2>
 <p>{row.reason}</p>
 <h3>个人依据</h3>
 <p>{row.base.path.join(' › ')}<br/>自评 · {masteryLevels[row.base.level]}　个人成果 · {row.base.outputs}　已验证想法 · {row.base.verified}</p>
 {row.base.entries.filter(e=>e.kind==='个人成果'||e.kind==='研究想法'&&e.stage==='已验证').map(e=><details key={e.id}><summary>{e.title||e.kind}</summary><p>{e.body}</p></details>)}
 <h3>关联问题 · {row.questions.length}</h3>
 <p>已标注的问题也可能已有解决方案，请核对具体论文。</p>
 {row.questions.map((q,i)=><details key={q.name} open={i===0}><summary>{q.name}</summary>
 <QuestionAssessment row={row} question={q}/>
 <small>问题依据 · {q.evidence.size} 篇</small>
 {[...q.evidence].map(([p,notes])=><article key={workId(p)}><button className="reference" onClick={()=>showPaper(p)}>{p.title} ↗</button>
 <small>{row.shared.includes(p)?'两个方向共同收录 · ':''}{[...notes].join(' / ')}</small></article>)}</details>)}
 <button className="primary" onClick={()=>{d.close();zoomPath(g,row.path)}}>定位方向 ↗</button>
 <button onClick={()=>{d.close();openResearch(g,row.path)}}>方向主页 ↗</button></section></>)
}

function QuestionAssessment({row,question}:any){
 const a=assessQuestion(s,row,question)
 function evidence(fields:any[]){
  return fields.map((f,i)=><details key={i}><summary>{f.basis} · {f.text}</summary>
   <blockquote>{f.quote}</blockquote>{f.reason&&<p>{f.reason}</p>}
   <button className="reference" onClick={()=>showPaper(f.p)}>{f.p.title} ↗</button></details>)
 }
 return <div className="questionAssessment">
  <h4>研究价值 <span>{a.value}</span></h4>
  <p>可对照的摘要来自 {a.sources} 项去重成果。{a.check}</p>
  {evidence(a.limitations)}
  <h4>可行性 <span>{a.feasibility}</span></h4>
  <p>{a.methods.length?'相关文献采用的方法包括 '+a.methods.join('、')+'。':'当前文献还没有已确认的方法标注。'}
  {a.profile.resources.trim()?'已记录资源为「'+a.profile.resources+'」。请核对数据、设备和实验预算。':'请在个人画像中补充可用数据或设备。'}</p>
  {evidence(a.assumptions)}
  {a.experiments.length>0?evidence(a.experiments):<small>尚无已核实的数据集或评价指标。</small>}
  <h4>个人适配性 <span>{a.fit}</span></h4>
  <p>{row.base.path.join(' › ')} · {masteryLevels[row.base.level]} · {row.base.outputs} 项成果 · {row.base.verified} 个已验证想法</p>
  <p>{a.skills.length?'技能词重合 · '+a.skills.join('、'):'尚未匹配到技能词，请核对方法所需能力。'}
  {a.interests.length>0&&<><br/>兴趣词重合 · {a.interests.join('、')}</>}
  <br/>{a.goals.length?'目标词重合 · '+a.goals.join('、'):a.profile.goal.trim()?'请对照当前目标「'+a.profile.goal+'」判断是否值得投入。':'尚未填写当前目标。'}</p>
  <small>个人词条按方向名、问题与方法名称匹配。文献中的局限和假设需核对与本问题的关系。</small>
 </div>
}
