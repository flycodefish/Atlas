function normalName(name){
 const s=String(name).normalize('NFKC').trim().replace(/\s+/g,' ')
 const parts=s.split(/,\s*/)
 return parts.length===2?parts[1]+' '+parts[0]:s
}
function nameToken(name){return normalName(name).toLowerCase()}
function oaId(url,type){
 const id=String(url||'').split('/').pop()
 return new RegExp('^'+type+'[0-9]+$').test(id)?id:''
}
function paperYear(p){const y=Number(p.year);return Number.isInteger(y)&&y>=1500&&y<=new Date().getFullYear()+1?y:0}
function scholars(papers){
 const people=new Map(),works=[],seen=new Set()
 for(const p of papers){
  if(p.rank==='候选'||seen.has(workId(p)))continue
  seen.add(workId(p))
  const record={paper:p,year:paperYear(p),ids:new Set(),signatures:[]}
  const tokens=p.authors.map(nameToken),counts=new Map()
  for(const token of tokens)counts.set(token,(counts.get(token)||0)+1)
  for(const [index,raw] of p.authors.entries()){
   const token=tokens[index],name=normalName(raw)
   if(!name)continue
   const match=p.scholarMeta?.authors?.filter(a=>nameToken(a.name)===token)||[]
   const info=match.length===1&&counts.get(token)===1?match[0]:null
   const edit=p.identityEdits?.find(e=>e.index===index&&e.raw===raw)
   const fallback=p.separateSignatures||counts.get(token)>1?'slot:'+JSON.stringify([workId(p),index]):'name:'+token
   const orcid=String(info?.orcid||'').replace(/^https?:\/\/orcid\.org\//i,'').toUpperCase()
   const link=oaId(info?.id,'A')||(/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid)?'orcid:'+orcid:'')
   const id=(edit?.orgOnly?link:'')||edit?.id||link||fallback
   const sig={id,index,raw,countries:edit?.orgs?[]:info?.countries||[],institutions:edit?.orgs?[]:info?.institutions||[],orgs:edit?.orgs??info?.orgs??[],source:edit?'人工记录':info?p.scholarMeta.source:'姓名匹配',at:edit?.at||p.scholarMeta?.at||'',external:oaId(info?.id,'A'),orcid:info?.orcid||'',note:edit?.note||''}
   record.signatures.push(sig)
   if(record.ids.has(id))continue
   record.ids.add(id)
   if(!people.has(id))people.set(id,{id,name,records:[],institutions:new Set(),aliases:new Set(),signatures:[]})
   const author=people.get(id)
   if(edit?.name&&!edit.orgOnly)author.name=edit.name
   author.aliases.add(name)
   author.signatures.push({...sig,paper:p,year:record.year})
   author.records.push(record)
   for(const org of sig.orgs)author.institutions.add(org)
  }
  works.push(record)
 }
 return {people,works,ranking:[...people.values()].sort((a,b)=>b.records.length-a.records.length||a.name.localeCompare(b.name))}
}
function circle(graph,id){
 const author=graph.people.get(id)
 if(!author)return {links:[],records:[]}
 const peers=new Map()
 const records=author.records
 for(const r of records)for(const peer of r.ids){
  if(id===peer)continue
  if(!peers.has(peer))peers.set(peer,{person:graph.people.get(peer),records:[],years:new Set()})
  const link=peers.get(peer);link.records.push(r)
  if(r.year)link.years.add(r.year)
 }
 const links=[...peers.values()]
 for(const link of links){
  const years=[...link.years].sort((a,b)=>a-b)
  link.range=years.length?[...new Set([years[0],years.at(-1)])].join('–'):'年份待补'
  link.long=years.length>=3&&link.records.length>=3
 }
 links.sort((a,b)=>b.years.size-a.years.size||b.records.length-a.records.length)
 return {links,records}
}
// Generate recurring pairs, then extend each pair only with repeatedly shared coauthors.
// A-B and A-C alone never imply B-C.
function recurringGroups(graph){
 const pairs=new Map(),groups=new Map()
 let excluded=0
 for(const r of graph.works){
  if(r.ids.size>25){excluded++;continue}
  const sorted=[...r.ids].sort()
  sorted.forEach((a,i)=>sorted.slice(i+1).forEach(b=>{
   const k=JSON.stringify([a,b])
   if(!pairs.has(k))pairs.set(k,[])
   pairs.get(k).push(r)
  }))
 }
 for(const [key,records] of pairs){
  if(records.length<2)continue
  const members=JSON.parse(key)
  const other=new Map()
  for(const r of records)for(const id of r.ids)if(!members.includes(id))other.set(id,(other.get(id)||0)+1)
  let shared=records
  for(const [id,n] of [...other].sort((a,b)=>b[1]-a[1])){
   if(n<2)continue
   const common=shared.filter(r=>r.ids.has(id))
   if(common.length>=2&&common.length>=records.length*.6){members.push(id);shared=common}
  }
  const ids=members.sort(),years=[...new Set(shared.map(r=>r.year).filter(Boolean))].sort()
  groups.set(JSON.stringify(ids),{ids,records:shared,years})
 }
 return {excluded,groups:[...groups.values()].sort((a,b)=>b.years.length-a.years.length||b.records.length-a.records.length||b.ids.length-a.ids.length)}
}
function oaMetadata(work){
 return {source:'OpenAlex',at:new Date().toISOString().slice(0,10),id:oaId(work.id,'W'),
 authors:(work.authorships||[]).map(a=>({name:a.author?.display_name||'',id:oaId(a.author?.id,'A'),orcid:String(a.author?.orcid||''),orgs:(a.institutions||[]).map(o=>o.display_name).filter(Boolean),countries:[...new Set((a.institutions||[]).map(o=>o.country_code).filter(Boolean))],institutions:(a.institutions||[]).filter(o=>o.display_name).map(o=>({id:oaId(o.id,'I'),name:o.display_name}))})).filter(a=>a.name)}
}
function crossMetadata(work){
 return {source:'Crossref',at:new Date().toISOString().slice(0,10),authors:(work.author||[]).map(a=>({name:[a.given,a.family||a.name].filter(Boolean).join(' '),id:'',orcid:String(a.ORCID||''),orgs:(a.affiliation||[]).map(o=>o.name).filter(Boolean)}))}
}
async function academic(url){
 const raw=window.__TAURI__?await (async()=>{
  const r=await fetch(url,{signal:AbortSignal.timeout(18000),redirect:'error'})
  return {status:r.status,body:await r.text()}
 })():JSON.parse(await send('academic',url))
 if(raw.status!==200)throw Error(new URL(url).hostname+' HTTP '+raw.status+(raw.status===429?' · 请稍后重试':''))
 return JSON.parse(raw.body)
}
async function lookupWork(p){
 const doi=normDOI(p.doi)
 if(!/^10\.\d+\/\S+$/.test(doi))throw Error('请先补充 DOI')
 let meta
 try{
  const w=await academic('https://api.openalex.org/works/https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/'))
  if(normDOI(w.doi)!==doi||!w.authorships?.length)throw Error('未匹配作者')
  meta=oaMetadata(w)
 }catch(err){
  const cr=(await academic('https://api.crossref.org/works/'+encodeURIComponent(doi))).message
  if(normDOI(cr.DOI)!==doi||!cr.author?.length)throw Error('无可核对署名')
  meta=crossMetadata(cr)
 }
 return meta
}
async function expandWorks(p,direction){
 const id=oaId(p.scholarMeta?.id,'W')
 if(!id)throw Error('需先匹配 OpenAlex 作品 ID')
 const filter=direction==='引用它'?'cites:':'cited_by:'
 const data=await academic('https://api.openalex.org/works?filter='+filter+id+'&per_page=15')
 const next=structuredClone(s)
 const index=new Map(next.papers.filter(x=>x.doi).map(x=>[normDOI(x.doi),x]))
 let added=0,linked=0
 for(const w of data.results||[]){
  const doi=normDOI(w.doi)
  if(!doi||!w.title||doi===p.doi||next.blocked.includes(doi))continue
  if(doi===normDOI(p.doi))continue
  const row={doi,title:w.title,year:w.publication_year||'',abstract:abstractOA(w),abstractSource:'OpenAlex'}
  if(next.blocked.includes(titleKey(row)))continue
  let item=index.get(doi)||matchIncoming(next.papers,row)
  if(item){enrichRecord(item,row);index.set(doi,item)}
  if(!item){
   const meta=oaMetadata(w)
   item={separateSignatures:true,abstract:abstractOA(w),abstractSource:"OpenAlex",title:w.title,authors:meta.authors.map(a=>a.name),year:w.publication_year||'',venue:w.primary_location?.source?.display_name||'',doi,rank:'候选',date:new Date().toLocaleDateString(),paths:structuredClone(p.paths),scholarMeta:meta,source:'OpenAlex'}
   if(next.blocked.includes(titleKey(item)))continue
   next.papers.unshift(item);index.set(doi,item);added++
  }
  item.citationLinks||=[]
  if(!item.citationLinks.some(l=>l.doi===p.doi&&l.direction===direction)){
   item.citationLinks.push({doi:p.doi,direction,title:p.title,source:'OpenAlex'});linked++
  }
 }
 if(linked)await persistLibrary(next)
 return '新增 '+added+' 篇候选，记录 '+linked+' 条引用关系。仅收录本页有 DOI 的工作。'
}
function teamHistory(graph,ids){
 const core=new Set(ids)
 const years=new Set(),members=new Map(),papers=[]
 for(const r of graph.works){
  if(r.ids.size>25||[...core].filter(id=>r.ids.has(id)).length<2)continue
  papers.push(r)
  if(r.year)years.add(r.year)
  for(const id of r.ids){
   if(!members.has(id))members.set(id,{id,name:graph.people.get(id).name,years:new Set(),count:0})
   const a=members.get(id);a.count++;if(r.year)a.years.add(r.year)
  }
 }
 const ordered=[...years].sort((a,b)=>a-b)
 return {years:ordered,records:papers,members:[...members.values()].map(m=>({...m,
  stable:m.years.size>=3&&m.years.size>=years.size*.6&&m.count>=papers.length*.5
 })).sort((a,b)=>Number(b.stable)-Number(a.stable)||b.years.size-a.years.size||b.count-a.count)}
}


