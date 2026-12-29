// Academic maintenance. Only DOI lookups, never model requests.
const maintenanceWeek=7*86400000
function comparable(value){
 if(typeof value==='string')return value.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()
 if(Array.isArray(value))return value.map(comparable).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,comparable(value[k])]))
 return value
}
function sameObservation(a,b){return JSON.stringify(comparable(a))===JSON.stringify(comparable(b))}
function maintenanceQueue(state,now,force=false){
 const followed=new Set([...(state.dossiers||[]).filter(d=>d.follow).map(d=>d.id),...(state.teams||[]).filter(t=>t.follow).flatMap(t=>t.ids)])
 const priority=new Set()
 if(followed.size)for(const r of scholars(state.papers).works)if([...r.ids].some(id=>followed.has(id)))priority.add(r.paper)
 return state.papers.filter(p=>p.rank!=='候选'&&/^10\.\d+\/\S+$/.test(normDOI(p.doi))&&(force||Math.max(p.audit?.retry||0,(p.audit?.checked||0)+maintenanceWeek)<=now))
 .sort((a,b)=>Number(priority.has(b))-Number(priority.has(a))||(a.audit?.checked||0)-(b.audit?.checked||0))
}
async function fetchAcademicRecord(p,request=academic){
 const doi=normDOI(p.doi)
 if(!/^10\.\d+\/\S+$/.test(doi))throw Error('请先补充 DOI')
 let work
 try{
  work=await request('https://api.openalex.org/works/https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/'))
  if(normDOI(work?.doi)!==doi||!work?.authorships?.length)throw Error('无匹配')
 }catch(e){
  if(String(e).includes('429'))throw e
  const row=(await request('https://api.crossref.org/works/'+encodeURIComponent(doi))).message
  if(normDOI(row?.DOI)!==doi||!row.author?.length)throw Error('没有可靠的 DOI 匹配')
  return {meta:{...crossMetadata(row),id:''},title:row.title?.[0],year:row.published?.['date-parts']?.[0]?.[0],venue:row['container-title']?.[0],abstract:abstractText(row.abstract),referenceDois:(row.reference||[]).map(x=>normDOI(x.DOI)).filter(x=>/^10\.\d+\/\S+$/.test(x))}
 }
 return {meta:oaMetadata(work),title:work.title,year:work.publication_year,venue:work.primary_location?.source?.display_name,abstract:abstractOA(work),citationCount:work.cited_by_count,referenceWorks:(work.referenced_works||[]).map(x=>oaId(x,'W')).filter(Boolean)}
}
function updateAcademic(state,key,data,at=Date.now()){
 const next=structuredClone(state),p=next.papers.find(x=>workId(x)===key)
 if(!p||p.rank==='候选')throw Error('论文已移除')
 const old=p.audit||{},delta=[],flags=[]
 const prior=scholars(next.papers)
 const meta=data.meta
 const title=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 if(data.title&&title(data.title)!==title(p.title))flags.push('DOI 对应题名不同')
 const conflictingTitle=flags.length>0
 const replace=(obj,k,value,path=[k])=>{
  if(value==null||value===''||Array.isArray(value)&&!value.length||sameObservation(obj[k],value))return
  if(old.locked?.includes(JSON.stringify(path)))return
  delta.push({path,was:obj[k]??null,value})
  obj[k]=value
 }
 if(!conflictingTitle){
  if(meta.id&&p.scholarMeta?.id&&p.scholarMeta.id!==meta.id){
   p.audit={...old,checked:at,flags:['论文标识不一致'],failures:0,retry:0}
   return next
  }
  if(next.maintenance?.fill!==false){
   for(const k of ['venue','year','abstract'])if(!p[k]&&data[k])replace(p,k,k==='abstract'?data[k].slice(0,16000):String(data[k]))
   if(!p.authors.length)replace(p,'authors',meta.authors.map(x=>x.name))
  }
  if(Number.isSafeInteger(data.citationCount)&&data.citationCount>=0)replace(p,'citationCount',data.citationCount)
  for(const k of ['referenceWorks','referenceDois'])if(data[k]?.length)replace(p,k,[...new Set([...(p[k]||[]),...data[k]])])
  const prev=p.scholarMeta||{id:'',authors:[]}
  const authors=structuredClone(prev.authors)
  for(const [i,raw] of p.authors.entries()){
   const match=a=>nameToken(a.name)===nameToken(raw)
   const candidates=meta.authors.filter(match)
   if(!candidates.length)continue
   if(candidates.length!==1||p.authors.filter(n=>nameToken(n)===nameToken(raw)).length>1||authors.filter(match).length>1){flags.push(raw);continue}
   if(p.identityEdits?.some(e=>e.index===i&&e.raw===raw))continue
   const a=candidates[0],b=authors.find(match)
   if(b&&(a.id&&b.id&&a.id!==b.id||a.orcid&&b.orcid&&cleanOrcid(a.orcid)!==cleanOrcid(b.orcid))){flags.push(raw);continue}
   const origin=prior.works.find(r=>r.paper===p)?.signatures.find(x=>x.index===i)?.id
   const dest=a.id||b?.id||(cleanOrcid(a.orcid)?'orcid:'+cleanOrcid(a.orcid):'')
   const choice=next.watchChoices?.find(v=>v.id===origin)
   if(choice&&choice.author!==dest){flags.push(raw);continue}
   if(origin&&dest&&origin!==dest&&identityOwned(next,origin)&&(prior.people.get(origin).records.length>1||prior.people.has(dest)||identityOwned(next,dest))){
    flags.push(raw);continue
   }
   const other=a.id&&prior.people.get(a.id)
   if(other&&a.orcid&&other.signatures.some(sig=>sig.orcid&&cleanOrcid(sig.orcid)!==cleanOrcid(a.orcid))){flags.push(raw);continue}
   const value={...b,name:raw,id:a.id||b?.id||'',orcid:a.orcid||b?.orcid||'',orgs:a.orgs?.length?a.orgs:b?.orgs||[]}
   for(const k of ['countries','institutions'])if(a[k]?.length)value[k]=a[k]
   if(a.orgs?.length&&!a.institutions?.length&&b&&!sameObservation(a.orgs,b.orgs)){
    if(meta.source==='Crossref'&&b.institutions?.length)value.orgs=b.orgs
    else{value.countries=[];value.institutions=[]}
   }
   if(!b)authors.push(value)
   else Object.assign(b,value)
  }
  if(authors.length){
   const updated={...prev,id:meta.id||prev.id||'',authors}
   if(!sameObservation(prev,updated))replace(p,'scholarMeta',{...updated,source:meta.source,at:meta.at})
  }
 }
 const after=scholars(next.papers)
 const beforeRow=prior.works.find(r=>r.paper===p),afterRow=after.works.find(r=>r.paper===p)
 for(const sig of beforeRow?.signatures||[]){
  const dest=afterRow?.signatures.find(x=>x.index===sig.index)?.id
  if(!dest||dest===sig.id||after.people.has(sig.id))continue
  const keys=(next.teams||[]).map(t=>t.key)
  migrateIdentity(next,sig.id,dest,after.people.get(dest).name)
  const transfer=(from,to)=>{
   if(from===to||!next.observations?.[from])return
   if(next.observations[to])throw Error('两份追踪历史需要人工核对')
   next.observations[to]=next.observations[from]
   delete next.observations[from]
  }
  transfer('author:'+sig.id,'author:'+dest)
  keys.forEach((key,i)=>transfer('team:'+key,'team:'+next.teams[i].key))
  for(const choice of next.watchChoices||[])if(choice.id===sig.id)choice.id=dest
 }
 const byId=new Map(next.papers.filter(x=>x.scholarMeta?.id).map(x=>[x.scholarMeta.id,x]))
 for(const ref of p.referenceWorks||[]){
  const paper=byId.get(ref)
  if(!paper?.doi||paper===p)continue
  p.citationLinks??=[]
  if(!p.citationLinks.some(l=>l.direction==='引用它'&&normDOI(l.doi)===normDOI(paper.doi)))p.citationLinks.push({direction:'引用它',doi:paper.doi,title:paper.title,source:'OpenAlex'})
 }
 p.audit={...old,checked:at,retry:0,failures:0,flags,changed:delta.length?at:old.changed}
 if(delta.length&&next.maintenance?.history!==false){
  const changes=delta.filter(d=>d.was!==null&&d.was!==''&&(!Array.isArray(d.was)||d.was.length)).map(({path,was,value})=>({path,was,stamp:observationStamp(value)}))
  if(changes.length)(next.academicHistory??=[]).unshift({at,key,title:p.title,source:meta.source,delta:changes})
 }
 return next
}

