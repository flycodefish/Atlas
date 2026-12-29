function importSample(state){
 const accepted=(state.suggestions||[]).filter(q=>q.status==='已采纳')
 const seen=new Set(),pool=[]
 for(const p of state.papers){
  if(p.rank==='候选'||!p.title)continue
  const id=workId(p),key=p.title.trim().toLowerCase()
  const refs=p.paths.filter(path=>path.length>1&&!managementNode(path)&&!accepted.some(q=>
   samePath([...q.path,q.name],path)&&(q.kind!=='field'||(q.added??q.ids??[]).includes(id))))
   .filter(a=>!p.paths.some(b=>!managementNode(b)&&b.length>a.length&&samePath(b.slice(0,a.length),a)))
  if(!refs.length||seen.has(key))continue
  seen.add(key)
  pool.push({id,title:p.title,refs,abstract:!!abstractText(p.abstract)})
 }
 // Deterministic ordering independent of the title's first letter.
 const order=id=>Array.from(String(id)).reduce((h,ch)=>Math.imul(h^ch.codePointAt(0),16777619),2166136261)>>>0
 pool.sort((a,b)=>Number(b.abstract)-Number(a.abstract)||order(a.id)-order(b.id))
 const sample=[],branches=new Set()
 for(const item of pool){
  const branch=item.refs.map(p=>JSON.stringify(p)).find(k=>!branches.has(k))
  if(!branch)continue
  branches.add(branch);sample.push(item)
 }
 return sample.concat(pool.filter(x=>!sample.includes(x))).slice(0,8).sort((a,b)=>a.title.localeCompare(b.title))
}
function placementVerdict(paths,refs,trace=[]){
 if(paths.some(p=>refs.some(r=>samePath(p,r))))return '完整匹配'
 if(!paths.length){
  if(trace.some(t=>t.includes('引文不匹配')))return '引文待核对'
  return trace.includes('模型未找到匹配方向')?'主动拒分待核对':'未归类'
 }
 const adjacent=(p,r)=>p.length>1&&r.length===p.length+1&&samePath(p,r.slice(0,-1))
 return paths.some(p=>refs.some(r=>adjacent(p,r)||adjacent(r,p)))?'父子方向':'方向分歧待核对'
}
async function evaluateImports(source,sample,request,checkpoint=[]){
 if(!sample.length)throw Error('没有评测样本')
 const problems=(source.suggestions||[]).filter(q=>q.kind==='problem'&&q.status==='已采纳')
 const tree=libraryTree(source).filter(t=>!problems.some(q=>samePath([...q.path,q.name],t)))
  .sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
 const current=source.path.slice(0,1)
 const originals=sample.map(x=>source.papers.find(p=>workId(p)===x.id&&p.rank!=='候选'))
 const rows=originals.map(p=>({profileCache:false,uid:workId(p),title:p.title,abstract:abstractText(p.abstract),paths:[],authors:[]}))
 const excluded=new Set(rows.map(workId))
 const key=p=>p.title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 const others=source.papers.filter(p=>p.rank!=='候选'&&!excluded.has(workId(p))&&
  !originals.some(o=>key(o)===key(p)||o.doi&&normDOI(o.doi)===normDOI(p.doi)))
 const state={papers:[...rows,...others.map(p=>({...p,profileCache:false}))],suggestions:[],mapDefinitions:source.mapDefinitions||[]}
 const results=[]
 let initial
 for(const mode of ['普通','按需复核']){
  const start=Date.now(),audit={valid:0,total:0}
  let calls=0
  let reused=0
  const ask=async(prompt,stage)=>{
   const index=(mode==='普通'?0:1)+calls++
   const prior=checkpoint[index]
   if(prior?.prompt===prompt){reused+=prior.elapsed;return prior.raw}
   checkpoint.length=index
   const begin=Date.now()
   let raw
   try{raw=await request(prompt,mode+' · '+stage)}
   catch(e){throw Error(mode+' · '+stage+' 失败，'+(e.message||e))}
   checkpoint.push({prompt,raw,elapsed:Date.now()-begin})
   return raw
  }
  if(mode==='普通')initial=checkedSuggestions(await ask(ordinaryClassificationPrompt(current,tree,rows,[],state),'归类'),true,rows,tree,state,audit)
  else Object.assign(audit,structuredClone(results[0].audit))
  const proposals=mode==='普通'?initial:await reviewImportSubset({field:true,current,tree,rows,state,excluded,preferences:[],request:ask,audit},initial)
  const predictions=sample.map(()=>[])
  let duplicates=0,total=0
  const seen=new Set()
  for(const q of proposals.filter(x=>!x.manualCheck))for(const id of q.ids){
   const path=[...q.path,q.name],token=JSON.stringify([id,path.map(v=>v.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' '))])
   total++
   if(seen.has(token)){duplicates++;continue}
   seen.add(token)
   const list=predictions[rows.findIndex(p=>workId(p)===id)]
   if(list.length<2)list.push(path)
  }
  const hits=predictions.map((list,i)=>list.some(path=>sample[i].refs.some(ref=>samePath(path,ref))))
  results.push({mode,calls:calls+(mode==='按需复核'?1:0),seconds:(Date.now()-start+reused)/1000+(results[0]?.seconds||0),audit,total,duplicates,predictions,hits})
 }
 return results
}
function importReport(model,sample,results){
 const rate=(a,b)=>b?Math.round(100*a/b)+'% ('+a+'/'+b+')':'无可测样本'
 const paths=list=>list.map(p=>p.join(' › ')).join(' / ')||'未归类'
 const lines=['# Atlas · 导入归类评测',new Date().toLocaleString()+' · '+model,'']
 for(const r of results)lines.push(r.mode+' · 命中 '+rate(r.hits.filter(Boolean).length,sample.length)+
  ' · 未归类 '+r.predictions.filter(a=>!a.length).length+' 篇 · 重复 '+rate(r.duplicates,r.total)+
  ' · 引文有效 '+rate(r.audit.valid,r.audit.total)+' · '+r.seconds.toFixed(1)+' 秒 · '+r.calls+' 次调用','')
 for(const r of results){
  const counts={}
  r.predictions.forEach((paths,i)=>{
   const verdict=placementVerdict(paths,sample[i].refs,r.audit.trace?.[i+1])
   counts[verdict]=(counts[verdict]||0)+1
  })
  lines.push(r.mode+' · '+Object.entries(counts).map(([k,n])=>k+' '+n).join(' · '))
 }
 lines.push('旧标签仅作参考，拒分是否合理及分歧是否误判需人工确认。每篇最多取两个方向，任一完整路径匹配即命中。重复率按复核后、去重前的同篇同路径计算。两种模式共享初分，按需复核耗时与调用含初分。引文核对初分及补充分项原文，不判断语义。需人工核对项不计命中。','')
 sample.forEach((x,i)=>{
  lines.push((i+1)+'. '+x.title+(x.abstract?'':'（仅标题）'),'参考 · '+paths(x.refs))
  for(const r of results){
   lines.push(r.mode+' · '+placementVerdict(r.predictions[i],x.refs,r.audit.trace?.[i+1])+' · '+paths(r.predictions[i]))
   lines.push('  诊断 · '+(r.audit.trace?.[i+1]?.join('；')||'未返回可识别的本篇建议'))
  }
  lines.push('')
 })
 return lines.join('\n')
}