function migrateIdentity(state,from,to,name){
 if(state.entityIndex&&from!==to){
  const found=state.entityIndex.find(r=>r.kind==='person'&&r.key===from)
  if(found&&!state.entityIndex.some(r=>r.kind==='person'&&r.key===to))found.key=to
 }
 const old=state.dossiers?.find(d=>d.id===from)
 const dest=state.dossiers?.find(d=>d.id===to)
 if(old&&dest&&old!==dest){
  dest.notes=[dest.notes,old.notes].filter(Boolean).join('\n\n')
  dest.follow||=old.follow
  dest.facts.push(...old.facts)
  dest.checks.push(...old.checks)
  state.dossiers=state.dossiers.filter(d=>d!==old)
 }else if(old)old.id=to
 const keys=new Set()
 for(const team of state.teams||[]){
  if(team.ids.includes(from)||team.roles.some(r=>r.id===from)){
   if(team.ids.includes(from)&&team.ids.includes(to)||team.roles.some(r=>r.id===from)&&team.roles.some(r=>r.id===to))throw Error('两份身份在同一团队已有独立记录，不能自动合并。')
   team.ids=team.ids.map(id=>id===from?to:id).sort()
   const entity=state.entityIndex?.find(r=>r.kind==='team'&&r.key===team.key)
   team.key=JSON.stringify(team.ids)
   if(entity)entity.key=team.key
   for(const r of team.roles)if(r.id===from){r.id=to;r.name=name}
   journal(team,'身份校正',from+' → '+name+' · '+to)
  }
  if(keys.has(team.key))throw Error('合并会使两个独立团队档案重合，请先核对。')
  keys.add(team.key)
 }
 for(const note of state.teamNotes||[]){
  let ids
  try{ids=JSON.parse(note.key)}catch{continue}
  if(Array.isArray(ids)&&ids.includes(from))note.key=JSON.stringify([...new Set(ids.map(id=>id===from?to:id))].sort())
 }
}
function identityUpdate(state,from,op){
 const next=structuredClone(state),graph=scholars(next.papers)
 const src=graph.people.get(from)
 if(!src)throw Error('署名已变化，请重新打开。')
 const dest=graph.people.get(op.target)
 const split=op.mode==='split',merge=op.mode==='merge'
 const chosen=merge?src.signatures:src.signatures.filter(sig=>op.keys.includes(workId(sig.paper)))
 if(!chosen.length)throw Error('请选择需要校正的论文。')
 if(split&&chosen.length===src.signatures.length)throw Error('拆分时请保留至少一篇给原身份。')
 if(merge&&(!dest||from===op.target||chosen.some(sig=>dest.records.some(r=>r.paper===sig.paper))))throw Error('不能合并同篇共同署名或无效身份。')
 const id=merge?dest.id:split?'local:'+crypto.randomUUID():from
 const name=merge?dest.name:split?op.name.trim():src.name
 if(!name)throw Error('请填写新身份的显示名称。')
 for(const sig of chosen){
  const p=sig.paper
  const item={index:sig.index,raw:sig.raw,id,name,at:new Date().toISOString(),note:op.note?.trim()||sig.note||''}
  if(op.mode==='org')item.orgOnly=!p.identityEdits?.some(e=>e.index===sig.index&&!e.orgOnly)
  if(op.mode==='org')item.orgs=[...new Set(op.orgs.split(/[;；]/).map(t=>t.trim()).filter(Boolean))]
  else if(p.identityEdits?.find(e=>e.index===sig.index)?.orgs)item.orgs=sig.orgs
  p.identityEdits=[...(p.identityEdits||[]).filter(e=>e.index!==sig.index),item]
 }
 if(merge)migrateIdentity(next,from,id,name)
 if(split)for(const t of next.teams||[])if(t.ids.includes(from))journal(t,'身份校正','部分署名拆分为 '+name+'，原身份标注请复核。')
 return {next,id}
}
function interestEvidence(records,topics){
 const hits=new Set(),matches=[]
 for(const path of topics.filter(p=>p.length>1)){
  const rows=records.filter(r=>r.paper.paths.some(p=>path.every((s,i)=>p[i]===s)))
  if(rows.length){matches.push({path,rows});for(const r of rows)hits.add(r)}
 }
 return {hits:hits.size,total:records.length,matches}
}

