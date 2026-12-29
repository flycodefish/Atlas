type Role={at?:string;id:string;name:string;role:string;source:string}
type Lab={key:string;ids:string[];name:string;institution:string;leader:string;site:string;follow:boolean;roles:Role[];checked:string;history:{at:string;source:string;text:string;unread:boolean}[]}
declare function teamUnread(state:unknown):number
declare function newTeam(graph:ResearchGraph,ids:string[]):Lab
declare function journal(t:Lab,source:string,text:string,notify?:boolean):void
declare function checkTeam(state:unknown,key:string):Promise<number>
let jumpTeam:null|(()=>void)=null
let labKey='',labView='概览'
function refreshBadge(){
 window.dispatchEvent(new Event('atlas-unread'))
 if(document.getElementById('bar'))ReactDOM.render(<Chrome ready={s.step>=5}/>,document.getElementById('bar'))
}
function openTeam(ids:string[]){
 labKey=JSON.stringify([...ids].sort());labView='概览';if(jumpTeam)jumpTeam();else{tab='团队';render()}
}
function Teams(){
 const state:any=s
 const [version,bump]=React.useState(0)
 const [filter,find]=React.useState('')
 const [info,status]=React.useState('')
 const [busy,lock]=React.useState(false)
 const [person,focus]=React.useState('')
 const [stamp,slide]=React.useState(0)
 const [following,onlyFollowed]=React.useState(false)
 const [edit,editLab]=React.useState(false)
 const graph=React.useMemo(()=>scholars(state.papers),[state.papers])
 const groups=React.useMemo(()=>recurringGroups(graph).groups,[graph])
 const saved:Lab[]=state.teams||[]
 const book=new Map(saved.map(t=>[t.key,t]))
 for(const g of groups){
  const t=newTeam(graph,g.ids)
  if(!book.has(t.key))book.set(t.key,t)
 }
 if(labKey&&!book.has(labKey)){
  const requested=JSON.parse(labKey)
  if(requested.length>1&&requested.every((id:string)=>graph.people.has(id)))book.set(labKey,newTeam(graph,requested))
 }
 const labs=[...book.values()].sort((a,b)=>Number(b.follow)-Number(a.follow))
 const lab=book.get(labKey)||labs[0]
 const network=React.useMemo(()=>labView==='合作网络'?academicNetwork(graph,'团队',Array.from(book.values())):null,[graph,labView,saved,labKey])
 if(!lab)return <><p>暂未发现重复合作。导入至少两篇有共同作者的文献后，Atlas 会为合作群体生成主页。</p><button onClick={()=>{tab='导入';render()}}>导入文献 →</button></>
 const history=teamHistory(graph,lab.ids)
 const years=history.years
 const members=history.members
 const records=history.records
 const methods=Array.from(conceptIndex(records.map(r=>r.paper),state.suggestions,[],false).nodes.values()).filter((c:any)=>c.kind==='method').sort((a:any,b:any)=>b.papers.size-a.papers.size)
 const match=interestEvidence(records,state.topics)
 const latest=[...records].sort((a,b)=>b.year-a.year)
 const recent=records.filter(r=>r.year>=new Date().getFullYear()-2)
 const trends=interestEvidence(recent,state.topics)
 const year=years.includes(stamp)?stamp:years.at(-1)
 const active=records.filter(r=>r.year===year)
 const main=members.find(m=>m.id===person)||members[0]
 const isSaved=saved.some(t=>t.key===lab.key)
 const fmt=(at:string)=>new Date(at).toLocaleString('zh-CN',{hour12:false})
 function update(){bump(version+1);refreshBadge()}
 function view(v:string){labView=v;status('');update()}
 function select(t:Lab,v='概览'){labKey=t.key;focus('');slide(0);editLab(false);view(v)}
 function change(fn:(t:Lab)=>void){
  const next=structuredClone(state)
  next.teams||=[]
  labKey=lab.key
  if(!isSaved)next.teams.push(structuredClone(lab))
  const target=next.teams.find((t:Lab)=>t.key===lab.key)
  fn(target)
  const started=target.follow&&!lab.follow
  lock(true)
  persistLibrary(next,['学者与团队','更新团队资料或关注状态']).then(()=>{editLab(false);status('已保存');update();if(started)queueWatch()}).catch(e=>status(String(e))).finally(()=>lock(false))
 }
 function field(e:HTMLFormElement,k:string){return String(new FormData(e).get(k)||'').trim()}
 function topics(rows:Study[]){
  const bag=new Map<string,number>()
  for(const r of rows)for(const name of new Set<string>(r.paper.paths.map((p:string[])=>p.at(-1))))bag.set(name,(bag.get(name)||0)+1)
  return [...bag].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([name,count])=><span key={name} className="tag">{name} · {count}</span>)
 }
 function works(rows:Study[]){return rows.map(r=><article key={r.paper._id} className="card"><small>{r.year||'年份待补'}　·　{r.paper.rank}　·　{r.paper.venue}</small><h3><button onClick={()=>showPaper(r.paper)}>{r.paper.title} ↗</button></h3><small>{r.paper.authors.join(' · ')}</small></article>)}
 const highlights=records.filter(r=>['核心','重要'].includes(r.paper.rank)).sort((a,b)=>Number(b.paper.rank==='核心')-Number(a.paper.rank==='核心')||b.year-a.year)
 const unread=lab.history.filter(e=>e.unread).length
 const adjacent=members.filter(m=>m.id!==main?.id).map(m=>({...m,n:records.filter(r=>r.ids.has(m.id)&&r.ids.has(main.id)).length})).filter(m=>m.n).sort((a,b)=>b.n-a.n)
 return <div className="labs">
 <div className="atlasPeople"><aside><input placeholder="筛选团队或成员" value={filter} onChange={e=>find(e.target.value)}/>
 <button aria-pressed={following} className={following?"active":""} onClick={()=>onlyFollowed(!following)}>只看关注 · {labs.filter(t=>t.follow).length}</button>
 <div className="roll">{labs.filter(t=>!following||t.follow).filter(t=>[t.name,...t.ids.map(id=>graph.people.get(id)?.name||id)].join(' ').toLowerCase().includes(filter.toLowerCase())).map(t=>{
 const n=t.history.filter(h=>h.unread).length
 return <button key={t.key} disabled={busy} className={t.key===lab.key?'active':''} onClick={()=>select(t,n?'日志':'概览')}>{t.follow?'★ ':''}{t.name}{n>0&&<b className="badge">{n}</b>}</button>
 })}</div><small>仅关注的团队提示未读。团队由重复署名推测，成员身份需另行核对。</small></aside>
 <section key={lab.key}>
 <div className="eyebrow">{lab.site?'个人维护 · 已附来源':'重复合作线索'}　 /　{records.length} 篇</div>
 <div className="profileHead"><h2>{lab.name}</h2><div className="profileCommands"><ProfileFollow kind="团队" active={!!lab.follow} busy={busy} toggle={()=>change(t=>{t.follow=!t.follow;journal(t,'个人操作',t.follow?'开始关注':'取消关注')})}/>
 <ActionMore label="更多团队操作">
 <button onClick={()=>editLab(!edit)}>编辑资料</button>
 {lab.follow&&<button title="使用最多 8 个作者 ID 从 OpenAlex 查询最近 50 项成果" disabled={busy||watchRunning} onClick={async()=>{
 lock(true);status('正在检查…')
 try{const n=await checkTeam(state,lab.key);status('发现 '+n+' 篇新候选');update()}catch(e){status(String(e))}finally{lock(false)}
 }}>检查更新</button>}
 </ActionMore></div></div>
 <p className="profileMeta">{lab.institution||"机构待核对"}　·　负责人 {lab.leader||"待核对"} {lab.site}</p>
 <p><small>最近变更　{lab.history.length?fmt(lab.history[0].at):'暂无'}　·　上次联网检查　{lab.checked?fmt(lab.checked):'未检查'}</small></p>
 {info&&<output>{info}</output>}
 {edit&&<form onSubmit={e=>{
 e.preventDefault();const form=e.currentTarget
 const patch={name:field(form,'name'),leader:field(form,'leader'),institution:field(form,'institution'),site:field(form,'site')}
 if(!patch.name)return
 change(t=>{
 const diff=(Object.keys(patch) as (keyof typeof patch)[]).filter(k=>patch[k]!==t[k]).map(k=>({name:'名称',institution:'机构',leader:'负责人',site:'官网'}[k])+' · '+(t[k]||'空')+' → '+(patch[k]||'空'))
 if(diff.length){Object.assign(t,patch);journal(t,'个人编辑',diff.join('\n'))}
 })
 }}>
 <input name="name" required defaultValue={lab.name} placeholder="团队名称"/>
 <input name="institution" defaultValue={lab.institution} placeholder="所属机构"/>
 <input name="leader" defaultValue={lab.leader} placeholder="负责人"/>
 <input name="site" type="url" pattern="https://.+" defaultValue={lab.site} placeholder="官网 https://…"/>
 <button disabled={busy} className="primary">保存资料</button></form>}
 <div className="labTabs textNav">{['概览','关系','演化','日志','成果','合作网络','AI 分析'].map(v=><button key={v} className={labView===v?'active':''} onClick={()=>view(v)}>{v==='关系'?'成员关系':v==='演化'?'研究演进':v==='日志'?'来源与日志':v==='成果'?'代表成果':atlasLocale.t(v)}{v==='日志'&&unread?' · '+unread:''}</button>)}</div>
 {labView==='AI 分析'&&<LabAnalysis key={lab.key} {...{lab,records,busy,lock,change,update}}/>}
 {lab.follow&&(labView==='概览'||labView==='日志')&&<ObservationPanel id={'team:'+lab.key} label="分级更新"/>}
 {labView==='概览'&&<>
 {lab.insight?.key===contentKey(JSON.stringify(opportunityInput(labSamples(records))))&&lab.insight.items.filter((v:any)=>v.status==='已采纳').map((v:any)=><div key={v.kind}><h3>{v.kind} · 已审核</h3><p>{v.text}</p><button onClick={()=>view('AI 分析')}>核对依据 ↗</button></div>)}
 <div className="labMetrics"><div><strong>{records.length}</strong>合作论文</div><div><strong>{members.filter(m=>m.stable).length}</strong>持续合作候选</div><div><strong>{years.length}</strong>活跃年份</div><div><strong>{years.at(-1)||'—'}</strong>最近发表</div></div>
 <h3>与我的关注方向</h3>
 <p>{match.hits} / {match.total} 篇涉及关注路径，近三个自然年 {trends.hits} / {recent.length} 篇。按本地论文路径去重统计。</p>
 {match.matches.map((m:any)=><details key={JSON.stringify(m.path)}><summary>{m.path.join(' › ')} · {m.rows.length} 篇</summary>{works(m.rows)}</details>)}
 {!!records.length&&<button onClick={()=>openAssistant({name:lab.name,papers:latest.map(r=>r.paper)})}>✦ 根据团队论文提问</button>}
 {(state.teamNotes||[]).filter((n:any)=>n.key===lab.key).map((n:any,i:number)=><article className="card" key={i}><small>个人核对 · {n.date}</small><p>{n.team} · {n.note}<br/>{n.source}</p></article>)}
 <h3>研究方向</h3>{topics(records)}
 <h3>技术路线</h3>
 {methods.length?methods.map((c:any)=><details key={c.id}><summary>{c.name} · {c.papers.size} 篇</summary>{works(records.filter(r=>c.papers.has(r.paper)))}</details>):<small>当前没有技术路线标注。可在论文分析中审核提取结果。</small>}
 <h3>最近发表</h3>{works(latest.filter(r=>r.year).slice(0,3))}
 <h3>合作人员</h3><div className="textChoices">{members.map(m=><button key={m.id} onClick={()=>{focus(m.id);view('关系')}}>{m.name} · {lab.roles.find(r=>r.id===m.id)?.role||(m.stable?'持续合作候选':'共同署名')}</button>)}</div>
 {lab.roles.map(r=><p key={r.id}>{r.name} · {r.role}<br/><small>{r.source||'个人判断，未附来源'}　{r.at?fmt(r.at):''}</small></p>)}
 <h3>{highlights.length?'代表作 · 按个人评级':'近期收录作品 · 按发表年份'}</h3>{works((highlights.length?highlights:[...records].sort((a,b)=>b.year-a.year)).slice(0,5))}
 </>}
 {labView==='关系'&&main&&<>
  <h3>{main.name} · {main.count} 篇</h3>
 <button onClick={()=>openDossier(main.id)}>学者档案 ↗</button>
 <button onClick={()=>window.dispatchEvent(new CustomEvent('atlas-scholar',{detail:main.id}))}>查看学者与署名 ↗</button>
 <p>{main.stable?'持续合作候选':'共同署名'} · {main.years.size} 个发表年份。身份标注由用户维护。</p>
 <div className="textChoices">{members.map(m=><button className={m.id===main.id?'active':''} key={m.id} onClick={()=>focus(m.id)}>{m.name}</button>)}</div>
 <svg className="orbits" viewBox="0 0 660 330">{adjacent.slice(0,8).map((m,i)=>{
 const angle=i*2*Math.PI/Math.min(8,adjacent.length),x=330+210*Math.cos(angle),y=165+124*Math.sin(angle)
 return <g key={m.id} onClick={()=>focus(m.id)}><line x1={330} y1={165} x2={x} y2={y} stroke="var(--accent)" opacity=".45" strokeWidth={Math.min(6,m.n)}/><circle cx={x} cy={y} r="8" fill="var(--accent)"/><text x={x} y={y+24}>{m.name.slice(0,19)} · {m.n}</text></g>
 })}<circle cx={330} cy={165} r="14" fill="var(--accent)"/><text x={330} y={200}>{main.name}</text></svg>
 <form key={main.id} onSubmit={e=>{
 e.preventDefault();const role=field(e.currentTarget,'role'),source=field(e.currentTarget,'source')
 change(t=>{
 const old=t.roles.find(a=>a.id===main.id)
 if((old?.role||'')===role&&(old?.source||'')===source)return
 t.roles=t.roles.filter(a=>a.id!==main.id)
 if(role)t.roles.push({id:main.id,name:main.name,role,source,at:new Date().toISOString()})
 journal(t,'个人核对',main.name+' · '+(old?.role||'未标注')+' → '+(role||'未标注')+' '+source)
 })
 }}>
 <select name="role" defaultValue={lab.roles.find(r=>r.id===main.id)?.role||''}><option value="">未标注</option>{['负责人','常驻成员','当前成员','历史成员','外部合作者','博士生','博士后','教师','非本团队'].map(r=><option key={r} value={r}>{atlasLocale.t(r)}</option>)}</select>
 <input name="source" type="url" pattern="https://.+" defaultValue={lab.roles.find(r=>r.id===main.id)?.source||''} placeholder="成员页或个人主页 https://…"/>
 <button disabled={busy} className="primary">保存身份标注</button></form>
 {works(records.filter(r=>r.ids.has(main.id)).slice(0,6))}</>}
 {labView==='演化'&&(year?<><h2>{year} · {active.length} 篇</h2>
 <input type="range" aria-label="选择发表年份" min={0} max={years.length-1} value={years.indexOf(year)} onChange={e=>slide(years[Number(e.target.value)])}/>
 <div className="row">{years.map(y=><button className={year===y?'active':''} key={y} onClick={()=>slide(y)}>{y}</button>)}</div>
 <div className="labTimeline">{years.map((y,i)=>{
 const list=records.filter(r=>r.year===y)
 const before=new Set(i?records.filter(r=>r.year===years[i-1]).flatMap(r=>Array.from(r.ids)):[])
 const ids=Array.from(new Set(list.flatMap(r=>Array.from(r.ids))))
 return <div key={y} className={y===year?'current':''}><button onClick={()=>slide(y)}>{y} · {list.length} 篇</button>
 {topics(list)}
 <p>本年署名 {ids.length} 人{i?' · 与上一有记录年份重复 '+ids.filter(id=>before.has(id)).length+' 人':''}</p></div>
 })}</div>
 <h3>当年方向与署名</h3>{topics(active)}
 <p>{members.filter(m=>m.years.has(year)).map(m=>m.name).join(' · ')}</p>
 <div className="matrix"><table><thead><tr><th>发表年份</th>{years.map(y=><th key={y}>{y}</th>)}</tr></thead><tbody>{members.map(m=><tr key={m.id}><td>{m.name}</td>{years.map(y=><td key={y} className={year===y?'stable':''}>{m.years.has(y)?'●':'·'}</td>)}</tr>)}</tbody></table></div>
 <small>圆点表示本地文献中出现过该署名，不代表入职或离职。</small>{works(active)}</>:<p>暂无可核对年份。</p>)}
 {labView==='成果'&&<>
 <h3>代表性工作 · 本地核心与重要评级</h3>
 {highlights.length?works(highlights):<p>尚未标为核心或重要。</p>}
 <h3>发表时间线</h3>
 {[...years].reverse().map(y=><details key={y}><summary>{y} · {records.filter(r=>r.year===y).length} 篇</summary>{works(records.filter(r=>r.year===y))}</details>)}
 {works(records.filter(r=>!r.year))}</>}
 {labView==='合作网络'&&<>
 <button className="primary" onClick={()=>networkPanel(state.papers,'团队',lab.key)}>展开团队网络 ↗</button>
 <button onClick={()=>networkPanel(records.map(r=>r.paper),'机构')}>机构网络 ↗</button>
 <h3>跨组合作线索</h3>
 <small>同篇中每组至少两位署名，双方各有独立署名。重叠群体可能属于同一实验室。</small>
 {!network?.nodes.get(lab.key)?.peers.size&&<p>当前没有足够的跨组证据。</p>}
 {Array.from(network?.nodes.get(lab.key)?.peers||[]).map(([id,l]:any)=><details key={id}><summary>{network.nodes.get(id).name} · {l.records.length} 篇</summary><button onClick={()=>openTeam(network.nodes.get(id).ids)}>团队主页 ↗</button>{works(l.records)}</details>)}
 <h3>组外共同署名</h3>
 {members.filter(m=>!lab.ids.includes(m.id)).map(m=><button key={m.id} onClick={()=>{focus(m.id);view('关系')}}>{m.name} · {m.count} 篇</button>)}</>}
 {labView==='日志'&&<>
 <h3>资料来源</h3><p>官网　{lab.site||'尚未记录'}</p>
 {lab.roles.map(r=><p key={r.id}>{r.name} · {r.role} · {r.source||'人工记录，未附来源'}　{r.at?fmt(r.at):''}</p>)}
 <h3>更新日志</h3>
 <p>保留最近 100 条 · 以本地时间显示</p>
 {unread>0&&<button disabled={busy} onClick={()=>change(t=>t.history.forEach(h=>h.unread=false))}>标记全部已读</button>}
 {!lab.history.length&&<p>关注后，收录变化会在此显示。</p>}
 {lab.history.map((h,i)=><article className="card" key={i}><small>{h.unread?'● 未读　':''}{fmt(h.at)}　/　{h.source}</small><p>{h.text}</p></article>)}
 </>}
 </section></div></div>
}



