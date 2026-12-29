// Periodic observations never change a person's identity, membership or bibliography.
const trackDay=86400000
function monitorKey(t){return t.key?'team:'+t.key:'author:'+t.members[0].id}
function nextMonitorMonth(at){
 const d=new Date(at),day=d.getDate()
 d.setDate(1);d.setMonth(d.getMonth()+2);d.setDate(0);d.setDate(Math.min(day,d.getDate()))
 return +d
}
function monitorSites(state,t){
 const urls=new Set()
 const add=url=>{const link=newsLink(url);if(link&&link.length<=1000)urls.add(link)}
 if(t.key)add(state.teams.find(v=>v.key===t.key)?.site)
 for(const d of state.dossiers||[]){
  if(!t.members.some(m=>m.id===d.id||m.author===d.id))continue
  for(const f of d.facts||[])if(f.kind==='个人主页')add(newsLink(f.value)||f.source)
 }
 return [...urls]
}
function monitorPlan(state,t,now,force=false){
 const key=monitorKey(t),old=state.observations?.[key]||{}
 const sites=monitorSites(state,t)
 const ids=t.ids.slice().sort().join(',')
 const different=ids!==old.ids
 const due=(field,period)=>force||!old[field]||now>=period(old[field])
 const week=t.ready&&(different||due('week',v=>v+7*trackDay))
 const month=t.ready&&(different||due('month',nextMonitorMonth))
 const pages=sites.length>0&&(JSON.stringify(sites)!==old.siteKey||due('pages',nextMonitorMonth))
 const team=t.key&&state.teams.find(v=>v.key===t.key)
 const sources=team?opportunityInput(labSamples(t.records)):[]
 const sample=team?contentKey(JSON.stringify(sources)):''
 const analyze=team&&state.autoTeamAI&&sources.length>=2&&old.sample&&old.sample!==sample&&team.insight?.key!==sample&&team.autoDraft?.key!==sample
 const pending=week||month||pages||!sites.length&&old.sites?.length||analyze||team&&old.sample!==sample
 return {force,key,old,sites,ids,week,month,pages,team,sample,sources,analyze,pending:pending&&(force||!(old.retry>now))}
}
function monitorDiff(before,after){
 if(!before)return []
 const messages=[]
 for(const [k,v] of Object.entries(after)){
  const a=before[k]
  if(a===undefined)messages.push('新增 '+v.label+' · '+v.value)
  else if(a.value!==v.value)messages.push(v.label+' · '+a.value+' → '+v.value)
 }
 return messages
}
function trackedWorks(rows,t){
 const unique=new Map()
 for(const w of rows){
  const id=oaId(w.id,'W')
  const core=new Set((w.authorships||[]).map(a=>oaId(a.author?.id,'A')).filter(id=>t.ids.includes(id)))
  if(id&&core.size>=(t.key?2:1))unique.set(id,w)
 }
 return [...unique.values()].sort((a,b)=>String(b.publication_date).localeCompare(String(a.publication_date))).slice(0,50)
}
function monitorThemes(rows){
 const counts=new Map()
 for(const w of rows){
  const label=w.primary_topic?.display_name
  if(label)counts.set(label,(counts.get(label)||0)+1)
 }
 return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5).map(([k,n])=>k+' × '+n)
}
function monitorPage(html){
 const plain=abstractText(html.slice(0,1500000).replace(/<!--[\s\S]*?-->|<(script|style|nav|footer|aside|form|noscript|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ').replace(/<\/?(?:li|p|div|br|h[1-6]|tr|section)\b[^>]*>/gi,'\n'))
 const lines=[...new Set(plain.split('\n').map(v=>v.replace(/\s+/g,' ').trim()).filter(v=>v.length>=3&&!/cookie policy|privacy policy|last updated|copyright|访问量/i.test(v)))].slice(0,500)
 if(!lines.length||/captcha|just a moment|access denied|verify you are human/i.test(lines.slice(0,3).join(' ')))throw Error('未获得有效公开正文')
 return {hash:contentKey(lines.join('\n')),lines:lines.map(v=>contentKey(v)),text:lines}
}
async function inspectTarget(state,t,plan,now,api){
 const {old,ids,sites,week,month,pages,sample,sources,team}=plan
 const next={...old,ids,errors:[],retry:0},changes=[]
 const error=(where,e)=>next.errors.push(where+' · '+String(e?.message||e).slice(0,95))
 const previous=old.ids===ids?old:{}
 if(!sites.length){next.sites=[];next.siteKey='[]';next.pages=0}
 if(old.ids!==ids){next.week=next.month=0;next.metrics={};next.people={};next.themes=[]}
 let important=false,draft
 if(week||month){
  const people={},metrics={},raw=[]
  let authorsOK=true,worksOK=true
  for(const id of t.ids){
   try{
    const a=await api.author(id)
    if(oaId(a.id,'A')!==id||!Number.isFinite(a.cited_by_count))throw Error('作者数据不完整')
    metrics[id]={label:a.display_name||id,value:a.cited_by_count,url:'https://openalex.org/'+id}
    const orgs=(a.last_known_institutions||[]).map(o=>o.display_name).filter(Boolean).sort()
    if(orgs.length)people[id]={label:a.display_name||id,value:orgs.join(' / '),url:'https://openalex.org/'+id}
   }catch(e){authorsOK=false;error(id,e)}
  }
  for(let i=0;i<t.ids.length;i+=8){
   try{
    const data=await api.works('authorships.author.id:'+t.ids.slice(i,i+8).join('|'))
    raw.push(...data.results)
   }catch(e){worksOK=false;error('近期成果',e)}
  }
  const rows=trackedWorks(raw,t)
  if(week){
   const have=new Set(rows.map(w=>normDOI(w.doi)))
   const extra=[...new Set(t.records.map(r=>normDOI(r.paper.doi)).filter(d=>/^10\.\d+\/[^|\s,]+$/.test(d)&&!have.has(d)))]
   const local=[]
   let localOK=true
   for(let i=0;i<extra.length;i+=15){
    try{
     const chunk=extra.slice(i,i+15)
     const data=await api.works('doi:'+chunk.map(d=>encodeURIComponent(d)).join('|'))
     local.push(...data.results.filter(w=>chunk.includes(normDOI(w.doi))))
    }catch(e){localOK=false;error('已收录论文',e)}
   }
   for(const w of [...rows,...local]){
    const id=oaId(w.id,'W')
    if(id&&Number.isFinite(w.cited_by_count))metrics[id]={label:String(w.title||id).slice(0,220),value:w.cited_by_count,url:'https://openalex.org/'+id}
   }
   const diff=monitorDiff(previous.metrics,metrics)
   if(diff.length)changes.push('引用量 · '+diff.slice(0,6).join('；')+(diff.length>6?' 等 '+diff.length+' 项':''))
   next.metrics=authorsOK&&worksOK&&localOK?metrics:{...previous.metrics,...metrics}
   if(worksOK){
    const themes=monitorThemes(rows)
    if(previous.themes?.length&&themes.length&&themes.join()!==previous.themes.join()){
     changes.push('近期方向 · '+previous.themes.slice(0,3).join('、')+' → '+themes.slice(0,3).join('、'))
     important=previous.themes[0].split(' × ')[0]!==themes[0].split(' × ')[0]
    }
    if(themes.length||!previous.themes)next.themes=themes
    next.evidence=rows.slice(0,8).map(w=>({title:w.title,topic:w.primary_topic?.display_name,url:'https://openalex.org/'+oaId(w.id,'W')}))
   }
   if(authorsOK&&worksOK&&localOK)next.week=now
  }
  if(month){
   for(const w of rows)for(const a of w.authorships||[]){
    const id=oaId(a.author?.id,'A')
    if(!id||t.ids.includes(id))continue
    const k='peer:'+id
    if(!people[k])people[k]={label:a.author.display_name||id,value:0,url:'https://openalex.org/'+oaId(w.id,'W')}
    people[k].value++
   }
   for(const k in people)if(k.startsWith('peer:')&&people[k].value<2)delete people[k]
   if(authorsOK&&worksOK){
    const diff=monitorDiff(previous.people,people)
    if(previous.people&&rows.length)for(const k in previous.people)if(k.startsWith('peer:')&&!people[k])diff.push('近期样本不再重复出现 · '+previous.people[k].label)
    if(diff.length)changes.push('署名机构与重复合作线索 · '+diff.slice(0,8).join('；'))
    next.people=people;next.month=now
   }
  }
 }
 if(pages){
  next.sites=[];next.siteKey=JSON.stringify(sites)
  let ok=true
  for(const url of sites){
   const prior=old.sites?.find(v=>v.url===url)
   try{
    const page=monitorPage(await api.page(url))
    const mentioned=t.members.filter(m=>m.name.length>=2&&page.text.some(line=>line.toLowerCase().includes(m.name.toLowerCase()))).map(m=>m.name)
    if(prior?.mentioned){
     const added=mentioned.filter(v=>!prior.mentioned.includes(v)),removed=prior.mentioned.filter(v=>!mentioned.includes(v))
     if(added.length||removed.length)changes.push('主页姓名线索（待核对） · '+[added.length?'新出现 '+added.join('、'):'',removed.length?'本次未见 '+removed.join('、'):''].filter(Boolean).join('；')+' · '+url)
    }
    if(prior&&prior.hash!==page.hash){
     const added=page.text.filter((_,i)=>!prior.lines.includes(page.lines[i])).slice(0,3)
     const removed=prior.lines.filter(h=>!page.lines.includes(h)).length
     changes.push('网页变化 · '+url+' · '+(added.join(' / ').slice(0,240)||'内容顺序或文字变化')+' · 移除 '+removed+' 段')
    }
    next.sites.push({url,mentioned,hash:page.hash,lines:page.lines,at:now})
   }catch(e){ok=false;if(prior)next.sites.push(prior);error(url,e)}
  }
  next.pages=ok?now:0
 }
 if(team){
  const changed=important||plan.analyze||plan.force&&old.pendingAI
  next.sample=sample
  next.pendingAI=!!old.pendingAI&&old.sample===sample
  if(state.autoTeamAI&&changed&&sources.length>=2&&team.insight?.key!==sample&&team.autoDraft?.key!==sample){
   try{
    draft=await api.analyze(sources,sample)
    next.pendingAI=false
    changes.push('AI 团队分析 · '+draft.items.length+' 条待审核')
   }catch(e){next.pendingAI=true;error('AI 更新，请手动重试',e)}
  }
 }
 next.at=now
 if(next.errors.length)next.retry=now+3600000
 const priorValues=[]
 if(changes.length&&state.maintenance?.history!==false){
  for(const field of ['metrics','people'])for(const [key,v] of Object.entries(old[field]||{})){
   const current=next[field]?.[key]
   if(!current||current.value!==v.value)priorValues.push({label:v.label||key,value:String(v.value)+(field==='metrics'?' 次引用':'')})
  }
  if(old.themes?.length&&old.themes.join()!==next.themes?.join())priorValues.push({label:'近期方向',value:old.themes.join('、')})
  for(const site of old.sites||[]){
   const current=next.sites?.find(v=>v.url===site.url)
   if(current&&current.hash!==site.hash)priorValues.push({label:site.url,value:(site.lines||[]).join('\n')})
  }
 }
 next.log=[...(changes.length&&state.maintenance?.history!==false?[{at:now,changes,priorValues}]:[]),...(old.log||[])].slice(0,15)
 return {next,changes,draft}
}
