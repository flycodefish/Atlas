// Periods use discovery time and a half-open boundary (from, to].
const briefHour=3600000
function briefDue(state,now=Date.now()){
 const b=state.briefing
 return state.step===5&&!!b&&[24,168].includes(b.hours)&&now-b.cursor>=b.hours*briefHour
}
function validBriefing(b){
 const time=t=>Number.isSafeInteger(t)&&t>=0&&t<=8640000000000000
 return b&&[0,24,168].includes(b.hours)&&time(b.cursor)&&Array.isArray(b.issues)&&b.issues.length<=8&&
  b.issues.every(i=>i&&time(i.from)&&time(i.to)&&i.from<i.to&&[24,168].includes(i.hours)&&typeof i.manual==='boolean'&&
   Array.isArray(i.groups)&&i.groups.length<=12&&i.groups.every(g=>Array.isArray(g)&&g.length>0&&g.length<=16&&g.every(k=>typeof k==='string'&&k.length<80)))
}
function briefSources(state,news,aliases,from,to,fusion=true){
 const inside=t=>t>from&&t<=to
 const out=[]
 const add=(kind,id,at,rank,reason,detail)=>{
  const {p,item}=detail
  const title=p?.title||item?.title||detail.team.name
  const doi=normDOI(p?.doi||item?.doi)
  const key=contentKey(JSON.stringify([kind,id,at,title,doi,p?paperKey(p):item?newsStamp(item):detail.text]))
  out.push({kind,key,at,rank,reason,title,doi,...detail})
 }
 for(const event of updateRows(state)){
  const {row,p,entry,path,priority}=event
  if(!inside(row.at)||row.status==='已忽略')continue
  add('研究变化',[updateKey(row),row.stamp],row.at,60+priority*20,
   (entry?.title||path.at(-1))+' · '+event.reason,{p,ai:row.ai})
 }
 const papers=new Map(state.papers.map(p=>[normDOI(p.doi)||titleKey(p),p]))
 for(const item of state.radar?.items||[]){
  const p=papers.get(normDOI(item.doi)||item.key),at=Date.parse(item.at)
  if(p&&inside(at))add('关注成果',p._id,at,40+Math.min(10,item.from.length),item.from.join(' · '),{p})
 }
 for(const team of state.teams||[])if(team.follow)for(const note of team.history){
  const at=Date.parse(note.at)
  if(inside(at)&&!(note.source==='OpenAlex'&&note.text.startsWith('共同署名候选')))
   add('团队动态',team.key,at,35,note.source,{team,text:note.text})
 }
 if(fusion){
  // Group only what had been discovered by the end of this issue.
  const visible=news.items.filter(i=>(i.foundAt??i.date)<=to).map(i=>i.sources?i:{...i,sources:['RSS']})
  const events=newsEvents(visible).filter(item=>(item.activeReports||item.reports||[item]).every(r=>inside(r.foundAt??r.date)))
  const ranked=rankEvents(state,events,aliases)
  const trends=industryHighlights(ranked,to)
  for(const {item,score,hits,highlight} of [...ranked.filter(v=>v.score),...trends]){
   const reports=item.reports||[item]
   const at=Math.min(...(item.activeReports||reports).map(r=>r.foundAt??r.date))
   const id=reports.length>1?eventStamp(item):item.url
   const reason=highlight?reportLabel(item):hits[0].group+' · '+hits[0].label+(hits[0].via?' · '+hits[0].via:'')
   const weight=highlight?33-trends.findIndex(v=>v.item===item):20+Math.min(38,score*2)
   add(highlight?'行业热点':'匹配新闻',id,at,weight,reason,{item,ai:eventReading(news,item),highlight})
  }
 }else{
 const recent=news.items.filter(i=>inside(i.foundAt??i.date))
 for(const {item,score,hits} of rankNews(state,recent,aliases)){
  if(!score)continue
  const ai=news.ai?.[newsStamp(item)]
  add('匹配新闻',item.url,item.foundAt??item.date,20+Math.min(38,score*2),
   hits[0].group+' · '+hits[0].label,{item,ai:ai&&item.summary.includes(ai.quote)?ai:null})
 }
 }
 return out.sort((a,b)=>b.rank-a.rank||b.at-a.at)
}
function briefGroups(sources){
 const groups=[],seen=new Set()
 for(const r of sources){
  if(seen.has(r.key))continue
  seen.add(r.key)
  const id=r.doi?'doi:'+r.doi:r.p?'paper:'+r.p._id:r.key
  let g=groups.find(group=>group.id===id)
  if(!g){
   if(groups.length>=12)continue
   g={id,keys:[]};groups.push(g)
  }
  if(g.keys.length<16)g.keys.push(r.key)
 }
 return groups.map(g=>g.keys)
}
function issueRows(state,news,aliases,issue){
 const live=new Map(briefSources(state,news,aliases,issue.from,issue.to,issue.fusion===true).map(v=>[v.key,v]))
 return issue.groups.map(keys=>keys.map(k=>live.get(k)).filter(Boolean)).filter(g=>g.length)
}
function makeBrief(state,news,aliases,hours,manual,now=Date.now()){
 if(![24,168].includes(hours))throw Error('请选择日报或周报')
 const prev=state.briefing||{hours:0,cursor:0,issues:[]}
 const from=!manual&&prev.hours&&prev.cursor?prev.cursor:Math.max(0,now-hours*briefHour)
 if(from>=now)return prev
 const sources=briefSources(state,news,aliases,from,now)
 const trends=sources.filter(r=>r.highlight).slice(0,newsMix(state.mode).limit)
 const selected=sources.filter(r=>!r.highlight)
 // Keep research changes ahead of the reserved industry slots.
 const start=Math.max(selected.filter(r=>r.kind==='研究变化').length,12-trends.length)
 selected.splice(start,0,...trends)
 const groups=briefGroups(selected)
 const issue={from,to:now,hours,manual,groups,fusion:true}
 const issues=[issue,...prev.issues.filter(i=>i.to!==now||i.manual!==manual)].slice(0,8)
 return {hours:manual?prev.hours:hours,cursor:manual?prev.cursor:now,issues}
}
