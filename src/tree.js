let scene
const summaries=new Map(Object.entries({
 '去中心化 FL':'没有中心服务器时，节点如何只靠邻居间的通信，训练出对整个网络都有用的模型？',
 '联邦学习':'原始数据留在各自设备上，参与方如何协作训练模型？',
 '数据异构':'不同节点看到的样本差异很大。哪些差异会使局部更新偏离共同目标？',
 '标签偏移':'当各节点拥有的类别比例不同，怎样让每步更新更接近目标分布？',
 '拓扑优化':'哪些节点应该交换信息？连接方式会影响传播速度和通信负担。',
 '通信效率':'有限带宽下，怎样选择交换的内容、频率和伙伴？',
 '安全与鲁棒性':'当邻居提供不可靠的更新时，如何保护本地训练并限制影响传播？',
 '收敛分析':'网络连通性和数据分布会怎样影响模型趋于稳定的速度？'
}))
function explore(){
 return '<div id="universe"><canvas id="links"></canvas><div id="branches"></div><div id="branchRail" hidden aria-hidden="true"><i></i></div><div id="trail"></div><section id="info"></section><div id="hint">拖动平移　 /　滚轮缩放　 /　双击空白复位</div><div id="tools"><button title="返回上一级 · Alt + ←" id="back">↶</button><button title="缩小" id="less">−</button><small id="scale"></small><button title="放大" id="more">＋</button><button title="居中" id="home">居中</button><button id="full" title="全屏 · F11">全屏</button></div><aside inert id="drawer"></aside></div>'
}
function leaveTree(){
 if(!scene)return
 clearTimeout(scene.settleTimer);clearTimeout(scene.railTimer);stopClock(scene);cancelAnimationFrame(scene.frame);scene.events.abort()
 if(document.body.classList.contains('full'))fullscreen(false)
 scene=null
}
function fullscreen(on){
 document.body.classList.toggle('full',on)
 $('#full').textContent=on?'退出全屏':'全屏'
 $('#full').title=on?'退出全屏 · Esc':'全屏 · F11'
 send('fullscreen',on?'on':'off')
}
function wakeTree(g){
 if(g&&g===scene&&!g.frame&&!document.hidden)g.frame=requestAnimationFrame(tick)
}
function backInExplorer(g){
 if($('#drawer').classList.contains('open'))return closeDrawer()
 if(g.lens==='match'){
  if(!g.matchFilter)return toggleDirectionMatch(g)
  g.matchFilter='';g.offset=0;return focusTree()
 }
 if(g.labelGroup&&['problem','method'].includes(g.lens)){
  g.labelGroup='';g.flatLabels=false;g.offset=0;g.anchor=''
  return focusTree()
 }
 if(g.global)return document.querySelector('[data-camera=local]').click()
 if(s.path.length>1)return go(s.path.slice(0,-1))
 if(g.lens&&g.lens!=='field')return document.querySelector('[data-view=field]').click()
 g.reset()
}
function mountTree(){
 const el=$('#branches'),events=new AbortController()
 const g=scene={nodes:new Map(),events,ctx:$('#links').getContext('2d'),base:actions.length,z:1,x:0,y:0,tz:1,tx:0,ty:0,last:0}
 const reset=g.reset=()=>{Object.assign(g,g.fit||{tz:1,tx:0,ty:0});wakeTree(g)}
 function zoom(f,x=innerWidth/2,y=innerHeight/2){
  const k=Math.max(.08,Math.min(3,g.tz*f))/g.tz
  g.tx=x-(x-g.tx)*k;g.ty=y-(y-g.ty)*k;g.tz*=k;wakeTree(g)
 }
 $('#universe').addEventListener('wheel',e=>{
  if(!e.target.closest('#branches,#bridges'))return
  e.preventDefault()
  const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1)
  if(!e.ctrlKey&&!e.metaKey&&!g.global&&['field','paper','author'].includes(g.lens)){
   if(g.stream)g.stream.scroll(pixels/g.stream.step)
   return
  }
  zoom(Math.exp(-pixels*.0013),e.clientX,e.clientY)
 },{passive:false,signal:events.signal})
 el.addEventListener('pointerover',e=>{
  g.hover=e.target.closest('button')
  wakeTree(g)
 })
 el.addEventListener('pointerout',()=>{g.hover=null;wakeTree(g)})
 let drag
 el.onpointerdown=e=>{
  if(e.target!==el||e.button!==0)return
  g.activeField=null;el.setPointerCapture(e.pointerId);drag=[e.clientX-g.tx,e.clientY-g.ty,e.clientX,e.clientY]
 }
 el.onpointermove=e=>{if(drag){g.tx=e.clientX-drag[0];g.ty=e.clientY-drag[1];wakeTree(g)}}
 el.onpointerup=e=>{
  if(drag&&Math.hypot(e.clientX-drag[2],e.clientY-drag[3])<5)closeDrawer()
  drag=null
 }
 el.onlostpointercapture=()=>drag=null
 el.ondblclick=e=>{if(e.target===el)reset()}
 $('#home').onclick=reset
 $('#more').onclick=()=>zoom(1.22)
 $('#less').onclick=()=>zoom(1/1.22)
 $('#back').onclick=()=>backInExplorer(g)
 $('#full').onclick=()=>fullscreen(!document.body.classList.contains('full'))
 bindMapKeys(el,g,events)
 window.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing)return

  if(g.stream&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!document.querySelector('dialog[open],#drawer.open')&&
     (e.target===document.body||el.contains(e.target))){
   const jump={ArrowDown:1,ArrowUp:-1,PageDown:innerHeight*.55/g.stream.step,PageUp:-innerHeight*.55/g.stream.step,Home:-Infinity,End:Infinity}[e.key]
   if(jump!==undefined){e.preventDefault();g.stream.scroll(jump);return}
  }
  if(s.step===5&&e.ctrlKey&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
   e.preventDefault();openMapSearch(g);return
  }
  if(document.querySelector('dialog[open]'))return
  if(s.step===5&&e.altKey&&e.key==='ArrowLeft'&&!e.target.closest('input,textarea,select,[contenteditable]')){
   e.preventDefault();backInExplorer(g);return
  }
  if(e.key==='F11'){e.preventDefault();$('#full').click()}
  if(e.key==='Escape'){
   const layers=$('#mapLayers')
   if(layers&&!layers.hidden){layers.hidden=true;$('#layerToggle').focus()}
   else if($('#drawer').classList.contains('open'))closeDrawer()
   else if(document.body.classList.contains('full'))fullscreen(false)
   else reset()
  }
 },{signal:events.signal})
 window.addEventListener('resize',()=>focusTree(true),{signal:events.signal})
 if(s.step===5)mountLenses(g)
 focusTree()
}
function closeDrawer(){$('#drawer').classList.remove('open');$('#drawer').inert=true}
function details(){
 const d=$('#drawer')
 if(s.step===5){stopClock(scene);syncClock(scene);scene.profilePage=0;d.innerHTML=explorerProfile(scene)}
 d.inert=false;d.classList.add('open');d.scrollTop=0
}
function focusTree(resize=false){
 wakeTree(scene)
 const g=scene,w=innerWidth,h=innerHeight,d=Math.min(devicePixelRatio,2),c=g.ctx
 if(c.canvas.width!==Math.round(w*d)||c.canvas.height!==Math.round(h*d)){
 c.canvas.width=Math.round(w*d);c.canvas.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0)
 }
 const key=JSON.stringify(s.path),changed=g.key!==key,first=!g.key
 if(changed){Object.assign(g,{tx:0,ty:0,tz:1,key});closeDrawer()}
 if(changed){g.profilePage=0;g.offset=0;stopClock(g)}
 if(s.step===5)prepareResearch(g,resize)
 const kids=s.step===5?[]:children()
 if(!resize&&s.step!==5){
 actions.length=g.base
 $('#trail').innerHTML=paths().replace('class="row"','')
 $('#trail').scrollLeft=9999
 if(changed&&!reduced.matches&&prefsUI.motion)$('#info').animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:430})
 }
 if(s.step===2&&!resize){
  const next=()=>{
   if(s.path.length>1&&!has())s.topics.push(s.path)
   if(!s.topics.length)return notify('请先选择一个方向')
   step(3)
  }
  $('#info').innerHTML='<div class="eyebrow">02 / 04　·　已关注 '+s.topics.length+' 个方向</div><h2>你想探索什么？</h2><p>点击节点逐级深入。继续时将加入当前路径。</p>'+btn('自定义方向',details)+(s.path.length>1?btn(has()?'取消关注':'关注当前方向',()=>follow(s.path)):'')
  $('#hint').innerHTML=btn('← 返回',()=>step(1))+btn('继续 →',next,'active')
  $('#drawer').innerHTML=btn('关闭 ×',closeDrawer)+custom()+'<h3>已关注</h3>'+stars()
 }
 const colors=palette.nodes
 const mid=h*.49,rootX=w*.39
 for(const n of g.nodes.values())n.show=false
 function place(path,X,Y,cls,t,parent){
  const id=JSON.stringify(path)
  let n=g.nodes.get(id)
  if(!n){
   const b=document.createElement('button')
   b.innerHTML='<i></i><span>'+esc(setupTopic(path))+'</span>';b.title=setupTopic(path)
   b.onclick=()=>{if(id===scene.key)details();else {go(path);if(s.step!==2&&!children().length)details()}}
   $('#branches').append(b)
   n={b,x:first?X:parent?.x??rootX,y:first?Y:parent?.y??mid,a:first?1:0}
   g.nodes.set(id,n)
  }
  Object.assign(n,{X,Y,show:true,t,parent,path,track:null})
  n.b.className=cls;n.width=n.b.offsetWidth;n.b.style.setProperty('--t',t)
  return n
 }
 if(s.step===5){drawResearch(g,place,w,h);if(g.lens==='field')fieldLinks(g);personalTools(g);return}
 let prev
 for(let i=Math.max(1,s.path.length-2);i<s.path.length;i++){
  const near=i===s.path.length-1
  prev=place(s.path.slice(0,i),w*(near?.226:.074),mid-(near?.06:.14)*h,'prior','#60bcd9',prev)
 }
 const root=place(s.path,rootX,mid,'hub',palette.colors.accent,prev)
 const gap=Math.max(62,Math.min(h*.16,(h-205)/Math.max(1,kids.length-1)))
 kids.forEach((v,i)=>{
  const p=[...s.path,v],y=mid+15+(i-(kids.length-1)/2)*gap,t=colors[i%6]
  const b=place(p,w*.605,y,'branch',t,root)
  const sub=[...new Set([...libraryChildren(p),...(tree.get(v)||[])])].slice(0,3)
  sub.forEach((a,j)=>place([...p,a],w*.803,y+(j-(sub.length-1)/2)*Math.min(34,gap/sub.length),'minor',t,b))
 })
 if(!kids.length){
  const siblings=tree.get(s.path.at(-2))||[]
  siblings.filter(v=>v!==current()).forEach((v,i)=>place([...s.path.slice(0,-1),v],w*.58,mid-75-i*47,'minor','#92b9e4',prev))
 }
}
function tick(ms){
 const g=scene
 if(!g)return
 g.frame=0
 if(document.hidden)return
 const c=g.ctx,w=innerWidth,h=innerHeight,moving=motionEnabled()
 const dt=Math.max(0,Math.min(ms-g.last,55))
 g.last=ms
 // Integrate time so changing the speed doesn't jump to a different orbit.
 g.time=(g.time||0)+(moving?dt*.001*prefsUI.speed:0)
 const t=g.time,f=moving?1-Math.exp(-dt/124):1
 for(const k of ['z','x','y'])g[k]+=(g['t'+k]-g[k])*f
 const percent=Math.round(g.z*100)
 if(g.percent!==percent){g.percent=percent;$('#scale').textContent=percent+'%'}
 c.clearRect(0,0,w,h)
 function dot(x,y,r){c.beginPath();c.arc(x,y,r,0,6.29);c.fill()}
 g.stream?.pump(dt,moving)
 const hovered=g.stream&&g.hover?.isConnected?[...g.nodes.values()].find(n=>n.b===g.hover):null
 const focus=hovered?.track?(hovered.parent===g.center?hovered:hovered.parent):null
 let j=0
 for(const [id,n] of g.nodes){
  const dim=focus&&n.track&&n!==focus&&n.parent!==focus
  const weight=dim ? .44 : 1
  n.highlight=(n.highlight??1)+(weight-(n.highlight??1))*f
  if(Math.abs(n.highlight-weight)<.001)n.highlight=weight
  if(n.track&&n.show)n.a=n.track.alpha*n.highlight
  else n.a+=((n.show?1:0)-n.a)*f
  if(n.a>.999&&n.show)n.a=1
  if(!n.show&&n.a<.006){n.b.remove();g.nodes.delete(id);continue}
  n.x+=(n.X-n.x)*f;n.y+=(n.Y-n.y)*f
  n.u=n.x*g.z+g.x;n.v=n.y*g.z+g.y+Math.sin(t*.63+n.Y*.02)*3
  n.scale=Math.min(1.45,Math.sqrt(g.z))*(n.track?.scale??1)
  n.b.style.transform='translate3d('+n.u+'px,'+n.v+'px,0) scale('+n.scale+')'
  if(n.opacity!==n.a){n.opacity=n.a;n.b.style.opacity=n.a}
  const interactive=n.show&&n.a>.08
  if(n.interactive!==interactive){n.interactive=interactive;n.b.inert=!interactive}
 }
 if(g.global)document.getElementById('branches').classList.toggle('far',g.z<.52);else document.getElementById('branches').classList.remove('far')
 const center=g.center||g.nodes.get(g.key)
 if(center){
  c.save();c.translate(center.u,center.v)
  const radius=Math.min(w,h)*.32
  const fog=c.createRadialGradient(0,0,0,0,0,radius)
  fog.addColorStop(0,'#3ef6ff30');fog.addColorStop(1,'#1affec00')
  c.globalAlpha=1;c.fillStyle=fog;dot(0,0,radius)
  c.lineWidth=.7;c.strokeStyle='#6dfff933'
  for(let k=0;k<3;k++){
   c.setLineDash([1.3,6+k*2]);c.lineDashOffset=-t*(k+1)*2
   c.beginPath();c.arc(0,0,Math.min(124,radius*.6)+k*14,0,Math.PI*2);c.stroke()
  }
  c.restore()
 }
 for(const n of g.nodes.values()){
  const a=n.parent
  if(!a||a.u==null||n.a<.003)continue
  const gap=(a.b.classList.contains('branch')||a.b.classList.contains('twig'))?Math.min((n.u-a.u)*.8,(a.width+3)*a.scale):0
  const x=a.u+gap,y=a.v,dx=n.u-x,dy=n.v-y
  const lit=focus&&(n===focus||n.parent===focus)
  c.globalAlpha=n.a*(lit ? .95 : .58);c.strokeStyle=n.t;c.lineWidth=lit ? 1.5 : 1
  const voyage=prefsUI.theme==='voyage'
  if(voyage){c.save();c.setLineDash([5,5]);c.lineDashOffset=prefsUI.flow?-t*6:0}
  c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+dx*.51,y,n.u-dx*.51,n.v,n.u,n.v);c.stroke()
  if(voyage)c.restore()
  if(!prefsUI.flow)continue;const u=(t*.205+(n.track?.phase??j++*.372))%1
  c.fillStyle=n.t
  for(let i=0;i<10;i++){
   const b=Math.max(0,u-i*.007)
   c.globalAlpha=n.a*(1-i/10)
   dot(x+dx*(1.53*b-1.59*b*b+1.06*b*b*b),y+dy*b*b*(3-2*b),1.85-i*.11)
  }
 }
 drawAssociations(g,c);moveBridges(g)
 if(moving)wakeTree(g)
}

