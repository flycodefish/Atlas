const examplePairs=[
 ['数据异构','如何减轻客户端漂移？','局部优化修正'],
 ['数据异构','如何减轻客户端漂移？','控制变量'],
 ['数据异构','如何控制每步类别构成？','样本级调度'],
 ['数据异构','如何控制每步类别构成？','互补节点分组'],
 ['数据异构','稀缺类别如何参与训练？','样本级调度'],
 ['拓扑优化','如何选择协作伙伴？','互补节点分组'],
 ['拓扑优化','如何适应节点退出？','动态邻域重构'],
 ['通信效率','如何减少重复传输？','稀疏通信'],
 ['通信效率','量化误差如何累积？','误差反馈'],
 ['安全与鲁棒性','恶意更新如何传播？','动态邻域重构'],
 ['安全与鲁棒性','如何区分异构与异常？','行为审计']
]
const lensNames={problem:'研究问题',method:'技术路线',field:'研究方向'}
function conceptIndex(items,suggestions,root,demo){
 const nodes=new Map(),edges=new Map()
 const pending=[],seen=new Set()
 function point(kind,name,p,source,quote){
  const id=JSON.stringify([kind,name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()])
  if(!nodes.has(id))nodes.set(id,{kind,name,id,papers:new Set(),sources:new Set(),proof:new Map()})
  const x=nodes.get(id)
  if(p){
   x.papers.add(p)
   if(!x.proof.has(p))x.proof.set(p,new Set())
   x.proof.get(p).add(source+(quote?' · '+quote:''))
  }
  x.sources.add(source)
  return x
 }
 function link(a,b,p){
  if(a.id===b.id)return
  const key=JSON.stringify([a.id,b.id].sort())
  if(!edges.has(key))edges.set(key,{a,b,papers:new Set()})
  if(p)edges.get(key).papers.add(p)
 }
 if(demo){
  for(const [topic,q,m] of examplePairs){
   if(root.includes('数据异构')&&topic!=='数据异构')continue
   if(['通信效率','拓扑优化','安全与鲁棒性'].includes(root.at(-1))&&topic!==root.at(-1))continue
   link(point('problem',q,null,'示例'),point('method',m,null,'示例'))
  }
 }else{
  const accepted=new Map()
  for(const q of suggestions||[])if(['已采纳','待审'].includes(q.status)&&q.kind!=='field')for(const id of q.ids){
   if(!accepted.has(id))accepted.set(id,[])
   accepted.get(id).push(q)
  }
  for(const p of items){
   if(p.rank==='候选'||seen.has(workId(p)))continue
   seen.add(workId(p))
   const concepts=new Set(),fields=new Set()
   function add(kind,value,source,quote){
    if(typeof value==='string'&&value.trim())concepts.add(point(kind,value.trim(),p,source,quote))
   }
   for(const q of accepted.get(workId(p))||[])if(under(q.path,root)||under(root,q.path)){
    if(q.status==='待审')pending.push({p,label:'研究问题',text:q.name,reason:q.why})
    else add('problem',q.name,'已采纳 AI 建议')
   }
   if(p.analysis&&analysisState(p)==='已分析')for(const f of p.analysis.fields){
    if(!['研究问题','技术路线'].includes(f.label)||!f.quote||!researchText(p).includes(f.quote))continue
    if(f.status==='待审')pending.push({p,label:f.label,text:f.text,quote:f.quote})
    if(f.status==='已采纳')add(f.label==='研究问题'?'problem':'method',f.text,'已审核摘要分析',f.quote)
   }
   for(const v of p.tags||[]){
    const m=/^(问题|研究问题|problem|技术|方法|技术路线|method)[:：]\s*(.+)$/i.exec(v)
    if(m)add(/问题|problem/i.test(m[1])?'problem':'method',m[2],'导入标签')
   }
   for(const kind of ['problem','method'])for(const value of p.concepts?.[kind]||[])add(kind,value,'个人标注')
   for(const path of p.paths){
    if(/[?？]$/.test(path.at(-1))&&under(path,root))add('problem',path.at(-1),'问题路径')
    const branch=under(path,root)?path.slice(0,root.length+1):path
    if(branch.length>1)fields.add(point('field',branch.join(' › '),p,'文献路径'))
   }
   const all=[...fields,...concepts]
   for(let i=0;i<all.length;i++)for(let j=0;j<i;j++)link(all[i],all[j],p)
  }
 }
 return {nodes,pending,edges:[...edges.values()].sort((a,b)=>b.papers.size-a.papers.size)}
}
function conceptPanel(html){
 document.getElementById('mapLayers').hidden=true
 stopClock(scene);syncClock(scene)
 const d=$('#drawer')
 d.innerHTML=btn('关闭 ×',closeDrawer)+html;d.inert=false;d.classList.add('open');d.scrollTop=0
}
function conceptEditor(g){
 const items=g.index.items
 if(!items.length){conceptPanel('<h2>标注问题与技术</h2><p>此范围没有已确认文献。请先收录文献或切换到全部时间。</p>'+btn('前往导入',()=>{tab='导入';render()}));return}
 conceptPanel('<h2>标注问题与技术</h2><p>搜索已有标注或直接填写，每行一项。标注随工作空间保存，不改动原始标签。</p><select id="chooseWork">'+items.map((p,i)=>'<option value="'+i+'">'+esc(p.title)+'</option>').join('')+'</select><label>研究问题<textarea rows="4" id="questionText"></textarea></label><label>技术路线<textarea rows="4" id="methodText"></textarea></label><button id="applyLabels" class="primary">保存并查看</button>')
 const select=$('#chooseWork'),question=$('#questionText'),method=$('#methodText')
 const resetLookup=attachLabelSearch([question,method])
 select.onchange=()=>{resetLookup();const labels=items[select.value].concepts||{};question.value=(labels.problem||[]).join('\n');method.value=(labels.method||[]).join('\n')}
 select.onchange()
 ;(g.lens==='method'?method:question).focus()
 $('#applyLabels').onclick=async e=>{
  const split=x=>[...new Map(x.value.split('\n').map(v=>v.trim()).filter(Boolean).map(v=>[labelKey(v),v])).values()]
  const concepts={problem:split(question),method:split(method)}
  if([...concepts.problem,...concepts.method].some(x=>x.length>120))return notify('单项请控制在 120 字以内')
  const next=structuredClone(s),p=next.papers.find(x=>x._id===items[select.value]._id)
  if(!p)return notify('请重新选择文献')
  p.concepts=concepts;e.target.disabled=true
  try{
   await persistLibrary(next)
   if(scene!==g)return
   g.example=false;g.lens=concepts[g.lens]?.length?g.lens:concepts.problem.length?'problem':'method';g.labelGroup='';g.offset=0;g.pinned=[]
   closeDrawer();focusTree();notify('已保存个人标注')
  }catch(err){e.target.disabled=false;notify(err.message)}
 }
}
function evidence(g,a,b){
 const shared=[...a.papers].filter(p=>!b||b.papers.has(p))
 const headline=b?a.name+' × '+b.name:a.name
 const explanation=g.isDemo?'内置示例，仅用于说明可能的研究思路，没有绑定真实论文。':b?'两者同现于 '+shared.length+' 篇已确认文献。共同标注不代表因果关系或方法有效性。':'依据 · '+[...a.sources].join('、')
 const links=(g.concepts?.edges||[]).filter(e=>(e.a===a||e.b===a)&&e.papers.size>=(g.isDemo?0:1)).map(e=>e.a===a?e.b:e.a)
 const compare=()=>{
  g.pinned=g.pinned.includes(a.id)?g.pinned.filter(id=>id!==a.id):[...g.pinned.slice(-1),a.id]
  closeDrawer();focusTree()
  if(g.pinned.length===2)evidence(g,...g.pinned.map(id=>g.concepts.nodes.get(id)))
 }
 conceptPanel('<div class="eyebrow">'+(g.isDemo?'DEMO · 示例':b?'共同文献':lensNames[a.kind])+'</div><h2>'+esc(headline)+'</h2><p>'+esc(explanation)+'</p>'+
 (!g.isDemo&&shared.length?btn('✦ 询问这些论文',()=>openAssistant({name:headline,path:g.index.root,papers:shared,prompt:'请根据本地选中的论文，分析「'+headline+'」的主要方法、证据和局限。'}))+btn('查看合作网络',()=>networkPanel(shared)):'')+
 (!g.isDemo&&a.kind!=='field'&&(!b||b.kind!=='field'&&b.kind!==a.kind)?btn('在矩阵中查看',()=>openCross(g,true,[a,b].filter(Boolean))):'')+
 (!b&&!g.isDemo?btn(g.pinned.includes(a.id)?'解除固定':'固定对比',compare):'')+
 (b?btn('‹ 返回 '+a.name,()=>evidence(g,a)):'')+
 (b&&!g.isDemo?'<p>'+esc(a.name)+' · '+a.papers.size+' 篇<br>'+esc(b.name)+' · '+b.papers.size+' 篇</p>':'')+
 (!b&&a.children?btn('展开分组',()=>focusConcept(g,a)):'')+
 (!b?['problem','method','field'].filter(kind=>kind!==a.kind).map(kind=>{
   const items=links.filter(x=>x.kind===kind).map(x=>({x,count:[...a.papers].filter(p=>x.papers.has(p)).length})).sort((a,b)=>b.count-a.count)
   return items.length?'<h3>关联'+lensNames[kind]+'</h3>'+items.map(({x,count})=>btn(x.name+(g.isDemo?'':' · '+count+' 篇'),()=>evidence(g,a,x))).join(''):''
  }).join(''):'')+
 (b?[a,b].filter(x=>x.kind!=='field').map(x=>btn('定位 · '+x.name,()=>{
   focusConcept(g,x)
 })).join(''):'')+
 shared.map(p=>btn(p.title,()=>showPaper(p))).join(''))
}
function crossingIndex(g){
 const currentPath=g.index.root
 const rows=g.index.items.filter(p=>p.paths.length>1)
 const pairs=new Map()
 for(const p of rows){
  const inside=p.paths.filter(a=>under(a,currentPath))
  for(const x of inside)for(const y of p.paths){
   if(under(x,y)||under(y,x))continue
   const [a,b]=[x.join(' › '),y.join(' › ')].sort()
   const key=JSON.stringify([a,b])
   if(!pairs.has(key))pairs.set(key,{a,b,papers:new Set()})
   pairs.get(key).papers.add(p)
  }
 }
 const entries=[...pairs.values()].filter(e=>e.papers.size>=g.minShared).sort((a,b)=>b.papers.size-a.papers.size)
 conceptPanel('<h2>跨分支文献</h2><p>当前范围内同时归入不同路径的论文。每对路径至少 '+g.minShared+' 篇。</p>'+
 (entries.length?entries.map(e=>'<details><summary>'+esc(e.a)+' × '+esc(e.b)+' · '+e.papers.size+' 篇</summary>'+[...e.papers].map(p=>btn(p.title,()=>showPaper(p))).join('')+'</details>').join(''):'<p>暂无匹配的跨分支文献。</p>'))
}
function installLinks(g){
 Object.assign(g,{pinned:[],minShared:1,lines:true,example:null})
 $('#universe').insertAdjacentHTML('beforeend','<div id="mapOptions"><button id="layerToggle">关联</button><div id="mapLayers" hidden></div></div><svg id="bridges" aria-label="横向关联"></svg>')
 $('#layerToggle').onclick=()=>{const p=$('#mapLayers');p.hidden=!p.hidden}
}
// Project one side of the graph onto its groups, counting each paper once.
function groupedConcepts(index,catalog,kind){
 const nodes=new Map(),byNode=new Map(),pairs=new Map()
 for(const n of index.nodes.values()){
  const groups=n.kind===kind?labelGroups(catalog,kind,n.name):[]
  if(!groups.length){nodes.set(n.id,n);byNode.set(n,[n]);continue}
  byNode.set(n,groups.map(name=>{
   const id=JSON.stringify(['group',kind,name])
   if(!nodes.has(id))nodes.set(id,{id,name,kind,children:[],sources:new Set(['分组内文献去重']),papers:new Set()})
   const parent=nodes.get(id)
   parent.children.push(n)
   for(const p of n.papers)parent.papers.add(p)
   return parent
  }))
 }
 for(const edge of index.edges){
  for(const a of byNode.get(edge.a))for(const b of byNode.get(edge.b)){
   if(a===b||a.kind===b.kind)continue
   const key=JSON.stringify([a.id,b.id].sort())
   if(!pairs.has(key))pairs.set(key,{a,b,papers:new Set()})
   for(const p of edge.papers)pairs.get(key).papers.add(p)
  }
 }
 return {nodes,edges:[...pairs.values()].sort((a,b)=>b.papers.size-a.papers.size),pending:index.pending}
}
function focusConcept(g,x){
 g.lens=x.kind
 g.labelGroup=x.children?x.name:''
 g.flatLabels=!x.children
 g.anchor=x.children?'':x.id
 g.offset=0;g.pinned=[];g.example=false;g.personal=false;g.fit=null;g.refit=true
 closeDrawer();focusTree()
}
function exploreContext(g){
 const scope=g.index.items
 const lens=g.lens
 const pinned=(g.pinned||[]).map(id=>g.concepts?.nodes.get(id)).filter(n=>n&&n.kind===lens)
 if(pinned.length&&!g.isDemo){
  const name=pinned.map(n=>n.name).join(' × ')
  return {name,path:g.index.root,papers:[...new Set(pinned.flatMap(n=>[...n.papers]))],prompt:'根据固定节点的本地文献分析「'+name+'」，区分各自的证据和共同点。'}
 }
 const filtered=['problem','method'].includes(lens)&&!g.isDemo&&g.concepts
 const papers=filtered?[...new Set([...g.concepts.nodes.values()].filter(n=>n.kind===lens).flatMap(n=>[...n.papers]))]:scope
 const name=(filtered?(g.labelGroup||lensNames[lens]):lensNames[lens]||({author:'学者合作',paper:'论文关系'})[lens]||'当前地图')+' · '+timeScope(g)
 const intent=({problem:'归纳已研究的问题、代表方法和证据不足之处',method:'比较技术路线、适用条件和局限',author:'依据署名与论文比较研究重点，不要假定同名作者是同一人',paper:'归纳这些论文之间的联系，区分明确引用与推测'})[lens]||'梳理主要问题和技术路线，列出代表论文'
 return {name,path:g.index.root,papers,prompt:'请根据当前选中的本地论文，'+intent+'。'}
}
function setupLinks(g){
 const transparent=document.getElementById('mapLayers')
 if(transparent)transparent.hidden=true
 const eligible=['problem','method'].includes(g.lens)
 $('#mapOptions').hidden=!(eligible||g.lens==='field')
 const real=eligible?conceptIndex(g.index.items,s.suggestions,g.index.root,false):null

 g.isDemo=eligible&&!g.since&&!g.until&&g.example===true
 g.concepts=g.isDemo?conceptIndex([],[],g.index.root,true):real
 const groups=new Set()
 if(real&&!g.isDemo){
  const members=new Set()
  for(const n of real.nodes.values())if(n.kind===g.lens){
   for(const group of labelGroups(s.labelCatalog,n.kind,n.name)){
    groups.add(group)
    if(group===g.labelGroup)members.add(n.id)
   }
  }
  if(groups.has(g.labelGroup)){
   const visible=new Set(members)
   real.edges=real.edges.filter(e=>{
    if(!members.has(e.a.id)&&!members.has(e.b.id))return false
    if(e.a.kind===g.lens&&!members.has(e.a.id)||e.b.kind===g.lens&&!members.has(e.b.id))return false
    visible.add(e.a.id);visible.add(e.b.id);return true
   })
   for(const id of real.nodes.keys())if(!visible.has(id))real.nodes.delete(id)
  }else{
   g.labelGroup=''
   if(groups.size&&!g.flatLabels)g.concepts=groupedConcepts(real,s.labelCatalog,g.lens)
  }
 }
 g.pinned=g.pinned.filter(id=>g.concepts?.nodes.get(id)?.kind===g.lens)
 g.minShared=g.isDemo?0:Math.max(1,g.minShared)
 const refresh=()=>{closeDrawer();focusTree()}
 $('#layerToggle').textContent=(eligible?'分组与标注':'关联'+(g.lines?' ✓':''))+(g.pinned.length?' · 固定 '+g.pinned.length:'')
 $('#mapLayers').innerHTML=(eligible?'':btn(g.lines?'隐藏连线':'显示连线',()=>{g.lines=!g.lines;refresh()}))+
 (eligible||g.isDemo?'':[1,2,3].map(n=>btn('≥ '+n+' 篇',()=>{g.minShared=n;refresh()},n===g.minShared?'active':'')).join(''))+
 (eligible&&!g.since&&!g.until?btn(g.isDemo?'切换真实数据':'查看 DFL 示例',()=>{g.example=!g.isDemo;g.offset=0;g.pinned=[];refresh()}):'')+
 (!g.isDemo?btn('跨分支文献',()=>crossingIndex(g)) :'')+(eligible?'':btn('标注文献',()=>conceptEditor(g)))+
 (g.pinned.length?btn('清除固定',()=>{g.pinned=[];refresh()}):'')
 g.groupPicker=null
 if(groups.size){
  $('#mapLayers').insertAdjacentHTML('beforeend',btn(g.flatLabels?'按分组查看':'展开全部标注',()=>{g.flatLabels=!g.flatLabels;g.labelGroup='';g.offset=0;g.anchor='';refresh()}))
  const select=document.createElement('select')
  const label=atlasLocale.t(g.lens==='problem'?'全部问题主题':'全部路线分组')
  select.setAttribute('aria-label',label)
  select.add(new Option(label,''))
  for(const group of groups)select.add(new Option(group,group))
  select.value=g.labelGroup||''
  select.onchange=()=>{g.labelGroup=select.value;g.offset=0;g.anchor='';refresh()}
  g.groupPicker=select
 }
 $('#bridges').replaceChildren()
 g.bridges=[]
}
function drawConcepts(g,node,paginate,w,mid,top,bottom){
 const kind=g.lens,name=lensNames[kind],color=kind==='method'?palette.nodes[3]:palette.nodes[0]
 const group=x=>g.isDemo||x.children||g.labelGroup?'':labelGroups(s.labelCatalog,kind,x.name).join(' / ')
 const entries=[...g.concepts.nodes.values()].filter(x=>x.kind===kind).sort((a,b)=>
  Number(b.id===g.anchor)-Number(a.id===g.anchor)||Number(g.pinned.includes(b.id))-Number(g.pinned.includes(a.id))||
  Number(!!b.children)-Number(!!a.children)||group(a).localeCompare(group(b),'zh')||b.papers.size-a.papers.size)
 const page=paginate(entries,Math.max(1,Math.floor((bottom-top)/62)+1))
 const info=$('#info'),hint=$('#hint')
 const annotate=()=>conceptEditor(g)
 const back=()=>{closeDrawer();backInExplorer(g)}
 const nested=g.labelGroup&&!g.isDemo
 const picker=g.groupPicker
 if(picker&&!g.isDemo){
  picker.className='conceptScope'
  info.append(picker)
 }
 info.insertAdjacentHTML('beforeend',(g.isDemo?'':btn('标注文献',annotate))+(nested?btn('返回全部'+name,back):''))
 if(!entries.length){
  const message='暂无'+name+'标注'
  hint.textContent=message
  node([null,'empty',kind],w*.37,mid,'hub emptyConcept',color,null,message+' · 点击标注',annotate,0,0)
  return
 }
 if(g.isDemo){
  info.querySelector('.eyebrow').textContent='DFL 示例 · '+name
  info.querySelector('h2').textContent='示例'+name
 }
 const parent=nested?node([null,'labelGroup',kind,g.labelGroup],w*.23,mid,'branch conceptParent',color,null,
  '‹ '+g.labelGroup,back,new Set(entries.flatMap(x=>[...x.papers])).size,0):null
 page.forEach((x,i)=>{
  const y=mid+(i-(page.length-1)/2)*Math.min(110,Math.max(72,(bottom-top)*.68/Math.max(1,page.length-1)),(bottom-top)/Math.max(1,page.length-1))
  const label=(x.children?'▸ ':'')+(group(x)?group(x)+' › ':'')+x.name+(x.papers.size?' · '+x.papers.size:'')
  const n=node([null,kind,x.id],w*(nested?.53:.32),y,'concept '+kind,color,parent,label,
   ()=>x.children?focusConcept(g,x):evidence(g,x),x.papers.size,0)
  n.b.classList.toggle('locked',g.pinned.includes(x.id))
  n.b.title=label+' · '+[...x.sources].join(' / ')
 })
 hint.textContent=g.isDemo?'DFL 示例 · 不计入个人统计':(entries.some(x=>x.children)?'点击分组展开 · ':'')+
  '点击'+name+'查看关联'+(kind==='problem'?'技术路线':'研究问题')+'和论文'
}
function fieldLinks(g){
 const visible=[]
 for(const n of g.nodes.values())if(n.show&&n.path&&n.path[0]&&n.path.length>g.index.root.length){
  const branch=g.index.get(n.path)
  if(branch?.papers.size)visible.push([n,branch])
 }
 const pairs=[]
 for(let i=0;i<visible.length;i++)for(let j=0;j<i;j++){
  const [u,a]=visible[i],[v,b]=visible[j]
  if(under(a.path,b.path)||under(b.path,a.path))continue
  const common=[...a.papers].filter(p=>b.papers.has(p))
  if(common.length>=g.minShared)pairs.push({u,v,a,b,count:common.length})
 }
 const topic=b=>({name:b.path.join(' › '),kind:'field',papers:b.papers})
 for(const {u,v,a,b,count} of pairs.sort((a,b)=>b.count-a.count).slice(0,16))addBridge(g,u,v,topic(a),topic(b),count,false)
}
function addBridge(g,u,v,a,b,count,cross){
 if(!u||!v||!g.lines||count<g.minShared)return
 const svg=$('#bridges'),ns=svg.namespaceURI
 const el=document.createElementNS(ns,'g')
 const title=a.name+' × '+b.name+(g.isDemo?' · 示例':' · '+count+' 篇')
 el.setAttribute('aria-label',title);el.setAttribute('role','button');el.setAttribute('tabindex','0')
 el.innerHTML='<title>'+esc(title)+'</title><path class="trace"/><path class="hit"/>'
 el.firstElementChild.nextElementSibling.style.strokeWidth=Math.min(4,1+count*.65)
 if(g.isDemo)el.classList.add('example')
 if(cross&&g.pinned.includes(a.id)&&g.pinned.includes(b.id))el.classList.add('paired')
 el.onclick=()=>evidence(g,a,b)
 el.onkeydown=e=>{if(e.key==='Enter')el.onclick()}
 svg.append(el);g.bridges.push({u,v,el,cross})
}
function moveBridges(g){
 for(const {u,v,el,cross} of g.bridges||[]){
  const x=u.u+(cross?Math.min((v.u-u.u)*.72,(u.width+4)*Math.min(1.45,Math.sqrt(g.z))):0),y=u.v
  const bend=Math.min(x,v.u)-Math.min(115,Math.abs(y-v.v)*.5+28)
  const m=cross?(x+v.u)/2:bend
  const path='M'+x+' '+y+' C '+m+' '+y+' '+m+' '+v.v+' '+v.u+' '+v.v
  el.children[1].setAttribute('d',path);el.children[2].setAttribute('d',path)
  const alpha=Math.min(u.a,v.a)
  el.style.opacity=alpha
  el.classList.toggle('offscreen',alpha<.08)
  const tabIndex=alpha<.08?-1:0
  if(el.tabIndex!==tabIndex)el.tabIndex=tabIndex
 }
}




function solutionIndex(index){
 const rows=new Map(),paired=new Set()
 for(const node of index.nodes.values())if(node.kind!=='field')rows.set(node.id,{node,links:[],papers:new Set()})
 for(const edge of index.edges){
  const a=rows.get(edge.a.id),b=rows.get(edge.b.id)
  if(!a||!b||a.node.kind===b.node.kind||!edge.papers.size)continue
  for(const [row,other] of [[a,b],[b,a]]){
   row.links.push({node:other.node,papers:[...edge.papers]})
   for(const p of edge.papers){row.papers.add(p);paired.add(p)}
  }
 }
 const sorted=[...rows.values()].sort((a,b)=>b.papers.size-a.papers.size||b.node.papers.size-a.node.papers.size)
 return {problem:sorted.filter(r=>r.node.kind==='problem'),method:sorted.filter(r=>r.node.kind==='method'),paired,pending:index.pending}
}