function academicNetwork(graph,mode,saved=[],start=0,end=0){
 const nodes=new Map(),links=new Map(),membership=new Map()
 const {groups}=recurringGroups(graph)
 const labs=new Map(groups.map(g=>[JSON.stringify(g.ids),g]))
 for(const t of saved)labs.set(t.key,t)
 if(mode==='团队')for(const [id,t] of labs)for(const who of t.ids){
  if(!membership.has(who))membership.set(who,[])
  membership.get(who).push(id)
 }
 const clusters=new Map()
 for(const [i,g] of groups.entries())for(const id of g.ids)if(!clusters.has(id))clusters.set(id,i)
 let excluded=0
 for(const r of graph.works){
  if((start||end)&&(!r.year||r.year<start||end&&r.year>end))continue
  if(r.ids.size>25){excluded++;continue}
  const by=new Map()
  function put(id,who){
   if(!by.has(id))by.set(id,new Set())
   by.get(id).add(who)
  }
  for(const sig of r.signatures){
   if(mode==='团队')for(const k of membership.get(sig.id)||[])put(k,sig.id)
   else if(mode==='机构')for(const org of sig.orgs)put(academicOrg(org),sig.id)
   else put(sig.id,sig.id)
  }
  const keys=[...by.keys()].filter(k=>mode!=='团队'||by.get(k).size>=2).sort()
  if(keys.length>120){excluded++;continue}
  for(const [i,id] of keys.entries()){
   if(!nodes.has(id)){
    const lab=labs.get(id)
    const name=mode==='团队'?lab.name||lab.ids.map(v=>graph.people.get(v)?.name||v).join(' · '):mode==='机构'?id:graph.people.get(id).name
    nodes.set(id,{id,name,ids:lab?.ids,cluster:mode==='学者'?clusters.get(id):undefined,records:[],peers:new Map()})
   }
   const node=nodes.get(id)
   node.records.push(r)
   for(const peer of keys.slice(0,i)){
    if(![...by.get(id)].some(v=>!by.get(peer).has(v))||![...by.get(peer)].some(v=>!by.get(id).has(v)))continue
    const key=JSON.stringify([peer,id])
    if(!links.has(key)){
     const link={key,a:peer,b:id,records:[]}
     links.set(key,link);node.peers.set(peer,link);nodes.get(peer).peers.set(id,link)
    }
    links.get(key).records.push(r)
   }
  }
 }
 const ranking=[...nodes.values()].sort((a,b)=>b.records.length-a.records.length||b.peers.size-a.peers.size)
 return {ranking,nodes,links:[...links.values()],excluded}
}
function networkLayout(data,focus){
 const center=data.nodes.get(focus)
 const peers=center?[...center.peers.keys()].sort((a,b)=>center.peers.get(b).records.length-center.peers.get(a).records.length).map(k=>data.nodes.get(k)):[]
 const rows=(center?[center,...peers]:data.ranking)
 const by=new Map()
 const nodes=rows.map((r,i)=>{
  const t=i*2.39996,rad=Math.sqrt((i+.25)/rows.length)
  const node={...r,x:520+410*rad*Math.cos(t),y:310+240*rad*Math.sin(t),vx:0,vy:0,r:6+Math.min(17,Math.sqrt(r.records.length)*3)}
  by.set(node.id,node);return node
 })
 const links=data.links.filter(e=>by.has(e.a)&&by.has(e.b)).map(e=>({...e,a:by.get(e.a),b:by.get(e.b)}))
 if(nodes.length>60)seedNetwork(nodes,by,center)
 return {nodes,links}
}
function stepNetwork(layout,held,energy=1){
 const {nodes,links}=layout
 for(let i=0;i<nodes.length;i++){
  const a=nodes[i]
  const group=a.cluster??i,angle=group*2.39996
  const spread=nodes.length>6?1:.48
  a.vx+=(520+Math.cos(angle)*330*spread-a.x)*.007
  a.vy+=(310+Math.sin(angle)*170*spread-a.y)*.006
  for(let j=0;j<i;j++){
   const b=nodes[j],dx=a.x-b.x||.01,dy=a.y-b.y||.01
   const d=Math.max(1,Math.hypot(dx,dy)),f=(1050/(d*d+50)+Math.max(0,98-d)*.12)/d
   a.vx+=dx*f;a.vy+=dy*f;b.vx-=dx*f;b.vy-=dy*f
  }
 }
 for(const {a,b,records} of links){
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1
  const f=(d-85-95/Math.sqrt(records.length))*.006/d
  a.vx+=dx*f;a.vy+=dy*f;b.vx-=dx*f;b.vy-=dy*f
 }
 for(const a of nodes){
  if(a===held){a.vx=a.vy=0;continue}
  a.x=Math.max(70,Math.min(970,a.x+(a.vx*=.77*energy)))
  a.y=Math.max(35,Math.min(560,a.y+(a.vy*=.77*energy)))
 }
}