function fraction(n,d){return d?n+'/'+d+'（'+Math.round(n*100/d)+'%）':'无可测样本'}
function importFixtures(){
 const old={uid:'local',title:'Atlas fixture',doi:'10.1234/demo',year:'2024',authors:[],paths:[['R']],notes:'untouched'}
 const data={papers:[old],blocked:[]}
 const incoming=[
  {title:'Updated title',DOI:'https://doi.org/10.1234/DEMO',abstract:'Verified fixture abstract',author:'Lee'},
  {title:'Updated title',DOI:'10.1234/demo',journal:'Example Journal'},
  {title:'New publication',year:'2025'}
 ]
 const preview=rows=>planLibrary(parseLibrary(JSON.stringify(rows)).rows,data)
 const plan=preview(incoming)
 const merged=structuredClone(old)
 enrichRecord(merged,plan.result[0])
 enrichRecord(merged,{abstract:'do not replace',authors:['other']})
 const similar=preview([{title:old.title,year:'2024'}])
 const different=preview([{title:old.title,doi:'10.1234/different'}])
 return [
  ['已有 DOI 及链接规范化',plan.result[0]?.existing==='local'],
  ['批内去重和保留新文献',plan.duplicates===1&&plan.result.length===2&&!plan.result[1].existing],
  ['同题名同年份',similar.result[0]?.existing==='local'],
  ['同题名不同 DOI 分离',!different.result[0]?.existing],
  ['补缺并保护原信息',merged.abstract===incoming[0].abstract&&merged.authors[0]==='Lee'&&merged.venue==='Example Journal'&&merged.notes===old.notes&&merged.title===old.title]
 ]
}
async function inspectInputs(snapshot,group,io){
 const sample=group.map(x=>snapshot.papers.find(p=>workId(p)===x.id))
 const fixtures=importFixtures()
 const lines=['模拟导入检查 '+fraction(fixtures.filter(x=>x[1]).length,fixtures.length),
  ...fixtures.map(([name,ok])=>(ok?'✓ ':'× ')+name)]
 const eligible=sample.filter(p=>abstractText(p.abstract))
 const hits=eligible.filter(p=>cachedProfile(p))
 lines.push('本机分析缓存可复用 '+fraction(hits.length,eligible.length)+'，盲测不读写这些记录。')
 const dois=sample.filter(p=>/^10\.\d+\/\S+$/.test(normDOI(p.doi))).sort((a,b)=>Number(!!abstractText(a.abstract))-Number(!!abstractText(b.abstract))).slice(0,3)
 let abstracts=0,found=0,parsed=0,errors=0,attempts=0
 for(const p of dois){
  io.check()
  io.progress('验证 DOI 摘要 '+(dois.indexOf(p)+1)+' / '+dois.length)
  try{if(abstractText((await io.fetch({doi:p.doi})).abstract))abstracts++}catch{lines.push('摘要未取得 · '+p.title)}
 }
 lines.push('按 DOI 重新获取摘要 '+fraction(abstracts,dois.length)+'（仅在副本中模拟缺失）')
 if(io.pdf)for(const p of sample){
  io.check()
  io.progress('检查本机 PDF '+(sample.indexOf(p)+1)+' / '+sample.length)
  try{
   attempts++
   const raw=await io.pdf(p)
   if(!raw)continue
   found++
   if(indexPaperText(raw,p.title,'Zotero PDF'))parsed++
   else lines.push('正文不足或标题不匹配 · '+p.title)
  }catch(e){
   errors++
   if(/database is (?:busy|locked)|SQLITE_(BUSY|LOCKED)|数据库.*(?:锁定|占用)/i.test(String(e))){
    lines.push('Zotero 数据库被占用，跳过剩余 '+(sample.length-attempts)+' 篇。退出 Zotero 后可重试，归类继续。')
    break
   }
   if(/pdftotext/i.test(String(e))){lines.push('缺少 PDF 解析工具，跳过剩余附件。');break}
  }
 }
 lines.push(io.pdf?'Zotero 读取尝试 '+attempts+'/'+sample.length+' · 返回文本 '+found+' · 正文校验通过 '+fraction(parsed,found)+' · 读取异常 '+errors:'当前环境无桌面 PDF 接口，跳过。')
 return lines
}
function qualitySummary(sample,rounds){
 const lines=[]
 for(const [i,result] of rounds.entries()){
  const {audit,calls,seconds}=result[1]
  const p=audit.profiles
  lines.push('第 '+(i+1)+' 轮 · 按需复核 '+audit.reviewCount+'/'+sample.length+' 篇 · 含初分 '+calls+' 次调用 · '+seconds.toFixed(1)+' 秒')
  if(p?.total)lines.push('复核子集 · 分析引文匹配 '+fraction(p.verified,p.total)+' · 问题、方法、贡献齐全 '+fraction(p.complete,p.total)+' · 本轮补齐 '+(p.complete+p.before-p.total)+' 篇')
  else lines.push('本轮没有需要分析摘要的复核项')
 }
 const normalized=paths=>JSON.stringify(paths.map(p=>JSON.stringify(p)).sort())
 for(let mode=0;mode<2;mode++){
  const [a,b]=rounds.map(r=>r[mode])
  let same=0,empty=0
  sample.forEach((x,i)=>{
   if(!a.predictions[i].length&&!b.predictions[i].length){empty++;return}
   if(normalized(a.predictions[i])===normalized(b.predictions[i]))same++
   else lines.push(a.mode+'分歧 · '+x.title)
  })
  lines.push(a.mode+'归类稳定性 '+fraction(same,sample.length-empty)+' · 两次均未归类 '+empty+' 篇')
 }
 return lines
}
