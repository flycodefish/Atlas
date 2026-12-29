let windowTopic:string[]=[],scholarTarget=''
type Researcher={id:string;name:string;records:Study[];institutions:Set<string>}
type Study={year:number;ids:Set<string>;paper:any}
type Peer={person:Researcher;records:Study[];years:Set<number>;range:string;long:boolean}
type ResearchGraph={ranking:Researcher[];people:Map<string,Researcher>;works:Study[]}
type Cluster={ids:string[];years:number[];records:Study[]}
declare function scholars(papers:any[]):ResearchGraph
declare function circle(graph:ResearchGraph,id:string):{links:Peer[];records:Study[]}
declare function recurringGroups(graph:ResearchGraph):{excluded:number;groups:Cluster[]}
declare function lookupWork(p:any):Promise<any>
declare function expandWorks(p:any,direction:string):Promise<string>
declare function teamHistory(graph:ResearchGraph,ids:string[]):{years:number[];records:Study[];members:{id:string;name:string;years:Set<number>;stable:boolean;count:number}[]}
function Scholars(){
 const state:any=s;React.useEffect(()=>{windowTopic=[];scholarTarget=""},[])
 React.useLayoutEffect(()=>{
  const visit=(e:any)=>{scope([]);select(e.detail)}
  window.addEventListener('atlas-scholar',visit)
  return ()=>window.removeEventListener('atlas-scholar',visit)
 },[])
 useMaintenance()
 const [org,setOrg]=React.useState('')
 const [size,expandList]=React.useState(150)
 const [watched,onlyWatched]=React.useState(false)
 const [term,searchTerm]=React.useState('')
 const [topic,scope]=React.useState<string[]>(windowTopic)
 const [focus,setFocus]=React.useState(scholarTarget)
 const [partner,pick]=React.useState('')
 const [active,group]=React.useState('')
 const [year,setYear]=React.useState(-1)
 const [busy,lock]=React.useState(false)
 const [notice,report]=React.useState('')
 const [limit,more]=React.useState(10)
 const [team,setTeam]=React.useState('')
 const [source,setSource]=React.useState('')
 const [note,setNote]=React.useState('')
 const graph=React.useMemo(()=>scholars(state.papers.filter((p:any)=>!topic.length||p.paths.some((a:string[])=>under(a,topic)))),[state.papers,topic])
 const {groups,excluded}=React.useMemo(()=>recurringGroups(graph),[graph])
 const center=graph.people.get(focus)||graph.ranking[0]
 const selected=groups.find(g=>JSON.stringify(g.ids)===active)
 const {links,records}=circle(graph,center?.id)
 const peer=links.find(l=>l.person.id===partner)
 const history=selected?teamHistory(graph,selected.ids):null
 const pool=history?.records||peer?.records||records
 const priority=(r:Study)=>r.paper.rank==='核心'?2:r.paper.rank==='重要'?1:0
 const highlights=pool.filter(priority).sort((a,b)=>priority(b)-priority(a)||b.year-a.year).slice(0,3)
 const years=[...new Set(pool.map(r=>r.year))].sort((a,b)=>a-b)
 const shown=pool.filter(r=>year===-1||r.year===year).sort((a,b)=>b.year-a.year)
 const ring=links.slice(0,8)
 const names=(ids:string[])=>ids.map(i=>graph.people.get(i)?.name).join(' · ')
 const key=JSON.stringify(selected?.ids||(peer?[center.id,peer.person.id].sort():[center?.id]))
 const notes=(state.teamNotes||[]).filter((n:any)=>n.key===key)
 function reset(){setYear(-1);more(10);setTeam('');setSource('');setNote('')}
 function select(id:string){setFocus(id);group('');pick('');reset()}
 function compare(id:string){pick(id===partner?'':id);group('');reset()}
 async function run(fn:()=>Promise<string>){
  lock(true);report('处理中…')
  try{report(await fn())}catch(e){report(String(e))}finally{lock(false)}
 }
 async function verify(p:any){
  const src=s.papers,data=await fetchAcademicRecord(p)
  if(src!==s.papers||pendingWrite)throw Error('文献已更新，请重试')
  const next=updateAcademic(s,workId(p),data)
  await persistLibrary(next,['学者与团队','更新学者信息'])
  return data.meta.source+' 核对完成'
 }
 const paths=React.useMemo(()=>libraryTree(state),[state.papers,state.topics,state.folders,state.path,state.personal])
 const direction=<div className="scholarDirection"><DirectionPicker label="研究方向" allLabel="全部方向" paths={paths} value={topic} choose={(p:string[])=>{setOrg("");scope(p);select('')}}/></div>
 if(!center)return <>{direction}<p>收录带作者信息的文献后，这里将展示共同署名、跨年合作和研究主题变化。</p>
 <button className="primary" onClick={()=>{tab='导入';render()}}>导入已读文献 →</button>
 </>
 const counts=years.map(y=>pool.filter(r=>r.year===y).length)
 const orgs=organizationDirectory(graph,state.teams||[])
 const filtered=graph.ranking.filter((a:any)=>(!org||orgs.get(org)?.people.has(a.id))&&(!watched||dossierFor(state,a.id).follow)&&[a.name,a.id,...a.aliases,...a.institutions,...Array.from(a.institutions).map(academicOrg)].some(v=>v.toLowerCase().includes(term.toLowerCase())))
 return <div className="scholars">
 {direction}
 <p>已收录 {graph.works.length} 篇 · {graph.ranking.length} 个署名 · {groups.length} 组重复合作。未核对 ID 的同名作者可能混在一起。</p>
 <div className="atlasPeople"><aside>
 <button aria-pressed={watched} className={watched?"active":""} onClick={()=>onlyWatched(!watched)}>只看关注 · {graph.ranking.filter(a=>dossierFor(state,a.id).follow).length}</button>
 <input placeholder="搜索姓名或机构" value={term} onChange={e=>searchTerm(e.target.value)}/>
 <select aria-label="机构" value={org} onChange={e=>setOrg(e.target.value)}><option value="">所有署名机构</option>{[...orgs].map(([name,o])=><option key={name} value={name}>{name} · {o.people.size} 人 · {o.papers.size} 篇 · {o.teams.size} 团队</option>)}</select>
 <div className="roll">{filtered.slice(0,size).map(a=><button key={a.id} className={center.id===a.id?'active':''} onClick={()=>select(a.id)}>{a.name} <small>{a.records.length} 篇 {dossierFor(state,a.id).follow?'★':''} {a.signatures.some(r=>r.paper.audit?.flags?.includes(r.raw))?'待辨认':''}</small><br/><small>{affiliation(a)}</small></button>)}{filtered.length>size&&<button onClick={()=>expandList(size+150)}>查看更多</button>}</div>
 <h3>合作群体线索</h3>
 <small>至少两篇共同署名。超过 25 人的 {excluded} 篇仅用于个人关系图。</small>
 <div className="roll">{groups.slice(0,80).map(g=><button key={JSON.stringify(g.ids)} className={selected===g?'active':''} onClick={()=>{select(g.ids[0]);group(JSON.stringify(g.ids))}}>{names(g.ids)}<br/><small>{g.records.length} 篇 · {g.years.length} 个年份</small></button>)}</div>
 </aside><section>
 <div className="profileHead">
 <h2><button className="profileName" title="查看学者档案" disabled={busy} onClick={()=>openDossier(center.id)}>{center.name}</button></h2>
 <div className="profileCommands"><ProfileFollow kind="学者" busy={busy} active={!!dossierFor(state,center.id).follow} toggle={()=>run(async()=>{
 const follow=!dossierFor(state,center.id).follow
 await saveDossier(state,center.id,{follow});refreshBadge();if(follow)queueWatch()
 return follow?'已关注':'已取消关注'
 })}/>
 <button className="profileCommand" onClick={()=>openAssistant({name:center.name,papers:center.records.map((r:any)=>r.paper)})}>AI 分析</button>
 <ActionMore key={center.id} label="更多学者操作">
 <button disabled={busy} onClick={()=>openDossier(center.id)}>学者档案 ↗</button>
 <button disabled={busy} onClick={()=>identityPanel(center.id,(id:string)=>{scope([]);select(id);report('身份校正已保存');refreshBadge()})}>身份纠错</button>
 </ActionMore></div></div>
 <div className="profileMeta">最近署名机构　{affiliation(center)||"暂无记录"}</div>
 {selected&&<button className="actionText" onClick={()=>openTeam(selected.ids)}>进入团队主页 ↗</button>}
 {center.signatures.some(r=>r.paper.audit?.flags?.length)&&<p>署名或论文信息有冲突，已保留原资料。可在更多操作中核对身份。</p>}
 <div className="networkCaption"><small>{center.records.length} 篇文献　·　{links.length} 位合作者</small><button className="actionText" onClick={()=>networkPanel(graph.works.map(r=>r.paper),'学者',center.id)}>聚焦网络 ↗</button></div>
 {links.length>0&&<svg className="orbits" viewBox="0 0 660 330" aria-label="合作关系，线宽表示共同论文数">
 <ellipse cx="330" cy="165" rx="220" ry="127" stroke="var(--edge)" strokeDasharray="3 7" fill="none"/>
 {ring.map((l,i)=>{
 const t=2*Math.PI*i/ring.length,x=330+212*Math.cos(t),y=165+125*Math.sin(t)
 const color=selected?.ids.includes(l.person.id)||l===peer?'#ebad68':l.long?'var(--accent)':'var(--muted)'
 return <g key={l.person.id} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==='Enter')compare(l.person.id)}} onClick={()=>compare(l.person.id)}>
 <title>{l.person.name} · {l.records.length} 篇 · {l.range}</title>
 <line x1={330} y1={165} x2={x} y2={y} opacity=".42" stroke={color} strokeWidth={Math.min(6,1+l.records.length*.7)}/>
 <circle cx={x} cy={y} r={7} fill={color}/><text x={x} y={y+24}>{l.person.name.slice(0,21)} · {l.records.length}</text></g>
 })}
 <circle cx="330" cy="165" r="14" fill="var(--accent)"/><text x="330" y="199">{center.name.slice(0,24)}</text></svg>}
 <small>选节点查看共同论文 · 显示前 8 位 · 青色表示至少 3 个不同年份有合著，不能据此判断任职。</small>
 <div className="peerlist textChoices">{links.map(l=><button key={l.person.id} className={l===peer?'active':''} onClick={()=>compare(l.person.id)}>{l.person.name}　{l.range} · {l.records.length} 篇 {l.long?'持续合作':''}</button>)}</div>
 <h2>{selected?names(selected.ids):peer?center.name+' × '+peer.person.name:'研究时间线'}</h2>
 {peer&&<button onClick={()=>select(peer.person.id)}>以 {peer.person.name} 为中心 ↗</button>}
 {(peer||selected)&&<button onClick={()=>select(center.id)}>返回个人视角</button>}
 {history&&<div className="memberHistory"><h3>成员合作轨迹</h3>
 <small>统计至少两位组内署名共同出现的论文，排除超过 25 人的署名。持续合作候选需跨至少 3 个发表年份，覆盖 ≥60% 的活跃年份及 ≥50% 的论文。空位表示未收录到合著。</small>
 <div className="matrix"><table><thead><tr><th>署名</th>{history.years.map(y=><th key={y}>{y}</th>)}<th>篇数</th></tr></thead>
 <tbody>{history.members.map(m=><tr key={m.id}><td><button onClick={()=>select(m.id)}>{m.name} {m.stable?'· 持续合作候选':''}</button></td>
 {history.years.map(y=><td key={y} className={m.stable?'stable':''}>{m.years.has(y)?'●':'·'}</td>)}<td>{m.count}</td></tr>)}</tbody></table></div>
 </div>}
 {highlights.length>0&&<details><summary>代表作 · 按个人评级选取</summary>{highlights.map(r=><p key={r.paper._id}>{r.year||'年份未知'}　{r.paper.title}</p>)}</details>}
 <div className="yearbars">{years.map((y,i)=><button key={y} className={year===y?'active':''} onClick={()=>setYear(y===year?-1:y)}>{counts[i]}<i style={{height:6+56*counts[i]/Math.max(...counts)}}/>{y||'未知'}</button>)}</div>
 <small>各发表年份的论文数 · 缺失年份不显示 · 点击年份筛选，再点取消</small>
 <details><summary>团队核对与来源记录 · {notes.length}</summary>
 {notes.map((n:any,i:number)=><p key={i}>{String(n.team)} · {String(n.date)}<br/>{String(n.source)}<br/>{String(n.note)}</p>)}
 <input placeholder="团队名或实验室" value={team} onChange={e=>setTeam(e.target.value)}/>
 <input placeholder="机构官网或成员页 HTTPS 地址" value={source} onChange={e=>setSource(e.target.value)}/>
 <textarea placeholder="列出有证据的成员、任职时间及尚待核实的关系" value={note} onChange={e=>setNote(e.target.value)}/>
 <button disabled={busy||!team.trim()||!note.trim()} onClick={()=>run(async()=>{
 if(new URL(source).protocol!=='https:')throw Error('请填写 HTTPS 来源')
 await persistLibrary({...s,teamNotes:[{key,team,source,note,date:new Date().toLocaleDateString()},...(state.teamNotes||[])]})
 reset();return '已保存个人核对记录'
 })}>保存来源</button></details>
 <h3>{year===-1?'全部年份':year||'未知年份'} · {shown.length} 篇</h3>
 <small>联网核对时仅向 OpenAlex 或 Crossref 发送 DOI，扩展引用时发送作品 ID。机构为发表时署名。</small>
 {shown.slice(0,limit).map(({paper:p,year:y})=><article className="card" key={p._id||p.doi}>
 <div className="networkCaption"> <small>{y||'年份待补'} · {p.rank} · {p.paths.map((v:string[])=>v.at(-1)).join(' / ')}</small>
{(p.doi||p.scholarMeta?.id)&&<ActionMore label={"更多文献操作 · "+p.title}> {p.doi&&<button disabled={busy} onClick={()=>run(()=>verify(p))}>重新核实</button>}
 {p.scholarMeta?.id&&['参考文献','引用它'].map(d=><button key={d} disabled={busy} onClick={()=>run(()=>expandWorks(p,d))}>{d} ↗</button>)}
</ActionMore>}</div>
 <h3><button onClick={()=>showPaper(p)}>{p.title} ↗</button></h3><p>{p.authors.join(' · ')}</p>
 {p.scholarMeta&&<details><summary>{p.scholarMeta.source} · {p.scholarMeta.id} · {p.scholarMeta.at}</summary>{p.scholarMeta.authors.map((a:any,i:number)=><p key={i}>{a.name}　{a.id}　{a.orgs.join(' / ')||'未提供机构'}</p>)}</details>}
 </article>)}
 {shown.length>limit&&<button onClick={()=>more(limit+15)}>显示更多</button>}
 </section></div>{notice&&<output role="status">{notice}</output>}</div>
}
declare function normalName(name:string):string