function dossierFor(state,id){
 return state.dossiers?.find(d=>d.id===id)||{id,follow:false,notes:'',facts:[],checks:[]}
}
function cleanOrcid(value){
 const id=String(value||'').replace(/^https?:\/\/orcid\.org\//i,'').trim().toUpperCase()
 return /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(id)?id:''
}
async function verifySignature(person,sig){
 const doi=normDOI(sig.paper.doi)
 if(!/^10\.\d+\/\S+$/.test(doi))throw Error('当前记录缺少有效 DOI。')
 const at=new Date().toISOString()
 const checks=await Promise.all(['OpenAlex','Crossref'].map(async source=>{
  const oa=source==='OpenAlex'
  const row={doi,at,source,title:sig.paper.title,name:'',external:'',orcid:'',orgs:[],status:'来源不可用'}
  try{
   const data=await academic(oa?'https://api.openalex.org/works/https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/'):'https://api.crossref.org/works/'+encodeURIComponent(doi))
   const work=oa?data:data.message
   if(normDOI(work?.doi||work?.DOI)!==doi)return {...row,status:'DOI 不符'}
   const meta=oa?oaMetadata(work):crossMetadata(work)
   const orcid=cleanOrcid(sig.orcid)
   const matches=meta.authors.filter(a=>(a.id&&a.id===person.id)||(orcid&&cleanOrcid(a.orcid)===orcid)||nameToken(a.name)===nameToken(sig.raw))
   if(matches.length!==1)return {...row,status:matches.length?'多位同名待核对':'未匹配署名'}
   const a=matches[0]
   Object.assign(row,{name:a.name,external:a.id,orcid:cleanOrcid(a.orcid),orgs:a.orgs})
   const conflict=(oaId(person.id,'A')&&a.id&&a.id!==person.id)||(orcid&&row.orcid&&orcid!==row.orcid)
   row.status=conflict?'标识符冲突':(a.id===person.id||orcid&&orcid===row.orcid)?'标识符一致':'仅姓名匹配'
   return row
  }catch{return row}
 }))
 if(checks.every(c=>c.orcid)&&checks[0].orcid!==checks[1].orcid)for(const c of checks)c.status='跨源 ORCID 冲突'
 return checks
}
function saveDossier(state,id,patch){
 const d={...dossierFor(state,id),...patch,id}
 return persistLibrary({...state,dossiers:[d,...(state.dossiers||[]).filter(x=>x.id!==id)]})
}

