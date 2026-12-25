function abstractOA(work){
 const words=[]
 for(const [word,positions] of Object.entries(work.abstract_inverted_index||{})){
  if(!Array.isArray(positions))continue
  for(const n of positions)if(Number.isInteger(n)&&n>=0&&n<40000)words[n]=word
 }
 return words.join(' ').trim()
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
  if(row&&!e.target.closest('button')&&!window.getSelection().toString())actions[row.dataset.open]?.()
 })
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
  if(e.key==='ArrowRight'&&index<list.length-1)display(++index)
  if(e.key==='ArrowLeft'&&index>0)display(--index)
 })
 function display(i){
  const row=list[i]
  const text=abstractText(row.abstract)
  dialog.innerHTML='<header><span class="eyebrow">PAPER　/　'+(i+1)+' · '+list.length+'</span><span class="space"></span><button id="askPaper">✦ 问 AI</button><button title="上一篇" id="pPrev">←</button><button title="下一篇" id="pNext">→</button><button aria-label="关闭" id="pClose">×</button></header>'+
   '<section><small>'+esc([row.year,row.venue].filter(Boolean).join('　·　'))+'</small><h2 id="paperDetailTitle">'+esc(row.title)+'</h2><p>'+esc(row.authors.join(' · '))+'</p>'+
   '<div class="paths">'+row.paths.map(a=>'<span class="tag">'+esc(a.join(' › '))+'</span>').join('')+'</div>'+
   '<button id="extractPaper">✦ AI 结构化分析</button><h3>摘要</h3><div class="abstract" dir="auto"></div><p class="origin" role="status"></p>'+
   '<button id="getAbstract">联网补查摘要</button><hr><small>DOI　'+esc(row.doi||'未提供')+'<br>收录日期　'+esc(row.date)+'　·　'+esc(row.rank)+'</small>'+
   (row.citationLinks||[]).map(l=>'<p>'+esc(l.direction==='引用它'?'本篇引用':'引用本篇')+' · '+esc(l.title)+'</p>').join('')+'</section>'
  const q=v=>dialog.querySelector(v)
  if(row.source==='arXiv'&&/^https:\/\/arxiv\.org\/abs\/[a-zA-Z0-9.\/-]+$/.test(row.url||'')&&!window.__TAURI__){
   const link=document.createElement('button')
   link.textContent='在 arXiv 核对原文 ↗'
   link.onclick=()=>send('news-open',row.url).catch(()=>{})
   q('#extractPaper').after(link)
  }
  q('#extractPaper').hidden=!!row.preview
  q('#extractPaper').onclick=()=>openExtraction(row)
  q('#askPaper').onclick=()=>openAssistant({name:'当前论文',papers:[row],path:row.paths[0]})
  q('#pClose').onclick=()=>dialog.close()
  q('#pPrev').disabled=!i;q('#pNext').disabled=i===list.length-1
  q('#pPrev').onclick=()=>display(--index);q('#pNext').onclick=()=>display(++index)
  const box=q('.abstract'),origin=q('.origin'),button=q('#getAbstract')
  box.textContent=text||'本地暂无摘要。'
  origin.textContent=text?'来源 · '+(row.abstractSource||row.source||'本地文献'):row.doi?'补查仅向 Crossref、OpenAlex 发送论文 DOI。':'缺少 DOI，可重新导入包含摘要的文献条目。'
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