function useMaintenance(){
 const [,draw]=React.useReducer((n:number)=>n+1,0)
 React.useEffect(()=>{const refresh=()=>draw();document.addEventListener('atlas-maintenance',refresh);return ()=>document.removeEventListener('atlas-maintenance',refresh)},[])
}
function MaintenanceSettings(){
 useMaintenance()
 const [msg,set]=React.useState('')
 const config=s.maintenance||{},history=s.academicHistory||[],now=Date.now()
 const time=(t:number)=>t?new Date(t).toLocaleString():atlasLocale.t('暂无')
 const latest=(k:string)=>s.papers.reduce((t:number,p:any)=>Math.max(t,p.audit?.[k]||0),0)
 async function save(fn:any){
  try{if(pendingWrite||academicRunner.active)throw Error('请等待当前任务完成')
   await persistLibrary(fn());set('已保存');document.dispatchEvent(new Event('atlas-maintenance'))
  }catch(e){set(String(e))}
 }
 const labels:any={scholarMeta:'署名与机构',citationCount:'引用数',referenceWorks:'参考文献',referenceDois:'参考 DOI',venue:'出版物',year:'年份',abstract:'摘要'}
 return <section className="academicSettings"><h3>学者与文献自动维护</h3>
 <p>向 OpenAlex 或 Crossref 查询已收录文献的 DOI，按周复查，优先处理关注对象。无需调用 AI。</p>
 {Object.entries({enabled:'启用后台维护与关注追踪',idle:'仅空闲时核对文献',fill:'补齐缺失的题录与摘要',history:'记录资料变更前的版本'}).map(([key,label])=><label key={key}><input type="checkbox" checked={config[key]!==false} disabled={academicRunner.active} onChange={e=>{const value=e.target.checked;save(()=>({...s,maintenance:{...config,[key]:value}}))}}/>{atlasLocale.t(label)}</label>)}
 <p>上次核对 {time(latest('checked'))} · 最近变更 {time(latest('changed'))}</p>
 <button disabled={academicRunner.active} onClick={()=>maintainAcademics(true)}>立即核对一批（最多 20 篇）</button>
 <p role="status">{msg} {academicRunner.message}</p>
 <details><summary>文献变更历史 · {history.length}</summary>{history.map((r:any,i:number)=><details key={i}><summary>{time(r.at)} · {r.title} · {r.source}</summary>
 {r.delta.map((d:any)=><p key={d.path[0]}>{labels[d.path[0]]} · 原值 {d.path[0]==='scholarMeta'?d.was.authors.map((a:any)=>[a.name,...a.orgs||[]].join(' ')).join(' / '):String(d.was)}</p>)}
 <button disabled={academicRunner.active} onClick={()=>confirm('恢复这些字段并暂停它们的自动更新？')&&save(()=>restoreAcademic(s,r))}>恢复此版本</button></details>)}</details></section>
}
function affiliation(person:any){
 const sig=person.signatures.filter((r:any)=>r.orgs.length).sort((a:any,b:any)=>b.year-a.year)[0]
 return sig?[...new Set(sig.orgs.map(academicOrg))].join(' / ')+(sig.year?' · '+sig.year:''):''
}
function AuthorLinks({paper}:any){
 return <>{paper.authors?.map((name:string,i:number)=><button type="button" className="byAuthor" key={i} onClick={()=>openPaperAuthor(paper,i)}>{name}</button>)}</>
}
function openPaperAuthor(p:any,i:number){
 const row=s.papers.find((x:any)=>x===p||p.uid&&x.uid===p.uid||p.doi&&normDOI(x.doi)===normDOI(p.doi))
 const sig=row&&scholars([row]).works[0]?.signatures.filter((v:any)=>nameToken(v.raw)===nameToken(p.authors[i]))
 if(sig?.length===1)return openDossier(sig[0].id)
 researchDialog('论文署名','researchHome dossier',dialog=><><header><button onClick={()=>dialog.close()}>← 返回</button></header><section><h2>{p.authors[i]}</h2><p>{p.title}</p>尚未关联唯一的本地学者档案。</section></>)
}