// Place adjacent collaborators on consecutive cells of a space-filling curve.
function seedNetwork(nodes,by,center){
 const order=[],seen=new Set()
 for(const root of nodes){
  if(seen.has(root.id))continue
  const queue=[root];seen.add(root.id)
  for(let i=0;i<queue.length;i++){
   const a=queue[i];order.push(a)
   for(const id of a.peers.keys())if(by.has(id)&&!seen.has(id)){
    queue.push(by.get(id));seen.add(id)
   }
  }
 }
 const side=2**Math.ceil(Math.log2(Math.sqrt(nodes.length)))
 order.forEach((n,i)=>{
  let x=0,y=0
  if(center){
   x=Math.sqrt(i)*Math.cos(i*2.39996)*.65
   y=Math.sqrt(i)*Math.sin(i*2.39996)*.65
  }else for(let t=i,s=1;s<side;s*=2,t>>=2){
   const a=(t>>1)&1,b=(t^a)&1
   if(!b)[x,y]=a?[s-1-y,s-1-x]:[y,x]
   x+=s*a;y+=s*b
  }
  n.x=n.homeX=x*86;n.y=n.homeY=y*86
 })
}
function networkGrid(nodes){
 const cells=new Map()
 for(const n of nodes){
  const key=Math.floor(n.x/100)+','+Math.floor(n.y/100)
  if(!cells.has(key))cells.set(key,[])
  cells.get(key).push(n)
 }
 return (x,y,w,h,visit)=>{
  for(let i=Math.floor(x/100);i<=Math.floor((x+w)/100);i++)
   for(let j=Math.floor(y/100);j<=Math.floor((y+h)/100);j++){
    const cell=cells.get(i+','+j)
    if(cell)for(const n of cell)if(n.x>=x&&n.x<=x+w&&n.y>=y&&n.y<=y+h)visit(n)
   }
 }
}
function relaxNetwork({nodes,links},held,heat){
 const grid=networkGrid(nodes)
 for(const n of nodes){
  n.vx=(n.homeX-n.x)*.026;n.vy=(n.homeY-n.y)*.026
  grid(n.x-82,n.y-82,164,164,b=>{
   if(n===b)return
   const dx=n.x-b.x,dy=n.y-b.y,d=Math.hypot(dx,dy)||1
   if(d<82){n.vx+=dx*(82/d-1)*.21;n.vy+=dy*(82/d-1)*.21}
  })
 }
 for(const {a,b,records} of links){
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1
  const f=Math.min(4,Math.max(0,d-62)*.025)*Math.min(2,Math.sqrt(records.length))/d
  const fa=f/Math.sqrt(a.peers.size),fb=f/Math.sqrt(b.peers.size)
  a.vx+=dx*fa;a.vy+=dy*fa;b.vx-=dx*fb;b.vy-=dy*fb
 }
 for(const n of nodes)if(n!==held){
  n.x+=heat*Math.max(-6,Math.min(6,n.vx))
  n.y+=heat*Math.max(-6,Math.min(6,n.vy))
 }
}

function academicOrg(name){
 const text=String(name).trim().replace(/\s+/g,' ')
 return new Map([['tsinghua university','清华大学'],['peking university','北京大学'],['zhejiang university','浙江大学'],['shanghai jiao tong university','上海交通大学'],['university of chinese academy of sciences','中国科学院大学']]).get(text.toLowerCase())||text
}
function organizationDirectory(graph,teams){
 const names=new Map(),groups=new Map()
 for(const a of graph.ranking)for(const r of a.signatures)for(const o of r.institutions||[])if(o.id&&o.name&&!names.has(o.id))names.set(o.id,academicOrg(o.name))
 for(const a of graph.ranking)for(const r of a.signatures)for(const raw of r.orgs){
  const name=names.get(r.institutions?.find(o=>o.name===raw)?.id)||academicOrg(raw)
  if(!groups.has(name))groups.set(name,{people:new Set(),papers:new Set(),teams:new Set()})
  const g=groups.get(name)
  g.people.add(a.id);g.papers.add(workId(r.paper))
  for(const t of teams)if(t.ids.includes(a.id))g.teams.add(t)
 }
 return new Map([...groups].sort((a,b)=>b[1].people.size-a[1].people.size))
}
