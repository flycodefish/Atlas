const portableFields=['labelCatalog','mapDefinitions','briefing','researchUpdates','portrait','entityIndex','watchDigest','radar','dossiers','opportunities','profiles','folders','personal','teams','teamNotes','step','path','topics','papers','blocked','people','bio','name','role','mode','appearance','batches','suggestions','digest']
function ensureIds(state){
 for(const p of state.papers)if(!p._id)p._id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
 return state
}
function portable(state){
 const data=Object.fromEntries(portableFields.filter(k=>Object.hasOwn(state,k)).map(k=>[k,state[k]]))
 return JSON.stringify({format:'AtlasResearch',version:1,created:new Date().toISOString(),data},(k,v)=>/^(api[_-]?key|secret|password|authorization|token|bound|enabled|base|__proto__|constructor|prototype)$/i.test(k)?undefined:v)
}
function unpack(raw){
 if(raw.length>6500000)throw Error('文件超出当前版本的容量上限')
 const doc=JSON.parse(raw.replace(/^\uFEFF/,''))
 if(doc.format!=='AtlasResearch'||doc.version!==1||!doc.data)throw Error('请使用 Atlas 导出的 .atlas 文件（版本 1）')
 const d=JSON.parse(portable(doc.data)).data
 const str=x=>typeof x==='string',strings=x=>Array.isArray(x)&&x.every(str)
 const path=x=>strings(x)&&x.length>0&&x.every(a=>a.trim())
 const paths=x=>Array.isArray(x)&&x.every(path)
 const check=(ok,field)=>{if(!ok)throw Error('工作空间格式有误 · '+field)}
 check(d.step===5&&path(d.path)&&paths(d.topics)&&strings(d.blocked)&&Array.isArray(d.papers),'基本信息')
 if(d.labelCatalog!==undefined)check(Array.isArray(d.labelCatalog)&&d.labelCatalog.every(x=>x&&['problem','method'].includes(x.kind)&&str(x.name)&&x.name.trim()&&x.name.length<=120&&strings(x.groups)&&x.groups.length>0&&x.groups.length<=(x.kind==='problem'?1:12)&&x.groups.every(v=>v.trim()&&v.length<=120)),'标注分组')
 if(d.mapDefinitions!==undefined)check(Array.isArray(d.mapDefinitions)&&d.mapDefinitions.every(x=>x&&path(x.path)&&str(x.text)&&x.text.length<=600),'方向定义')
 if(d.briefing!==undefined)check(validBriefing(d.briefing),'科研简报')
 if(d.researchUpdates!==undefined){
  const log=d.researchUpdates
  check(log&&strings(log.known)&&Array.isArray(log.rows)&&log.rows.every(r=>r&&[r.paper,r.question,r.stamp].every(str)&&Number.isFinite(r.at)&&typeof r.read==='boolean'&&['待处理','已忽略','已关联'].includes(r.status)&&(r.ai===undefined||validUpdateAI(r.ai))),'研究变化')
 }
 if(d.portrait!==undefined){
  const p=d.portrait
  check(p&&['interests','skills','resources','goal'].every(k=>str(p[k])&&p[k].length<=2000),'个人画像')
  if(p.analysis!==undefined){
   const a=p.analysis
   check(a&&[a.key,a.at,a.model].every(str)&&Array.isArray(a.items)&&a.items.length<=6&&a.items.every(x=>x&&Number.isInteger(x.id)&&x.id>=1&&x.id<=12&&str(x.text)&&x.text.trim()&&x.text.length<=500&&['待审','已采纳','已忽略'].includes(x.status)&&(!x.original||str(x.original))),'画像分析')
  }
 }
 if(d.watchDigest!==undefined)check(str(d.watchDigest),'关注简报')
 if(d.radar!==undefined){
  const v=d.radar
  check(v&&Array.isArray(v.items)&&Array.isArray(v.runs)&&v.items.every(x=>x&&[x.at,x.title,x.doi,x.published].every(str)&&strings(x.from)&&typeof x.unread==='boolean')&&v.runs.every(r=>r&&str(r.at)&&Number.isInteger(r.count)&&strings(r.failed)&&strings(r.done)&&strings(r.skipped)),'关注动态')
 }
 if(d.dossiers)check(Array.isArray(d.dossiers)&&d.dossiers.every(d=>d&&str(d.id)&&typeof d.follow==='boolean'&&str(d.notes)&&Array.isArray(d.facts)&&d.facts.every(f=>f&&[f.kind,f.period,f.value,f.source,f.at].every(str))&&Array.isArray(d.checks)&&d.checks.every(c=>c&&[c.doi,c.at,c.title,c.source,c.status,c.name,c.external,c.orcid].every(str)&&strings(c.orgs))),'学者档案')
 if(d.opportunities)check(Array.isArray(d.opportunities)&&d.opportunities.every(v=>v&&[v.key,v.model,v.at].every(str)&&Number.isInteger(v.skipped)&&Array.isArray(v.items)&&v.items.every(x=>x&&(x.ignored===undefined||typeof x.ignored==='boolean')&&[x.kind,x.question,x.reason,x.caution,x.test].every(str)&&Array.isArray(x.evidence)&&x.evidence.every(e=>e&&str(e.key)&&str(e.quote)))),'研究机会')
 if(d.profiles)check(Array.isArray(d.profiles)&&d.profiles.every(v=>v&&path(v.path)&&[v.key,v.model,v.at,v.scope].every(str)&&Array.isArray(v.items)&&v.items.every(x=>x&&[x.text,x.quote,x.title,x.key].every(str)&&(!x.original||str(x.original)))),'方向综述')
 check(paths(d.folders||[]),'地图节点')
 check(Array.isArray(d.teamNotes||[]),'团队记录')
for(const n of d.teamNotes||[])check(n&&[n.team,n.source,n.key,n.note,n.date].every(str),'团队记录')
if(d.teams){
 check(validTeams(d.teams),'团队与更新记录')
 for(const t of d.teams)if(t.insight){
  const v=t.insight
  check([v.key,v.model,v.at].every(str)&&Array.isArray(v.items)&&v.items.every(x=>x&&[x.kind,x.text,x.status].every(str)&&Array.isArray(x.evidence)&&x.evidence.every(e=>e&&[e.key,e.quote,e.title].every(str))),'团队分析')
 }
}
if(d.personal){
 check(Array.isArray(d.personal),'个人记录')
 const used=new Set()
 for(const r of d.personal){
  check(r&&path(r.path)&&Number.isInteger(r.level)&&r.level>=0&&r.level<=5&&Array.isArray(r.entries)&&!used.has(JSON.stringify(r.path)),'认知标注')
  used.add(JSON.stringify(r.path))
  for(const e of r.entries){
   if(e?.questionEvidence!==undefined)check(Array.isArray(e.questionEvidence)&&e.questionEvidence.length<=8&&e.questionEvidence.every(v=>v&&[v.id,v.stamp,v.quote].every(str)),'问题依据')
   check(e&&(e.opportunityRef===undefined||str(e.opportunityRef))&&[e.id,e.title,e.body,e.next,e.stage,e.created,e.updated].every(str)&&e.id&&!used.has(e.id)&&strings(e.refs)&&['研究笔记','研究想法','待解问题','个人成果'].includes(e.kind)&&['','待验证','验证中','已验证','已搁置'].includes(e.stage),'研究笔记')
   used.add(e.id)
  }
 }
}
const ids=new Set()
 for(const p of d.papers){
  check(p&&str(p.title)&&p.title.trim()&&strings(p.authors)&&paths(p.paths)&&['核心','重要','相关','候选'].includes(p.rank),'文献')
  check(str(p._id)&&/^[a-f0-9]{32}$/.test(p._id)&&!ids.has(p._id),'文献 ID')
  if(p.removedLineage)check(Array.isArray(p.removedLineage)&&p.removedLineage.every(l=>l&&[l.target,l.kind,l.note].every(str)),'历史方法关联')
 if(p.lineage)check(Array.isArray(p.lineage)&&p.lineage.every(x=>x&&str(x.target)&&str(x.note)&&['继承','改进','交叉','竞争'].includes(x.kind)),'方法关联')
  if(p.analysis)check(Array.isArray(p.analysis.fields)&&p.analysis.fields.every(x=>x&&[x.label,x.text,x.quote,x.status].every(str)&&(!x.original||str(x.original)))&&str(p.analysis.key)&&str(p.analysis.model),'论文分析')
  if(p.analysis){
  const a=p.analysis
  check(a.fields.every(f=>['已采纳','待审','已忽略'].includes(f.status)&&(!('basis' in f)||['作者明示','AI 推断','个人判断'].includes(f.basis))&&(!('reason' in f)||str(f.reason))&&(f.basis!=='AI 推断'||f.reason?.trim())),'假设与局限来源')
  if(a.unstated!==undefined)check(strings(a.unstated)&&a.unstated.every(label=>['关键假设','主要局限'].includes(label)&&!a.fields.some(f=>f.label===label)),'摘要未提及项')
  if(a.boundaryModel!==undefined)check(str(a.boundaryModel)&&str(a.boundaryAt),'补查记录')
 }
 if(p.referenceDois)check(strings(p.referenceDois),'参考文献 DOI')
 if(p.concepts)check(strings(p.concepts.problem)&&strings(p.concepts.method),'问题与技术标注')
 if(p.identityEdits)check(Array.isArray(p.identityEdits)&&p.identityEdits.every(v=>v&&Number.isInteger(v.index)&&p.authors[v.index]===v.raw&&[v.raw,v.name,v.id,v.at,v.note].every(str)&&(!v.orgs||strings(v.orgs))),'身份校正')
 if(p.scholarMeta){
 const m=p.scholarMeta
 check([m.source,m.at,m.id].every(str)&&Array.isArray(m.authors)&&m.authors.every(a=>a&&str(a.id)&&str(a.name)&&(!a.orcid||str(a.orcid))&&strings(a.orgs)),'署名')
}
check(Array.isArray(p.citationLinks||[])&&(p.citationLinks||[]).every(l=>l&&str(l.direction)&&str(l.title)),'引用')
ids.add(p._id)
 }
 check(Array.isArray(d.batches||[])&&Array.isArray(d.suggestions||[]),'分析记录')
 for(const b of d.batches||[])check(path(b.path)&&strings(b.refs)&&str(b.name)&&str(b.date),'导入批次')
 for(const q of d.suggestions||[])check(path(q.path)&&strings(q.ids)&&str(q.name)&&str(q.why)&&str(q.model)&&str(q.id)&&['已采纳','待审','已忽略'].includes(q.status),'审核记录')
 if(d.appearance){
  const a=d.appearance
  if(a.drawerTransparency!==undefined)check(Number.isInteger(a.drawerTransparency)&&a.drawerTransparency>=0&&a.drawerTransparency<=80,'侧边栏透明度')
  check(['density','speed'].every(k=>Number.isFinite(a[k])&&a[k]>=.5&&a[k]<=2)&&str(a.theme),'外观')
 }
 for(const q of d.suggestions||[]){
  if(q.basis!==undefined)check(['论文明示','AI 推测'].includes(q.basis),'研究问题来源')
  if(q.evidence!==undefined)check(Array.isArray(q.evidence)&&q.evidence.every(e=>e&&str(e.id)&&str(e.quote)&&['摘要','标题'].includes(e.source)),'建议依据')
 }
 for(const q of d.suggestions||[])if(q.added!==undefined)check(strings(q.added),'建议归属')
 for(const entry of [...(d.suggestions||[]),...(d.batches||[]),...(d.personal||[]).flatMap(r=>r.entries)])if(entry.removedRefs!==undefined)check(strings(entry.removedRefs),'历史引用')
 if(typeof reconcileLibrary==='function'){reconcileLibrary(d);indexEntities(d)}
 return ensureIds({...d,base:'https://api.openai.com/v1',model:'',enabled:false})
}
async function exportSpace(){
 try{
  const raw=portable(ensureIds(s))
  unpack(raw)
  if(await send('export',raw)==='ok')notify('工作空间已导出 · 不含 API 配置')
 }catch(e){notify(e.message)}
}
function chooseSpace(){
 const file=document.createElement('input')
 file.type='file';file.accept='.atlas'
 file.onchange=async()=>{
  try{
   const f=file.files[0]
   if(!f)return
   if(f.size>26000000)throw Error('文件过大，请检查格式')
   const next=unpack(await f.text())
   if(!confirm('导入 '+f.name+'？\n'+next.papers.length+' 篇文献 · '+next.topics.length+' 条关注路径 · '+(next.suggestions||[]).length+' 条 AI 建议\n将替换本机当前工作空间，保留一次回退。API 需要重新配置。'))return
   await send('restore',snapshotData(next))
   location.reload()
  }catch(e){notify(e.message)}
 }
 file.click()
}
async function undoSpace(){
 try{
  if(await send('backup-available')!=='1')return notify('暂无导入前的工作空间')
  if(!confirm('切换到上一次导入前的工作空间？当前内容将成为可切回的记录。切换后请重新配置 AI。'))return
  await send('undo')
  location.reload()
 }catch(e){notify(e.message)}
}
function syncDirection(base,local,remote,empty,cloudBase=base){
 if(!remote)return base?'conflict':'upload'
 if(remote===local)return 'equal'
 if(!base)return empty?'download':'conflict'
 if(local===base)return remote===cloudBase?'unchanged':'download'
 return remote===cloudBase?'upload':'conflict'
}
function syncPayload(state){
 const data=JSON.parse(portable(state)).data
 // Navigation within the same map should not count as an edit.
 data.path=data.path.slice(0,1)
 return JSON.stringify(data)
}
async function syncFingerprint(payload){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload))
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
function syncRestore(local,remote){
 const next={...local}
 for(const key of portableFields)delete next[key]
 for(const key of portableFields)if(Object.hasOwn(remote,key))next[key]=remote[key]
 return next
}
