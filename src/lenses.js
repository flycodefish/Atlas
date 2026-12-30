const pathKey=p=>JSON.stringify(p)
const under=(p,root)=>root.every((v,i)=>p[i]===v)
function stampOf(p,clock){
 if(clock==='pub')return paperYear(p)
 const m=String(p.date||'').match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})/)
 if(m)return Number(m[1]+m[2].padStart(2,'0')+m[3].padStart(2,'0'))
 const date=new Date(p.date)
 return Number.isFinite(+date)?date.getFullYear()*10000+(date.getMonth()+1)*100+date.getDate():0
}
function stampLabel(v){
 if(!v)return '全部'
 const t=String(v)
 return t.length===8?t.slice(0,4)+'.'+t.slice(4,6)+'.'+t.slice(6):t
}
function timeScope(g){
 return g.since?stampLabel(g.since)+' 至 '+(g.until?stampLabel(g.until):'最新'):g.until?'截至 '+stampLabel(g.until):'全部时间'
}
function mapIndex(state,global,clock,until,since=0){
 const root=global?state.path.slice(0,1):state.path
 const branches=new Map(),times=new Set(),bins=new Map(),items=[],seen=new Set()
 let unknown=0
 function ensure(path){
  const key=pathKey(path)
  if(!branches.has(key))branches.set(key,{path,key,children:new Set(),papers:new Set(),latest:0})
  return branches.get(key)
 }
 function register(path,p,time){
  for(let i=1;i<=path.length;i++){
   const b=ensure(path.slice(0,i))
   if(i<path.length)b.children.add(path[i])
   if(p){b.papers.add(p);b.latest=Math.max(b.latest,time)}
  }
 }
 register(root)
 if(!until&&!since){
  for(const topic of state.topics)register(topic)
  for(const path of state.folders||[])register(path)
  for(const r of state.personal||[])register(r.path)
 }
 for(const p of state.papers){
  if(p.rank==='候选'||!p.paths.some(a=>under(a,root)))continue
  const id=p._id||workId(p)
  if(seen.has(id))continue
  seen.add(id)
  const time=stampOf(p,clock)
  if(!time)unknown++;else {times.add(time);bins.set(time,(bins.get(time)||0)+1)}
  if((since&&(!time||time<since))||(until&&(!time||time>until)))continue
  items.push(p)
  for(const path of p.paths)if(under(path,root))register(path,p,time)
 }
 const years=[...times].sort((a,b)=>a-b)
 const graph=scholars(items)
 return {root,branches,items,graph,years,bins,unknown,get:p=>branches.get(pathKey(p))}
}
function relationships(lens,entries){
 const edges=[]
 for(let i=0;i<entries.length;i++)for(let j=0;j<i;j++){
  const a=entries[i],b=entries[j]
  if(lens==='author'){
   const count=a.records.filter(r=>r.ids.has(b.id)).length
   if(count)edges.push([i,j,count])
  }else{
   for(const [x,y,k,l] of [[a,b,i,j],[b,a,j,i]]){
    const link=(x.citationLinks||[]).find(v=>y.doi&&normDOI(v.doi)===normDOI(y.doi))
    if(link){edges.push(link.direction==='引用它'?[k,l,1]:[l,k,1]);break}
   }
  }
 }
 return edges
}
function stopClock(g){clearInterval(g.play);g.play=0}
function mountLenses(g){
 Object.assign(g,{global:false,lens:'field',clock:'pub',since:0,until:0,offset:0,extra:[]})
 installLinks(g)
 const u=$('#universe')
 u.classList.add('research')
 u.insertAdjacentHTML('beforeend','<div id="lensbar"><div id="camera"><button data-camera="local">聚焦</button><button data-camera="all">全局</button></div><div id="views"><button data-view="field">领域</button><button data-view="problem">问题</button><button data-view="method">技术路线</button><button data-matrix="true">交叉分析</button></div></div><div id="clock"><select aria-label="时间依据"><option value="pub">发表时间</option><option value="added">收录时间</option></select><select id="since" aria-label="起始时间" title="选择起始时间"></select><button id="play" title="播放时间线">▶</button><div class="timeRail"><div id="volume"></div><input type="range" min="0" step="1" aria-label="截至时间"></div><output></output><button id="allTime">全部</button></div><div id="pager"></div><div id="personalTools"></div>')
 $('#lensbar').onclick=e=>{
  if(e.target.dataset.matrix)return openCross(g,true)
  const {camera,view}=e.target.dataset
  if(!camera&&!view||camera&&g.global===(camera==='all')||view===g.lens)return
  if(view)g.beforeMatch=null
  g.anchor='';g.example=null
  if(camera){g.labelGroup='';g.matchFilter=''}
  if(camera)g.global=camera==='all'
  if(view){g.flatLabels=false;g.labelGroup='';g.lens=view;if(view!=='field')g.personal=false}
  stopClock(g);g.offset=0;closeDrawer();g.fit=null;g.refit=true;g.reset();focusTree()
 }
 $('#clock select').onchange=e=>{g.clock=e.target.value;setTime(0)}
 function setTime(t,since=0){stopClock(g);g.since=since;g.until=t;g.profilePage=0;g.refit=true;g.offset=0;focusTree()}
 $('#since').onchange=e=>{
  const start=Number(e.target.value)
  setTime(g.until&&start>g.until?start:g.until,start)
 }
 $('#clock input').oninput=e=>setTime(Math.max(g.since,g.index.years[+e.target.value]),g.since)
 $('#allTime').onclick=()=>setTime(0)
 $('#play').onclick=()=>{
  if(g.play){stopClock(g);syncClock(g);return}
  const years=g.index.years.filter(y=>y>=g.since)
  if(!years.length)return
  let pos=years.findLastIndex(v=>v<=g.until)
  if(pos===years.length-1)pos=-1
  const advance=()=>{
   g.until=years[++pos];g.refit=true;g.offset=0
   if(pos>=years.length-1)stopClock(g)
   focusTree()
  }
  g.play=setInterval(advance,1550);advance()
 }
}
function syncClock(g){
 const {years,unknown}=g.index
 const start=$('#since')
 const options=Array.from(new Set([...years,...(g.since?[g.since]:[])])).sort((a,b)=>a-b)
 const key=options.join(',')
 if(start.dataset.key!==key){
  start.dataset.key=key
  start.innerHTML='<option value="0">起始不限</option>'+options.map(y=>'<option value="'+y+'">'+atlasLocale.t('从')+' '+stampLabel(y)+'</option>').join('')
 }
 start.value=String(g.since||0)
 start.disabled=!options.length
 const slider=$('#clock input')
 slider.max=Math.max(0,years.length-1)
 slider.value=g.until?Math.max(0,years.findLastIndex(v=>v<=g.until)):slider.max
 slider.disabled=!years.length||years.at(-1)<g.since
 slider.setAttribute('aria-valuetext',timeScope(g))
 const bins=g.index.bins,peak=Math.max(1,...bins.values())
 const stride=Math.max(1,Math.ceil(years.length/100))
 const volume=$('#volume')
 volume.innerHTML=years.filter((y,i)=>i%stride===0).map((y,i)=>{
  const group=years.slice(i*stride,(i+1)*stride)
  const count=group.reduce((sum,t)=>sum+bins.get(t),0)
  const label=stampLabel(y)+(group.length>1?'–'+stampLabel(group.at(-1)):'')+' · 新增 '+count+' 篇'
  return '<i title="'+label+'" style="height:'+Math.max(2,Math.round(15*count/(peak*stride)))+'px;opacity:'+(group.some(v=>v>=g.since&&(!g.until||v<=g.until))?1:.2)+'"></i>'
 }).join('')
 $('#play').disabled=years.filter(y=>y>=g.since).length<2
 $('#back').title=(g.lens==='match'?(g.matchFilter?'返回全部匹配':'退出方向匹配'):g.labelGroup?'返回全部分组':g.global?'返回聚焦':s.path.length>1?'返回上级方向':g.lens==='field'?'复位地图':'返回领域')+' · Alt + ←'
 $('#play').title=g.play?'暂停时间线':'播放时间线'
 $('#play').textContent=g.play?'Ⅱ':'▶'
 $('#clock output').textContent=g.until?'至 '+stampLabel(g.until):g.since?'至最新':'全部'
 $('#clock').title=years.length?'选择起点，拖动滑块设置截止时间，包含首尾。未标时间的 '+unknown+' 篇仅计入全部。':'当前范围没有可用的时间记录'
 $('#allTime').hidden=!g.until&&!g.since
 for(const b of document.querySelectorAll('#lensbar [data-view],#lensbar [data-camera]'))b.setAttribute('aria-pressed',String(b.dataset.view?b.dataset.view===g.lens:b.dataset.camera===(g.global?'all':'local')))
}
function explorerProfile(g){
 const {items,graph,unknown,root}=g.index
 const byYear=new Map(),venues=new Map()
 for(const p of items){
  const y=paperYear(p)
  if(y)byYear.set(y,(byYear.get(y)||0)+1)
  if(p.venue)venues.set(p.venue,(venues.get(p.venue)||0)+1)
 }
 const hist=[...byYear].sort((a,b)=>a[0]-b[0])
 const max=Math.max(...byYear.values(),1)
 const groups=items.length?recurringGroups(graph).groups:[]
 const papers=items.slice().sort((a,b)=>['核心','重要','相关'].indexOf(a.rank)-['核心','重要','相关'].indexOf(b.rank)||paperYear(b)-paperYear(a))
 const name=root.at(-1)
 const pages=Math.ceil(papers.length/8)
 const page=Math.max(0,Math.min(g.profilePage||0,pages-1))
 function turn(n){g.profilePage=n;focusTree();document.querySelector('#drawer #profilePapers')?.scrollIntoView({block:'start'})}
 const graphLink=a=>btn(a.name+' · '+a.records.length,()=>openDossier(a.id))
 const openGroup=t=>btn(t.ids.map(id=>graph.people.get(id).name).join(' · ')+'　'+t.records.length+' 篇',()=>openTeam(t.ids))
 const intro='<div class="profileActions">'+
  btn('地图管理',()=>openMapEditor(g,root,undefined,true))+
  btn('添加文献',()=>{closeDrawer();startBranchImport(root)})+'</div>'
 const stat='<div class="eyebrow">LOCAL PROFILE　 /　'+timeScope(g)+'</div><div class="profileHeading"><h2>'+esc(name)+'</h2>'+intro+'</div><p>'+items.length+' 篇已收录　·　'+graph.ranking.length+' 个署名　·　'+groups.length+' 组重复合作</p><small>仅统计本机已确认的文献。'+unknown+' 篇缺少所选时间，只在全部时间内显示。</small>'
 const stats=items.length?'<h3>按发表年份</h3><div class="yearbars">'+hist.map(([y,n])=>'<button data-year="'+y+'">'+n+'<i style="height:'+Math.ceil(n/max*46)+'px"></i>'+y+'</button>').join('')+'</div><h3>常见发表来源</h3>'+[...venues].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([v,n])=>'<p>'+esc(v)+' · '+n+'</p>').join('')+'<h3>活跃署名</h3>'+graph.ranking.slice(0,6).map(graphLink).join('')+(groups.length?'<h3>重复合作线索</h3>'+groups.slice(0,4).map(openGroup).join(''):''):'<p>尚无匹配文献。可切换到全部时间，或导入已读文献。</p>'
 return stat+stats+branchDescription(root)+
 '<h3>探索其他方向</h3>'+custom()+s.topics.map(p=>btn(p.at(-1),()=>zoomPath(g,p))).join('')+
 '<h3 id="profilePapers">支撑文献 · 按个人评级与年份</h3><input id="query" value="'+esc(queries.get(name)||name)+'">'+btn('检索 Crossref ↗',()=>search($('#query').value,root),'primary')+
 (items.length?btn('导出 .bib',()=>send('bib',bib(items)))+papers.slice(page*8,page*8+8).map(paper).join('')+(pages>1?'<div class="row intakePager">'+(page?btn('上一页',()=>turn(page-1)):'')+'<span>第 '+(page+1)+' / '+pages+' 页</span>'+(page+1<pages?btn('下一页',()=>turn(page+1)):'')+'</div>':''):'')
}
function visitScholar(id){
 windowTopic=scene.global?[]:s.path.slice()
 scholarTarget=id
 tab='学者';render()
}
function zoomPath(g,path){
 g.global=false;g.lens='field';g.example=null;g.offset=0;g.fit=null;g.reset();stopClock(g);go(path)
}
// Offsets are measured in rows, so a resize doesn't invalidate the reading position.
const branchPositions=new Map()
function branchWindow(count,span,pitch,position){
 const capacity=Math.floor(span/pitch+1e-8)+1
 const max=Math.max(0,count-capacity)
 const offset=Math.max(0,Math.min(position,max))
 return {max,offset,capacity,first:Math.max(0,Math.floor(offset)-2),
  end:Math.min(count,Math.ceil(offset)+capacity+2)}
}
function mountStream(g,count,top,bottom,pitch,create,refresh){
 const span=bottom-top,key=JSON.stringify([g.lens,g.index.root,g.clock,g.until,g.since])
 const {max,offset,capacity}=branchWindow(count,span,pitch,branchPositions.get(key)||0)
 const step=capacity>1?span/(capacity-1):pitch
 const fadeRange=capacity===1?Math.max(10,step-span/2-2):Math.min(step,38)
 const rows=new Map(),rail=$('#branchRail'),thumb=rail.firstElementChild
 rail.hidden=false
 rail.style.top=top+'px'
 rail.style.height=Math.max(span,30)+'px'
 const ratio=Math.min(.7,Math.max(.08,capacity/count))
 thumb.style.height=ratio*100+'%'
 const stream=g.stream={position:offset,target:offset,step,max,scroll,pump}
 function scroll(delta){
  stream.target=Math.max(0,Math.min(max,stream.target+delta))
  if(capacity===1){
   clearTimeout(g.settleTimer)
   g.settleTimer=setTimeout(()=>{
    stream.target=Math.round(stream.target)
    wakeTree(g)
   },140)
  }
  rail.classList.add('scrolling')
  clearTimeout(g.railTimer)
  g.railTimer=setTimeout(()=>rail.classList.remove('scrolling'),850)
  wakeTree(g)
 }
 function pump(dt,moving,initial=false){
  const gap=stream.target-stream.position
  if(!initial&&!gap)return
  stream.position+=moving&&Math.abs(gap)>.002?gap*(1-Math.exp(-dt/90)):gap
  const pos=stream.position
  branchPositions.set(key,pos)
  if(branchPositions.size>256)branchPositions.delete(branchPositions.keys().next().value)
  thumb.style.top=pos/max*(1-ratio)*100+'%'
  const {first,end}=branchWindow(count,span,pitch,pos)
  let changed=false
  for(const [i,group] of rows)if(i<first||i>=end){
   for(const n of group){n.b.remove();g.nodes.delete(JSON.stringify(n.path))}
   rows.delete(i);changed=true
  }
  for(let i=first;i<end;i++){
   const y=(top+bottom)/2+(i-pos-(capacity-1)/2)*step
   if(!rows.has(i)){
    const group=create(i,y)
    for(const n of group){
     n.track={dx:n.X,dy:n.Y-y,phase:i*.372}
     n.x=n.X;n.y=n.Y;n.a=1
    }
    rows.set(i,group);changed=true
   }
   for(const n of rows.get(i)){
    const row=n.track
    const distance=Math.abs(y-(top+bottom)/2)
    const edge=Math.min(1,distance/Math.max(step,span/2))
    const fade=Math.min(1,Math.max(0,1+(span/2-distance)/fadeRange))
    row.alpha=fade*fade*(3-2*fade)*(1-.19*edge*edge)
    row.scale=1.035-.12*edge*edge
    n.x=n.X=row.dx-Math.min(22,innerWidth*.018)*edge*edge
    n.y=n.Y=y+row.dy
   }
  }
  if(changed)refresh([...rows.entries()].sort((a,b)=>a[0]-b[0]),initial)
 }
 pump(0,false,true)
 $('#hint').textContent='滚轮浏览节点 · Ctrl + 滚轮缩放 · 拖动画布平移'
}
function drawResearch(g,place,w,h){
 const idx=g.index,root=idx.root,items=idx.items,graph=idx.graph,global=g.global
 const color=palette.colors.accent
 // Reserve the same toolbar and footer space as the responsive map layout.
 const layout=getComputedStyle($('#universe'))
 const top=parseFloat(layout.getPropertyValue('--node-top'))||180
 const bottom=Math.max(top,h-(parseFloat(layout.getPropertyValue('--node-bottom'))||120))
 const mid=(top+bottom)/2
 g.extra=[]
 g.fit=null
 if(!global||g.lens!=='field')g.fitPage=null
 g.stream=null
 clearTimeout(g.railTimer)
 clearTimeout(g.settleTimer)
 $('#branchRail').hidden=true
 $('#branchRail').classList.remove('scrolling')
 const pager=$('#pager')
 pager.innerHTML=''
 function paginate(arr,limit){
  g.offset=Math.floor((g.offset||0)/limit)*limit
  if(arr.length<=limit){g.offset=0;return arr}
  if(g.offset>=arr.length)g.offset=0
  const step=delta=>{g.offset=(g.offset+delta*limit+Math.ceil(arr.length/limit)*limit)%(Math.ceil(arr.length/limit)*limit);focusTree()}
  pager.innerHTML=btn('‹',()=>step(-1))+' '+(1+g.offset/limit)+' / '+Math.ceil(arr.length/limit)+' '+btn('›',()=>step(1))
  return arr.slice(g.offset,g.offset+limit)
 }
 const watched=new Set(s.topics.map(pathKey))
 function node(path,x,y,style,t,parent,label,click,count,latest){
  const n=place(path,x,y,style,t,parent)
  n.b.onclick=click
  n.b.querySelector('span').textContent=label
  n.b.title=label+' · '+count+' 篇'+(latest?' · 最近 '+stampLabel(latest):'')
  n.b.style.setProperty('--weight',String(.68+Math.min(1.18,Math.log2(count+1)*.23)))
  n.b.style.setProperty('--shine',latest&&latest===idx.years.at(-1)?'1':'.65')
  n.b.classList.toggle('sample',!count&&style!=='hub'&&!idx.get(path))
  if(n.b.classList.contains('sample'))n.b.title+=' · 内置导航'
  n.b.classList.toggle('watched',watched.has(pathKey(path)))
  n.width=n.b.offsetWidth
  return n
 }
 function field(path,x,y,style,t,parent){
  const b=idx.get(path),count=b?.papers.size||0
  const click=e=>{if(e.detail>1)return;if(e.detail===1&&!g.personal){clearTimeout(g.fieldClick);g.fieldClick=setTimeout(()=>{if(scene===g&&g.index.root===root&&!document.querySelector('dialog[open]'))click({detail:0})},260);return}if(g.personal){openNotebook(g,path);return}if(pathKey(path)===pathKey(root))details();else zoomPath(g,path)}
  const n=node(path,x,y,style,t,parent,path.at(-1)+(style==='hub'?'':count?' · '+count:''),click,count,b?.latest)
  decoratePersonal(g,n,path)
  bindMapNode(g,n.b,path)
  n.b.ondblclick=()=>{clearTimeout(g.fieldClick);if(scene===g&&!g.personal)openResearch(g,path)}
  return n
 }
 if(g.lens==='match'){drawMatches(g,node,paginate,w,mid,top,bottom);return}
 if(['problem','method'].includes(g.lens)){
  g.center=null
  drawConcepts(g,node,paginate,w,mid,top,bottom)
  return
 }
 const hub=field(root,w*(global?.17:.375),mid,'hub',color,null)
 g.center=hub
 if(g.lens!=='field'){
  const authors=g.lens==='author'
  const all=authors?graph.ranking:items.slice().sort((a,b)=>paperYear(b)-paperYear(a))
  const cap=Math.max(1,Math.min(10,Math.floor((bottom-top)/45)+1))
  function entity(r,i,y){
   const label=authors?r.name+' · '+r.records.length:(paperYear(r)||'—')+'　'+r.title
   const key=authors?r.id:r._id||workId(r)
   return node([null,g.lens,key],w*(global?.46:.56),y,'entity',palette.nodes[i%6],hub,label,()=>authors?openDossier(r.id):showPaper(r),authors?r.records.length:1,authors?0:stampOf(r,g.clock))
  }
  const pitch=Math.max(45,(bottom-top)/9)
  if(!global&&all.length>cap){
   mountStream(g,all.length,top,bottom,pitch,(i,y)=>[entity(all[i],i,y)],entries=>{
    const nodes=entries.map(([,group])=>group[0])
    g.extra=relationships(g.lens,entries.map(([i])=>all[i])).map(([i,j,n])=>[nodes[i],nodes[j],n])
   })
   return
  }
  const rows=paginate(all,cap)
  const nodes=rows.map((r,i)=>entity(r,i,mid+(i-(rows.length-1)/2)*Math.min(76,(bottom-top)/Math.max(1,rows.length-1))))
  g.extra=relationships(g.lens,rows).map(([i,j,n])=>[nodes[i],nodes[j],n])
  $('#hint').textContent=!rows.length?'暂无匹配记录 · 可切换到全部时间或导入文献':authors?'弧线表示本页合著 · 点击署名查看关系':'弧线指向本页被引用的论文 · 点击查看摘要'
  return
 }
 const getKids=p=>g.foldedPaths?.has(JSON.stringify(p))?[]:[...(idx.get(p)?.children||[])]
 if(global){
  // Keep leaves of each subtree contiguous even when imports arrive interleaved.
  const colors=new Map(getKids(root).map((v,i)=>[v,palette.nodes[i%6]]))
  const paths=[],todo=[root]
  while(todo.length){
   const path=todo.pop(),kids=getKids(path)
   if(path.length>1&&!kids.length)paths.push(path)
   for(let i=kids.length-1;i>=0;i--)todo.push([...path,kids[i]])
  }
  const page=paginate(paths,160)
  const height=Math.max(1,(page.length-1)*45)
  const fit=Math.min(1,Math.max(.08,(bottom-top)/height))
  g.fit={tz:fit,tx:w*(1-fit)*.5,ty:mid*(1-fit)}
  if(g.fitPage!==g.offset||g.fitMode!==g.lens||g.refit){Object.assign(g,g.fit);g.refit=false}
  g.fitPage=g.offset;g.fitMode=g.lens
  const depth=Math.max(2,...page.map(p=>p.length))
  const columns=new Map()
  page.forEach((p,i)=>{
   for(let j=2;j<=p.length;j++){
    const prefix=p.slice(0,j),k=pathKey(prefix)
    if(!columns.has(k))columns.set(k,{prefix,i,end:i})
    columns.get(k).end=i
   }
  })
  const placed=new Map([[pathKey(root),hub]])
  for(const {prefix:p,i,end} of columns.values()){
   const x=w*(.17+.67*(p.length-1)/(depth-1))
   const y=mid+((i+end)/2-(page.length-1)/2)*Math.max(45,Math.min(80,(bottom-top)/Math.max(1,page.length-1)))
   const parent=placed.get(pathKey(p.slice(0,-1)))
   const n=field(p,x,y,'twig',colors.get(p[1]),parent)
   n.b.style.setProperty('--label',Math.max(48,w*.67/(depth-1)-35)+'px')
   placed.set(pathKey(p),n)
  }
  $('#hint').textContent='全局 · 已收录路径与关注方向，点击分支进入聚焦'
  return
 }
 const names=getKids(root)

 const pitch=bottom-top<100?42:65
 if(root.length>1){
  const prior=field(root.slice(0,-1),w*.18,Math.max(top,mid-65),'prior',palette.nodes[1],null)
  hub.parent=prior
 }
 const cap=Math.floor((bottom-top)/pitch)+1
 const dy=Math.min(105,(bottom-top)/Math.max(1,Math.min(cap,names.length)-1))
 function branchAt(i,y){
  const p=[...root,names[i]],t=palette.nodes[i%6]
  const branch=field(p,w*.59,y,'branch',t,hub)
  const sub=getKids(p)
  const visible=w<=700||bottom-top<100?[]:sub.slice(0,Math.min(3,Math.max(1,Math.floor(dy/30))))
  return [branch,...visible.map((a,j)=>field([...p,a],w*.8,y+(j-(visible.length-1)/2)*30,'minor',t,branch))]
 }
 if(names.length>cap){
  mountStream(g,names.length,top,bottom,pitch,branchAt,(_,initial)=>{
   if(initial)return
   $('#bridges').replaceChildren();g.bridges=[]
   if(g.lines)fieldLinks(g)
  })
  return
 }
 names.forEach((_,i)=>branchAt(i,mid+dy*(i-(names.length-1)/2)))
 $('#hint').textContent=names.length?'节点大小表示篇数 · 外环表示关注':items.length?'在导入页可用 AI 整理子方向':'暂无收录 · 导入文献或检索后选择收录'
}
function prepareResearch(g,resize){
 if(resize&&g.index)g.refit=true
 else g.index=mapIndex(s,g.global,g.clock,g.until,g.since)
 
 
 syncClock(g)
 actions.length=g.base
 setupLinks(g)
 const title=g.index.root.at(-1)
 $('#trail').innerHTML=g.global?btn('返回聚焦 · '+s.path.at(-1),()=>{document.querySelector('[data-camera=local]').click()},'active'):s.path.length===1?'':paths().replace('class="row"','')
 $('#trail').scrollLeft=9999
 const view={match:'方向匹配',field:'研究方向',problem:'研究问题',method:'技术路线',paper:'论文关联',author:'共同署名'}[g.lens]
 $('#info').innerHTML='<div class="eyebrow">'+atlasLocale.t(view)+'　/　'+g.index.items.length+' 篇 · '+g.index.graph.ranking.length+' 位署名</div><h2>'+esc(title)+'</h2>'+btn('方向主页 ↗',()=>openResearch(g,g.index.root))+btn('方向速览',details)+btn('地图管理',()=>openMapEditor(g,g.index.root))+(!g.isDemo&&exploreContext(g).papers.length?btn('询问 AI',()=>openAssistant(exploreContext(g))):'')+(!g.global&&s.path.length>1?btn(has()?'已关注':'关注',()=>follow(s.path)):'')
 const d=$('#drawer')
 if(d.classList.contains('open')){
  const offset=resize?d.scrollTop:0
  d.innerHTML=explorerProfile(g)
  d.scrollTop=offset
 }
 d.onclick=e=>{
  if(e.target.dataset.year){
   stopClock(g);if(g.clock!=='pub')g.since=0;g.clock='pub';$('#clock select').value='pub';g.until=Number(e.target.dataset.year);focusTree()
  }
 }
}
function drawAssociations(g,c){
 if(!g.extra?.length)return
 c.save()
 for(const [a,b,n] of g.extra){
  const x=(a.u+b.u)/2-Math.min(128,Math.abs(b.v-a.v)*.36+20),y=(a.v+b.v)/2
  c.globalAlpha=.78*Math.min(a.a,b.a);c.lineWidth=Math.min(n*.7+1,4);c.strokeStyle=palette.colors.accent
  c.beginPath();c.moveTo(a.u,a.v);c.quadraticCurveTo(x,y,b.u,b.v);c.stroke()
  if(g.lens==='paper'){
   c.save();c.translate(b.u,b.v);c.rotate(Math.atan2(b.v-y,b.u-x));c.fillStyle=palette.colors.accent
   c.beginPath();c.moveTo(-10,0);c.lineTo(-18,-4);c.lineTo(-18,4);c.fill();c.restore()
  }
 }
 c.restore()
}