function identityOwned(state,id){
 return state.observations?.["author:"+id]||state.watchChoices?.some(v=>v.id===id)||state.dossiers?.some(d=>d.id===id)||state.teams?.some(t=>t.ids.includes(id)||t.roles?.some(r=>r.id===id))||state.teamNotes?.some(n=>n.key.includes(JSON.stringify(id)))
}
function observationStamp(x){
 const raw=JSON.stringify(comparable(x))
 let a=0,b=0
 for(let i=0;i<raw.length;i++){a=Math.imul(31,a)+raw.charCodeAt(i)|0;b=Math.imul(131,b)^raw.charCodeAt(i)}
 return raw.length+':'+a+':'+b
}
function restoreAcademic(state,row){
 const next=structuredClone(state),p=next.papers.find(x=>workId(x)===row.key)
 if(!p)throw Error('对应论文不在库中')
 const prior=scholars(next.papers),delta=[]
 for(const {path,was,stamp} of row.delta){
  const k=path[0]
  if(!['scholarMeta','citationCount','referenceDois','referenceWorks','venue','year','abstract'].includes(k)||observationStamp(p[k])!==stamp)throw Error('当前信息已有更新，不能覆盖后续修改')
  delta.push({path,was:p[k],stamp:observationStamp(was)})
  p[k]=structuredClone(was)
  p.audit.locked=[...new Set([...(p.audit.locked||[]),JSON.stringify(path)])]
 }
 const after=scholars(next.papers)
 for(const id of prior.people.keys())if(!after.people.has(id)&&identityOwned(state,id))throw Error('恢复会影响已有档案，请先核对身份')
 p.audit.changed=Date.now()
 next.academicHistory.unshift({...row,source:'人工恢复',at:p.audit.changed,delta})
 return next
}
const academicRunner={active:false,message:'',lastInput:Date.now(),next:0}
function maintenanceNotice(message){
 academicRunner.message=message
 document.dispatchEvent(new Event('atlas-maintenance'))
}
async function maintainAcademics(manual=false){
 if(academicRunner.active||s.step!==5||pendingWrite||typeof watchRunning!=='undefined'&&watchRunning)return
 const allowed=()=>manual||s.maintenance?.enabled!==false&&(s.maintenance?.idle===false||Date.now()-academicRunner.lastInput>=45000)&&!document.querySelector('dialog[open]')
 if(!allowed())return
 academicRunner.active=true
 try{
  const batch=maintenanceQueue(s,Date.now(),manual).slice(0,manual?20:4)
  let checked=0,failed=0,changed=0
  for(const [i,entry] of batch.entries()){
   if(i)await new Promise(resolve=>setTimeout(resolve,1500))
   if(!allowed()||pendingWrite)break
   const paper=s.papers.find(p=>workId(p)===workId(entry))
   if(!paper||paper.doi!==entry.doi)continue
   maintenanceNotice('正在核对 '+(i+1)+' / '+batch.length)
   const src=s.papers
   let data,error
   try{data=await fetchAcademicRecord(paper)}catch(e){error=String(e)}
   if(!allowed()||pendingWrite||s.papers!==src)break
   const now=Date.now()
   if(error){
    const failures=(paper.audit?.failures||0)+1
    const retry=now+Math.min(86400000,900000*2**Math.min(failures,7))
    await persistLibrary({...s,papers:s.papers.map(p=>p===paper?{...p,audit:{...p.audit,failures,retry}}:p)})
    failed++
    if(error.includes('429')){academicRunner.next=retry;break}
   }else{
    const next=updateAcademic(s,workId(paper),data,now)
    await persistLibrary(next)
    checked++
    if(next.papers.some(p=>p.audit?.changed===now))changed++
   }
  }
  if(batch.length||manual)maintenanceNotice('成功核对 '+checked+' 篇 · 有变化 '+changed+' 篇 · 待重试 '+failed+' 篇')
 }catch(e){academicRunner.next=Date.now()+900000;maintenanceNotice('维护暂停 · '+String(e))}
 finally{academicRunner.active=false;document.dispatchEvent(new Event('atlas-maintenance'))}
}
function startAcademicMaintenance(){
 if(academicRunner.timer||typeof window.atlasTray!=='boolean')return
 for(const event of ['pointerdown','keydown','wheel'])window.addEventListener(event,()=>{academicRunner.lastInput=Date.now()},{passive:true})
 academicRunner.timer=setInterval(()=>{if(Date.now()>=academicRunner.next)maintainAcademics()},60000)
}
