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
 conceptPanel('<h2>标注问题与技术</h2><p>选择一篇文献，每行一项。标注随工作空间保存，不改动原始标签。</p><select id="chooseWork">'+items.map((p,i)=>'<option value="'+i+'">'+esc(p.title)+'</option>').join('')+'</select><label>研究问题<textarea rows="4" id="questionText"></textarea></label><label>技术路线<textarea rows="4" id="methodText"></textarea></label><button id="applyLabels" class="primary">保存并查看</button>')
 const select=$('#chooseWork'),question=$('#questionText'),method=$('#methodText')
 select.onchange=()=>{const labels=items[select.value].concepts||{};question.value=(labels.problem||[]).join('\n');method.value=(labels.method||[]).join('\n')}
 select.onchange()
 $('#applyLabels').onclick=async e=>{
  const split=x=>[...new Set(x.value.split('\n').map(v=>v.trim()).filter(Boolean))]
  const concepts={problem:split(question),method:split(method)}
  if([...concepts.problem,...concepts.method].some(x=>x.length>120))return notify('单项请控制在 120 字以内')
  const next=structuredClone(s),p=next.papers.find(x=>x._id===items[select.value]._id)
  if(!p)return notify('请重新选择文献')
  p.concepts=concepts;e.target.disabled=true
  try{
   await persistLibrary(next)
   if(scene!==g)return
   g.example=false;g.lens=concepts.problem.length?'problem':'method';g.offset=0;g.pinned=[]
   closeDrawer();focusTree();notify('已保存个人标注')
  }catch(err){e.target.disabled=false;notify(err.message)}
 }
}
function evidence(g,a,b){
 const shared=[...a.papers].filter(p=>!b||b.papers.has(p))
 const headline=b?a.name+' × '+b.name:a.name
 const explanation=g.isDemo?'内置示例，仅用于说明可能的研究思路，没有绑定真实论文。':b?'两者同现于 '+shared.length+' 篇已确认文献。共同标注不代表因果关系或方法有效性。':'依据 · '+[...a.sources].join('、')
 const links=(g.concepts?.edges||[]).filter(e=>(e.a===a||e.b===a)&&e.papers.size>=g.minShared).map(e=>e.a===a?e.b:e.a)
 const compare=()=>{
  g.pinned=g.pinned.includes(a.id)?g.pinned.filter(id=>id!==a.id):[...g.pinned.slice(-1),a.id]
  closeDrawer();focusTree()
  if(g.pinned.length===2)evidence(g,...g.pinned.map(id=>g.concepts.nodes.get(id)))
 }
 conceptPanel('<div class="eyebrow">'+(g.isDemo?'DEMO · 示例':b?'共同文献':lensNames[a.kind])+'</div><h2>'+esc(headline)+'</h2><p>'+esc(explanation)+'</p>'+
 (!b&&!g.isDemo?btn(g.pinned.includes(a.id)?'解除固定':'固定对比',compare):'')+
 (b&&!g.isDemo?'<p>'+esc(a.name)+' · '+a.papers.size+' 篇<br>'+esc(b.name)+' · '+b.papers.size+' 篇</p>':'')+
 (!b&&links.length?'<h3>关联节点</h3>'+links.slice(0,24).map(x=>btn(x.name,()=>evidence(g,a,x))).join(''):'')+
 (b?[a,b].filter(x=>x.kind!=='field').map(x=>btn('定位 · '+x.name,()=>{
   g.lens=x.kind;g.anchor=x.id;g.offset=0;closeDrawer();focusTree()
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
function setupLinks(g){
 const transparent=document.getElementById('mapLayers')
 if(transparent)transparent.hidden=true
 const eligible=['problem','method'].includes(g.lens)
 $('#mapOptions').hidden=!(eligible||g.lens==='field')
 const real=eligible?conceptIndex(g.index.items,s.suggestions,g.index.root,false):null

 g.isDemo=eligible&&!g.since&&!g.until&&g.example===true
 g.concepts=g.isDemo?conceptIndex([],[],g.index.root,true):real
 g.pinned=g.pinned.filter(id=>g.concepts?.nodes.has(id))
 g.minShared=g.isDemo?0:Math.max(1,g.minShared)
 const refresh=()=>{closeDrawer();focusTree()}
 $('#layerToggle').textContent='关联'+(g.lines?' ✓':'')+(g.pinned.length?' · 固定 '+g.pinned.length:'')
 $('#mapLayers').innerHTML=btn(g.lines?'隐藏连线':'显示连线',()=>{g.lines=!g.lines;refresh()})+
 (g.isDemo?'':[1,2,3].map(n=>btn('≥ '+n+' 篇',()=>{g.minShared=n;refresh()},n===g.minShared?'active':'')).join(''))+
 (eligible&&!g.since&&!g.until?btn(g.isDemo?'切换真实数据':'查看 DFL 示例',()=>{g.example=!g.isDemo;g.offset=0;g.pinned=[];refresh()}):'')+
 (!g.isDemo?btn('跨分支文献',()=>crossingIndex(g)):'')+btn('标注文献',()=>conceptEditor(g))+
 (g.pinned.length?btn('清除固定',()=>{g.pinned=[];refresh()}):'')
 $('#bridges').replaceChildren()
 g.bridges=[]
}
function drawConcepts(g,node,paginate,w,mid,top,bottom){
 const left=g.lens,right=left==='problem'?'method':'problem'
 const order=kind=>[...g.concepts.nodes.values()].filter(x=>x.kind===kind).sort((a,b)=>Number(b.id===g.anchor)-Number(a.id===g.anchor)||Number(g.pinned.includes(b.id))-Number(g.pinned.includes(a.id))||b.papers.size-a.papers.size)
 const cap=Math.max(1,Math.floor((bottom-top)/55)+1)
 const first=order(left),second=order(right)
 const offset=paginate(Array.from({length:Math.max(first.length,second.length)},(_,i)=>i),cap)[0]||0
 const positions=new Map()
 const visible=first.slice(offset,offset+cap)
 const addresses=new Set(visible.map(x=>x.id))
 const neighbors=new Set()
 for(const e of g.concepts.edges){
  if(addresses.has(e.a.id))neighbors.add(e.b.id)
  if(addresses.has(e.b.id))neighbors.add(e.a.id)
 }
 const rightPage=[...new Set([...second.slice(offset,offset+cap),...second.filter(x=>neighbors.has(x.id))])].slice(0,cap)
 if(!visible.length)visible.push(...first.filter(x=>g.concepts.edges.some(e=>e.a===x&&rightPage.includes(e.b)||e.b===x&&rightPage.includes(e.a))).slice(0,cap))
 for(const [j,entries] of [first,second].entries()){
  const page=j?rightPage:visible
  page.forEach((x,i)=>{
   const y=mid+(i-(page.length-1)/2)*Math.min(84,(bottom-top)/Math.max(1,page.length-1))
   const label=x.name+(x.papers.size?' · '+x.papers.size:'')
   const n=node([null,x.kind,x.name],w*(j?.73:.32),y,'concept '+x.kind,x.kind==='method'?palette.nodes[3]:palette.nodes[0],null,label,()=>evidence(g,x),x.papers.size,0)
   n.b.classList.toggle('locked',g.pinned.includes(x.id))
   n.b.title=x.name+' · '+[...x.sources].join(' / ')
   positions.set(x.id,n)
   const light=active=>{
    const connected=new Set([n])
    for(const edge of g.bridges){
     const match=edge.u===n||edge.v===n
     edge.el.classList.toggle('muted',active&&!match)
     if(match){connected.add(edge.u);connected.add(edge.v)}
    }
    for(const target of positions.values())target.b.classList.toggle('dimmed',active&&!connected.has(target))
   }
   n.b.onmouseenter=()=>light(true);n.b.onmouseleave=()=>light(false)
  })
 }
 $('#hint').textContent=g.isDemo?'DFL 示例 · 不计入个人统计':positions.size?'点击节点固定对比 · 点击连线查看共同文献':'此范围暂无标注 · 在关联菜单中标注文献'
 const info=$('#info')
 info.insertAdjacentHTML('beforeend',btn('标注文献',()=>conceptEditor(g)))
 if(!positions.size)info.insertAdjacentHTML('beforeend','<p>可导入“问题：…”或“方法：…”标签。</p>')
 if(g.isDemo){info.querySelector('.eyebrow').textContent='DFL 示例 · '+lensNames[left];info.querySelector('h2').textContent='示例关系图'}
 for(const edge of g.concepts.edges){
  if(edge.a.kind===edge.b.kind)continue
  const a=edge.a.kind===left?edge.a:edge.b,b=a===edge.a?edge.b:edge.a
  addBridge(g,positions.get(a.id),positions.get(b.id),a,b,edge.papers.size,true)
 }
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