function bindMapKeys(el,g,events){
 window.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||s.step!==5||document.querySelector('dialog[open]'))return
  if(!el.contains(e.target)&&e.target!==document.body)return
  if(e.target.closest('input,textarea,select,[contenteditable]'))return
  if(mapShortcut(e,g,el)){clearTimeout(g.fieldClick);e.stopImmediatePropagation()}
 },{capture:true,signal:events.signal})
}
function mapShortcut(e,g,el){
 if(e.altKey||e.metaKey||e.shiftKey&&e.key!=='?')return false
 const key=e.ctrlKey?'Ctrl+'+e.key.toLowerCase():e.key
 const nodes=Array.from(g.nodes.values()).filter(n=>n.show&&n.b.dataset.mapPath).map(n=>n.b)
 const selected=e.target.closest('[data-map-path]')||(e.target===document.body&&nodes.find(b=>b.dataset.mapPath===g.activeField))
 const path=selected?JSON.parse(selected.dataset.mapPath):s.path
 const done=()=>{e.preventDefault();return true}
 const focus=p=>requestAnimationFrame(()=>Array.from(el.querySelectorAll('[data-map-path]')).find(b=>b.dataset.mapPath===JSON.stringify(p))?.focus({preventScroll:true}))
 const commit=op=>commitMap(op).then(()=>{focusTree();focus(path)}).catch(err=>notify(String(err)))
 if(key==='Ctrl+f'){openMapSearch(g);return done()}
 if(key==='Ctrl+0'){g.reset();return done()}
 if(key==='?'){alert(atlasLocale.t('方向键选择 · Tab 子节点 · Enter 同级 · F2 重命名 · Space 折叠 · Delete 删除 · Home 根节点 · Ctrl+F 搜索 · Ctrl+C/V 复制粘贴结构 · Ctrl+Z/Y 撤销重做 · Ctrl+0 复位'));return done()}
 if(g.lens!=='field'||g.personal||!nodes.length)return false
 if(key==='Home'){zoomPath(g,s.path.slice(0,1));focus(s.path.slice(0,1));return done()}
 if(key==='Ctrl+z'||key==='Ctrl+y'){if((key==='Ctrl+z'?mapPast:mapFuture).length)commit({kind:key==='Ctrl+z'?'undo':'redo'});return done()}
 if(!selected){
  if(key.startsWith('Arrow')&&!g.stream){nodes[0].focus();return done()}
  return false
 }
 if(key.startsWith('Arrow')){
  const pos=b=>{const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}
  const [x,y]=pos(selected),vertical=/Up|Down/.test(key)
  const choices=nodes.map(b=>{
   const [a,c]=pos(b),dx=a-x,dy=c-y
   const d=(vertical?dy:dx)*(/Up|Left/.test(key)?-1:1)
   return {b,score:d>2?d+Math.abs(vertical?dx:dy)*3:Infinity}
  }).sort((a,b)=>a.score-b.score)
  if(!isFinite(choices[0].score))return false
  choices[0].b.focus({preventScroll:true});return done()
 }
 if(key==='Escape'){g.activeField=null;selected.blur();if(document.querySelector('#drawer.open'))closeDrawer();return done()}
 if(key===' '){
  g.foldedPaths??=new Set()
  const id=JSON.stringify(path)
  if(!g.foldedPaths.delete(id))g.foldedPaths.add(id)
  g.refit=true;focusTree();focus(path);return done()
 }
 if(key==='Ctrl+c'){
  g.copiedBranch=libraryTree(s).filter(p=>under(p,path)).map(p=>p.slice(path.length-1))
  notify(atlasLocale.t('已复制方向结构'));return done()
 }
 if(key==='Ctrl+v'&&g.copiedBranch?.length){
  const to=[...path,g.copiedBranch[0][0]]
  commit({kind:'add',from:path,to,branch:g.copiedBranch});return done()
 }
 const mode={Tab:'add',Enter:'add',F2:'rename',Delete:'delete'}[key]
 if(!mode)return false
 if(path.length===1&&key==='Delete')return done()
 openMapEditor(g,key==='Enter'&&path.length>1?path.slice(0,-1):path,undefined,false,mode)
 return done()
}
