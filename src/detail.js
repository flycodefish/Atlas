function abstractOA(work){
 const words=[]
 for(const [word,positions] of Object.entries(work.abstract_inverted_index||{})){
  if(!Array.isArray(positions))continue
  for(const n of positions)if(Number.isInteger(n)&&n>=0&&n<40000)words[n]=word
 }
 return words.join(' ').trim()
}
function paperTagStrip(p){
 const tags=[...new Set((p.tags||[]).filter(t=>typeof t==='string').map(t=>t.trim()).filter(Boolean))]
 return tags.length?'<div class="paperTagStrip">'+tags.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>':''
}
function abstractText(value){
 if(typeof value!=='string')return ''
 const clean=value.replace(/<\/?(?:[\w-]+:)?(?:p|br|title|sec)\b[^>]*>/gi,'\n')
  .replace(/<\/?[a-z][^>]*>/gi,'').replace(/&(lt|gt|amp|quot|apos|nbsp|#\d+|#x[0-9a-f]+);/gi,(_,entity)=>{
   if(entity[0]!=='#')return {lt:'<',gt:'>',amp:'&',quot:'"',apos:"'",nbsp:' '}[entity.toLowerCase()]
   const num=parseInt(entity.slice(entity[1]==='x'?2:1),entity[1]==='x'?16:10)
   return num>=0&&num<=1114111?String.fromCodePoint(num):''
  })
 return clean.replace(/^[\s]*(?:abstract|摘要)\s*[:：]?\s*(?=\n)/i,'').replace(/\n\s*\n+/g,'\n\n').trim()
}
async function fetchAbstract(p){
 const doi=normDOI(p.doi)
 if(!/^10\.\d+\/\S+$/.test(doi))throw Error('没有可匹配的 DOI，可通过导入带摘要的文献元数据补充。')
 const endpoints=[
 ['Crossref','https://api.crossref.org/works/'+encodeURIComponent(doi)],
 ['OpenAlex','https://api.openalex.org/works/https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/')]
 ]
 let failed=0
 for(const [source,url] of endpoints){
  try{
   const data=await academic(url)
   const work=source==='Crossref'?data.message:data
   if(normDOI(work?.DOI||work?.doi)!==doi)continue
   const text=abstractText(source==='Crossref'?work.abstract:abstractOA(work))
   if(text)return {abstract:text,abstractSource:source}
  }catch{failed++}
 }
 throw Error(failed?'未获取到摘要，部分数据源无法访问。请检查网络后重试。':'两个数据源均未提供匹配的摘要。')
}
if(typeof document!=='undefined'){
 document.addEventListener('click',e=>{
  const row=e.target.closest('.paperRow')
  if(row&&!e.target.closest('button,details')&&!window.getSelection().toString())actions[row.dataset.open]?.()
 })
}
function attachLabelSearch(fields){
 let options
 function inventory(){
  if(options)return options
  options={problem:new Map(),method:new Map()}
  function add(kind,name){
   const key=labelKey(name||'')
   if(key&&options[kind]&&!options[kind].has(key))options[kind].set(key,name.trim())
  }
  for(const n of conceptIndex(s.papers,s.suggestions,s.path.slice(0,1),false).nodes.values())add(n.kind,n.name)
  for(const n of s.labelCatalog||[])add(n.kind,n.name)
  for(const group of s.personal||[])for(const entry of group.entries||[])if(entry.kind==='待解问题')add('problem',entry.title)
  for(const q of s.suggestions||[])if(q.kind==='problem'&&q.status==='已采纳')add('problem',q.name)
  return options
 }
 const resets=fields.map((field,i)=>{
  const kind=i?'method':'problem',name=i?'技术路线':'研究问题'
  const box=document.createElement('div')
  box.className='labelLookup'
  box.innerHTML='<input type="search" maxlength="120" aria-label="查找或新增'+name+'" placeholder="查找或新增'+name+'"><div hidden></div>'
  field.closest('label').after(box)
  const input=box.firstChild,list=box.lastChild
  function reset(){input.value='';list.hidden=true;list.replaceChildren()}
  function render(){
   const value=input.value.trim(),key=labelKey(value),all=inventory()[kind]
   const chosen=new Set(field.value.split('\n').map(labelKey))
   list.replaceChildren()
   function option(text,fresh){
    const button=document.createElement('button')
    button.type='button'
    button.textContent=(fresh?'＋ 新增「':'')+text+(fresh?'」':'')
    button.onclick=()=>{
     field.value=[field.value.trim(),text].filter(Boolean).join('\n')
     field.dispatchEvent(new Event('input',{bubbles:true}))
     reset();field.focus()
    }
    list.append(button)
   }
   for(const [id,text] of all)if(!chosen.has(id)&&id.includes(key))option(text,false)
   if(key&&!all.has(key)&&!chosen.has(key))option(value,true)
   if(!list.childElementCount)list.textContent=key?'已添加该标注':'输入名称即可新增'
   list.hidden=false
  }
  input.onfocus=input.oninput=render
  input.onkeydown=e=>{
   if(e.isComposing)return
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();reset();field.focus()}
   if(e.key==='Enter'){
    e.preventDefault()
    const buttons=list.querySelectorAll('button')
    if(buttons.length===1)buttons[0].click()
    else buttons[0]?.focus()
   }
  }
  box.onfocusout=e=>{if(!box.contains(e.relatedTarget))list.hidden=true}
  field.oninput=()=>{options=null}
  return reset
 })
 return ()=>{options=null;resets.forEach(reset=>reset())}
}
function paperLabelEditor(row){
 const panel=document.createElement('details')
 panel.className='paperLabels'
 panel.innerHTML='<summary>标注问题与技术路线 · 选填</summary><small>可搜索已有标注或直接填写，每行一项。只修改个人标注，保留原始标签和已有归属。</small><label>研究问题<textarea rows="2"></textarea></label><label>技术路线<textarea rows="2"></textarea></label><button>保存标注</button><output role="status"></output>'
 const fields=panel.querySelectorAll('textarea')
 const keys=['problem','method']
 attachLabelSearch([...fields])
 const initial=JSON.stringify(row.concepts)
 keys.forEach((k,i)=>fields[i].value=(row.concepts?.[k]||[]).join('\n'))
 const button=panel.querySelector('button'),out=panel.querySelector('output')
 let baseline=initial
 button.onclick=async()=>{
  const live=s.papers.find(p=>workId(p)===workId(row))
  if(!live||live.rank==='候选'||JSON.stringify(live.concepts)!==baseline){out.textContent='文献或标注已变化，请重新打开。';return}
  const concepts={problem:[],method:[]}
  for(const [i,k] of keys.entries()){
   const seen=new Set()
   for(const line of fields[i].value.split('\n')){
    const label=line.trim(),id=labelKey(label)
    if(label.length>120){out.textContent='每项最多 120 个字符';return}
    if(id&&!seen.has(id))concepts[k].push(label)
    seen.add(id)
   }
  }
  button.disabled=true
  try{
   await persistLibrary({...s,papers:s.papers.map(p=>p===live?{...p,concepts}:p)})
   baseline=JSON.stringify(concepts)
   out.textContent='标注已保存'
   document.dispatchEvent(new Event('researchchange'))
   if(tab==='探索'&&scene?.index)focusTree()
  }catch(e){out.textContent=String(e)}finally{button.disabled=false}
 }
 return panel
}
function showPaper(p){
 const dialog=document.createElement('dialog')
 dialog.className='paperPanel paperGlass'
 dialog.setAttribute('aria-labelledby','paperDetailTitle')
 document.body.append(dialog)
 const initial=document.activeElement
 const list=tab==='候选'&&p.rank==='候选'?s.papers.filter(x=>x.rank==='候选'):[p]
 let index=Math.max(0,list.indexOf(p))
 dialog.onclose=()=>{
  if(initial?.isConnected&&!document.querySelector('dialog[open]'))initial.focus({preventScroll:true})
  // Native close releases focus immediately. Retain only the outgoing visual transition.
  const exit=dialog.getAnimations().find(animation=>animation.transitionProperty==='transform')
  if(exit)exit.finished.then(()=>dialog.remove(),()=>dialog.remove())
  else dialog.remove()
 }
 bindDrawer(dialog,false)
 dialog.addEventListener('keydown',e=>{
  if(e.key==='Escape')e.stopPropagation()
  if(e.target.matches('textarea,input,select'))return
  if(e.key==='ArrowRight'&&index<list.length-1)display(++index)
  if(e.key==='ArrowLeft'&&index>0)display(--index)
 })
 function display(i){
  const row=list[i]
  const text=abstractText(row.abstract)
  dialog.innerHTML='<header><span class="eyebrow">PAPER　/　'+(i+1)+' · '+list.length+'</span><span class="space"></span><button id="askPaper">询问 AI</button><button title="上一篇" id="pPrev">上一篇</button><button title="下一篇" id="pNext">下一篇</button><button aria-label="关闭" id="pClose">关闭</button></header>'+
   '<section><small>'+esc([row.year,row.venue].filter(Boolean).join('　·　'))+'</small><h2 id="paperDetailTitle">'+esc(row.title)+'</h2><p class="paperByline"></p>'+
   '<div class="paths">'+row.paths.map(a=>'<span class="tag">'+(row.primaryPath?(JSON.stringify(row.primaryPath)===JSON.stringify(a)?'主要 · ':'关联 · '):'')+esc(a.join(' › '))+'</span>').join('')+'</div>'+
   paperTagStrip(row)+'<button id="extractPaper">AI 结构化分析</button><h3>摘要</h3><div class="abstract" dir="auto"></div><p class="origin" role="status"></p>'+
   '<button id="getAbstract">联网补查摘要</button><hr><small>DOI　'+esc(row.doi||'未提供')+'<br>收录日期　'+esc(row.date)+'　·　'+esc(row.rank)+'</small>'+
   (row.citationLinks||[]).map(l=>'<p>'+esc(l.direction==='引用它'?'本篇引用':'引用本篇')+' · '+esc(l.title)+'</p>').join('')+'</section>'
  const q=v=>dialog.querySelector(v)
  const byline=q('.paperByline')
  if(byline)row.authors.forEach((name,i)=>{
   const b=document.createElement('button')
   b.type='button';b.className='byAuthor';b.textContent=name
   b.onclick=()=>openPaperAuthor(row,i);byline.append(b)
  })
  if(!row.preview&&row.rank!=='候选'&&s.papers.some(p=>workId(p)===workId(row)))q('#extractPaper').before(paperLabelEditor(row))
  if(row.source==='arXiv'&&/^https:\/\/arxiv\.org\/abs\/[a-zA-Z0-9.\/-]+$/.test(row.url||'')&&!window.__TAURI__){
   const link=document.createElement('button')
   link.textContent='在 arXiv 核对原文 ↗'
   link.onclick=()=>send('news-open',row.url).catch(()=>{})
   q('#extractPaper').after(link)
  }
  if(!row.preview&&typeof paperCache==='function'&&typeof indexedDB!=='undefined'){
   const panel=document.createElement('details')
   panel.innerHTML='<summary>论文正文 · 本机索引</summary><small>支持文字版 PDF，先查已关联正文和本机 Zotero，再按需读取公开正文。文本只缓存在本机，AI 分析时会发送相关节选。</small><div></div><output></output>'
   q('#extractPaper').after(panel)
   const status=panel.querySelector('output')
   function show(doc){status.textContent=doc?doc.origin+' · 已索引 '+doc.sections.length+' 段':'未找到可核对的正文'}
   function action(label,fn){
    const b=document.createElement('button');b.textContent=label
    b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){status.textContent=String(e)}finally{b.disabled=false}}
    panel.querySelector('div').append(b)
   }
   if(!window.__TAURI__)action('关联 PDF',async()=>{
    const text=await send('paper-pdf')
    if(!text)return
    const doc=indexPaperText(text,row.title,'本地 PDF')
    if(!doc)throw Error('题名不符或无法提取正文，请选择对应的文字版 PDF。')
    await paperCache(row,doc);show(doc)
   })
   action('查找正文',async()=>{status.textContent='正在查找…';await readPaperSections(row,'',true);show(await paperCache(row))})
   action('清除索引',async()=>{await paperCache(row,null);status.textContent='已清除，原文件保留。'})
   panel.ontoggle=()=>{if(panel.open)paperCache(row).then(show).catch(()=>{status.textContent='无法访问本机索引'})}
  }
  q('#extractPaper').hidden=!!row.preview
  q('#extractPaper').onclick=()=>openExtraction(row)
  q('#askPaper').onclick=()=>openAssistant({name:'当前论文',papers:[row],path:row.primaryPath||row.paths[0]})
  q('#pClose').onclick=()=>dialog.close()
  q('#pPrev').hidden=q('#pNext').hidden=list.length<2
  q('#pPrev').disabled=!i;q('#pNext').disabled=i===list.length-1
  q('#pPrev').onclick=()=>display(--index);q('#pNext').onclick=()=>display(++index)
  const box=q('.abstract'),origin=q('.origin'),button=q('#getAbstract')
  box.textContent=text||'本地暂无摘要。'
  origin.textContent=text?'来源 · '+(row.abstractSource||row.source||'本地文献'):row.doi?'补查仅向 Crossref、OpenAlex 发送论文 DOI。':'缺少 DOI，可重新导入包含摘要的文献条目。'
  if(!text&&row.aiAbstract?.text){
   box.textContent=row.aiAbstract.text
   origin.textContent='AI 生成摘要 · 基于公开正文节选 · '+row.aiAbstract.model+' · '+row.aiAbstract.date.slice(0,10)+' · '+row.aiAbstract.url
  }
  button.hidden=!!row.preview||!!text||!row.doi
  button.onclick=async()=>{
   button.disabled=true;origin.textContent='正在按 DOI 查询…'
   try{
    const result=await fetchAbstract(row)
    const target=s.papers.find(x=>x._id===row._id&&x.doi===row.doi)
    if(!target){origin.textContent='文献已发生变化，请重新打开详情。';return}
    Object.assign(target,result);Object.assign(row,result)
    box.textContent=result.abstract;origin.textContent='来源 · '+result.abstractSource
    button.hidden=true
    await save();document.dispatchEvent(new Event('researchchange'))
   }catch(e){origin.textContent=e.message;button.disabled=false}
  }
  dialog.scrollTop=0
  if(dialog.open)q('#pClose').focus({preventScroll:true})
 }
 display(index);dialog.showModal()
}

