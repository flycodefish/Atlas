function identityPanel(id:string,done:(id:string)=>void){
 researchDialog('身份校正','paperGlass identityPanel',dialog=><IdentityEditor {...{id,done,dialog}}/>)
}
function IdentityEditor({id,done,dialog}:any){
 const graph=React.useMemo(()=>scholars((s as any).papers),[])
 const person:any=graph.people.get(id)
 const [mode,action]=React.useState('split')
 const [keys,choose]=React.useState<string[]>([])
 const [name,rename]=React.useState('')
 const [target,pick]=React.useState('')
 const [term,search]=React.useState('')
 const [orgs,affiliation]=React.useState('')
 const [note,annotate]=React.useState('')
 const [busy,lock]=React.useState(false)
 const [msg,status]=React.useState('')
 const signatures=person.signatures.slice().sort((a:any,b:any)=>b.year-a.year)
 const candidates=graph.ranking.filter((a:any)=>a.id!==id&&[a.name,a.id,...a.aliases,...a.institutions].join(' ').toLowerCase().includes(term.toLowerCase()))
 async function saveEdit(){
  lock(true)
  try{
   const result=identityUpdate(s,id,{mode,keys,name,target,orgs,note})
   if(mode==='merge'&&!confirm('将 '+signatures.length+' 篇署名并入 '+graph.people.get(target)?.name+'（'+target+'），并更新关联团队和笔记。确认合并？'))return
   await persistLibrary(result.next)
   done(result.id);dialog.close()
  }catch(e){status(String(e))}finally{lock(false)}
 }
 return <><header>核对身份与机构<span className="space"/><button disabled={busy} onClick={()=>dialog.close()}>×</button></header>
 <section><fieldset disabled={busy}><small>{person.id}</small><h2>{person.name}</h2>
 <p>全部方向 · {signatures.length} 条署名。机构来自各篇发表记录，不代表当前任职。校正仅保存在本机，原署名保留。</p>
 <div className="matrixTabs">{Object.entries({split:'拆分同名',merge:'合并别名',org:'校正机构'}).map(([k,v])=><button key={k} aria-pressed={mode===k} className={mode===k?'active':''} onClick={()=>{action(k);status('')}}>{v}</button>)}</div>
 {mode==='merge'?<>
 <input placeholder="查找要保留的姓名、机构或 ID" value={term} onChange={e=>{search(e.target.value);pick('')}}/>
 <select value={target} onChange={e=>pick(e.target.value)}><option value="">选择合并目标 · 处理以下全部署名</option>
 {candidates.slice(0,180).map((a:any)=><option key={a.id} value={a.id}>{a.name} · {a.id} · {[...a.institutions].join(' / ')} · {a.records.length} 篇</option>)}</select></>:mode==='split'?
 <input value={name} maxLength={100} placeholder="新身份显示名称，例如 Li Wei（机构 B）" onChange={e=>rename(e.target.value)}/>:
 <input value={orgs} placeholder="发表时机构，多家机构用分号分隔" onChange={e=>affiliation(e.target.value)}/>}
 <input value={note} placeholder="校正依据或来源链接" maxLength={600} onChange={e=>annotate(e.target.value)}/>
 <button className="primary" disabled={mode==='merge'?!target:!keys.length||!(mode==='split'?name:orgs).trim()} onClick={saveEdit}>{mode==='merge'?'合并身份':'保存选中署名 · '+keys.length}</button>
 <output role="status">{msg}</output>
 {signatures.map((sig:any)=>{
 const key=workId(sig.paper)
 return <div key={key} className="signature"><label>
 {mode!=='merge'&&<input type="checkbox" checked={keys.includes(key)} onChange={()=>choose(keys.includes(key)?keys.filter(k=>k!==key):[...keys,key])}/>}
 {sig.year||'未知年份'} · {sig.raw} · 第 {sig.index+1} 署名</label>
 <button className="reference" onClick={()=>showPaper(sig.paper)}>{sig.paper.title} ↗</button>
 <p>{sig.orgs.join(' / ')||'机构未核实'}</p><small>{sig.source}　{sig.at?.slice(0,10)}　{sig.external}　{sig.orcid}　{sig.note}</small></div>
 })}
 </fieldset></section></>
}
function networkPanel(papers:any[],initial='学者',anchor=''){
 researchDialog('学术网络','networkPanel',dialog=><PeopleNetwork {...{papers,initial,anchor,dialog}}/>)
}
function PeopleNetwork({papers,initial,anchor,dialog}:any){
 const [mode,switchTo]=React.useState(initial)
 const [focus,center]=React.useState(anchor)
 const [active,select]=React.useState(anchor)
 const [peer,compare]=React.useState('')
 const [term,search]=React.useState('')
 const [topic,scope]=React.useState('')
 const [start,from]=React.useState(0),[end,to]=React.useState(0)
 const [playing,play]=React.useState(false)
 const [reset,home]=React.useReducer((v:number)=>v+1,0)
 const paths=React.useMemo(()=>libraryTree(s),[])
 const graph=React.useMemo(()=>scholars(papers.filter((p:any)=>!topic||p.paths.some((a:string[])=>under(a,JSON.parse(topic))))),[papers,topic])
 const years=Array.from(new Set(graph.works.map(r=>r.year).filter(Boolean))).sort()
 const data=React.useMemo(()=>{
  const teams=[...((s as any).teams||[])]
  if(initial==='团队'&&anchor&&!teams.some(t=>t.key===anchor)){
   const ids=JSON.parse(anchor)
   if(ids.every((id:string)=>graph.people.has(id)))teams.push(newTeam(graph,ids))
  }
  return academicNetwork(graph,mode,teams,start,end)
 },[graph,mode,start,end])
 const layout=React.useMemo(()=>networkLayout(data,focus),[data,focus,reset])
 const svg=React.useRef<SVGSVGElement>(null)
 const previous=React.useRef(new Map<string,{x:number,y:number}>())
 const motion=prefsUI.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches
 const pan=React.useRef({x:0,y:0,z:1})
 const drag=React.useRef<any>(null)
 const zoom=React.useRef<(factor:number)=>void>(()=>{})
 const current=data.nodes.get(active)
 const records=current?.peers.get(peer)?.records||current?.records||[]
 const aside=React.useRef<HTMLElement>(null)
 const closing=React.useRef<Animation|null>(null)
 function show(id:string){
  play(false)
  const panel=aside.current
  if(!id&&panel&&motion){
   if(closing.current)return
   const exit=panel.animate([{transform:getComputedStyle(panel).transform},{transform:'translateX(102%)'}],
    {duration:220/prefsUI.speed,easing:'cubic-bezier(.4,0,.7,.3)',fill:'forwards'})
   closing.current=exit
   exit.finished.then(()=>{
    if(aside.current===panel&&closing.current===exit){select('');compare('')}
    if(closing.current===exit)closing.current=null
   },()=>{})
   return
  }
  closing.current?.cancel();closing.current=null
  select(id);compare('')
 }
 function goTo(id:string){center(id);show(id);search('')}
 function clear(){goTo('');home()}
 React.useEffect(()=>{
  if(!playing)return
  const timer=setTimeout(()=>{const next=years[years.indexOf(end)+1];if(next)to(next);else play(false)},1900)
  return ()=>clearTimeout(timer)
 },[playing,end])
 React.useLayoutEffect(()=>{
  if(!svg.current)return
  const el=svg.current!,layer=el.querySelector('.netLayer')!
  const nodes=Array.from(el.querySelectorAll('.netDot')),lines=Array.from(el.querySelectorAll('.netLine'))
  const cam=pan.current={x:0,y:0,z:1}
  let frame=0,last=0,energy=0,elapsed=0
  const traces=Array.from(el.querySelectorAll('.netTrace'))
  const prior=previous.current
  const positions=previous.current=new Map()
  // Keep solver coordinates separate from the rendered positions.
  for(let i=0;i<150;i++)stepNetwork(layout,null)
  for(const n of layout.nodes){
   n.vx=n.vy=0
   const old=prior.get(n.id)
   n.p=motion?(old||{x:520+(n.x-520)*.91,y:310+(n.y-310)*.91}):{x:n.x,y:n.y}
   positions.set(n.id,n.p)
  }
  drag.current=null
  let stretch=1
  function xPos(n:any){return 520+(n.x-520)*stretch}
  function draw(){
   layer.setAttribute('transform','translate('+cam.x+' '+cam.y+') scale('+cam.z+')')
   nodes.forEach((node,i)=>{const p=layout.nodes[i].p;node.setAttribute('transform','translate('+xPos(p)+' '+p.y+')')})
   lines.forEach((line,i)=>{const {a,b}=layout.links[i];line.setAttribute('d','M'+xPos(a.p)+' '+a.p.y+' L'+xPos(b.p)+' '+b.p.y)})
   traces.forEach(t=>t.setAttribute('d',lines[Number(t.getAttribute('data-edge'))].getAttribute('d')!))
  }
  const resize=new ResizeObserver(()=>{
   const width=Math.max(800,620*el.clientWidth/Math.max(1,el.clientHeight))
   stretch=width/1040
   el.setAttribute('viewBox',[(1040-width)/2,0,width,620].join(' '))
   draw()
  })
  resize.observe(el)
  function wake(){
   if(motion&&!frame)frame=requestAnimationFrame(tick)
  }
  function tick(now:number){
   frame=0
   const dt=Math.min(40,now-last||16)
   last=now
   const held=drag.current?.moved?drag.current.node:null
   if(energy>.01){
    elapsed+=dt
    while(elapsed>=1000/60){
     stepNetwork(layout,held,energy)
     energy*=.966;elapsed-=1000/60
    }
   }
   const ease=1-Math.exp(-dt/145)
   let distance=0
   for(const n of layout.nodes){
    const dx=n.x-n.p.x,dy=n.y-n.p.y
    distance=Math.max(distance,Math.abs(dx),Math.abs(dy))
    n.p.x+=dx*ease;n.p.y+=dy*ease
   }
   draw()
   if(distance>.04||energy>.01)wake()
  }
  draw();wake()
  function scale(f:number,x=520,y=310){
   const z=Math.max(.45,Math.min(5,cam.z*f))
   cam.x=x-(x-cam.x)*z/cam.z;cam.y=y-(y-cam.y)*z/cam.z;cam.z=z;draw()
  }
  zoom.current=scale
  const point=(e:MouseEvent)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(el.getScreenCTM()!.inverse())
  el.onwheel=e=>{e.preventDefault();const p=point(e);scale(Math.exp(-e.deltaY*.0015),p.x,p.y)}
  el.onpointerdown=e=>{
   if(e.button!==0)return
   const node=(e.target as Element).closest('.netDot')
   drag.current={p:point(e),node:node?layout.nodes[nodes.indexOf(node)]:null,moved:false}
   el.setPointerCapture(e.pointerId)
  }
  el.onpointermove=e=>{
   const d=drag.current;if(!d)return
   const p=point(e),dx=p.x-d.p.x,dy=p.y-d.p.y
   if(!d.moved&&Math.hypot(dx,dy)<3)return
   d.moved=true;d.p=p
   if(d.node){
    const n=d.node
    n.x=n.p.x+=dx/(cam.z*stretch);n.y=n.p.y+=dy/cam.z
    n.vx=n.vy=0;energy=1;wake()
   }
   else{cam.x+=dx;cam.y+=dy}
   draw()
  }
  function release(){
   const d=drag.current;drag.current=null
   if(d?.moved&&d.node){energy=1;wake()}
   return d
  }
  el.onpointerup=()=>{const d=release();if(d&&!d.moved)show(d.node?.id||'')}
  el.onlostpointercapture=release
  return ()=>{resize.disconnect();cancelAnimationFrame(frame);el.onwheel=el.onpointerdown=el.onpointermove=el.onpointerup=el.onlostpointercapture=null}
 },[layout,motion])
 const results=term?data.ranking.filter((a:any)=>[a.name,a.id].join(' ').toLowerCase().includes(term.toLowerCase())).slice(0,12):[]
 function jump(){
  dialog.close()
  if(mode==='团队')openTeam(current.ids)
  else window.dispatchEvent(new CustomEvent('atlas-scholar',{detail:current.id}))
 }
 return <><header><strong>学术网络</strong>
 {['学者','团队','机构'].map(m=><button className={mode===m?'active':''} key={m} onClick={()=>{switchTo(m);clear()}}>{m}</button>)}
 <span className="space"/><button onClick={()=>dialog.close()}>返回 ×</button></header>
 <div className="netFilters">
 <select aria-label="研究方向" value={topic} onChange={e=>{scope(e.target.value);from(0);to(0);clear()}}><option value="">全部可用方向</option>{paths.map(p=><option key={JSON.stringify(p)} value={JSON.stringify(p)}>{p.join(' › ')}</option>)}</select>
 <select aria-label="起始年份" value={start} onChange={e=>{from(+e.target.value);clear()}}><option value={0}>最早</option>{years.filter(y=>!end||y<=end).map(y=><option key={y}>{y}</option>)}</select>
 <select aria-label="截止年份" value={end} onChange={e=>{to(+e.target.value);clear()}}><option value={0}>至今</option>{years.filter(y=>y>=start).map(y=><option key={y}>{y}</option>)}</select>
 <button disabled={years.length<2} onClick={()=>{if(playing)play(false);else{clear();from(0);to(years[0]);play(true)}}}>{playing?'暂停':'逐年播放'}</button>
 <div className="netSearch"><input placeholder={'搜索'+mode+'并聚焦'} value={term} onChange={e=>search(e.target.value)}/>
 {term&&<div>{results.length?results.map((a:any)=><button key={a.id} onClick={()=>goTo(a.id)}>{a.name} · {a.records.length} 篇</button>):'未找到匹配项'}</div>}</div></div>
 <div className={'netStage'+(current?' inspecting':'')}>
 {layout.nodes.length>60?<NetworkCanvas {...{layout,active,show,zoom,motion,mode}}/>:<svg ref={svg} className={motion?'netMap moving':'netMap'} viewBox="0 0 1040 620" aria-label="合作网络">
 <g className="netLayer"><g className="netFloat">
 {layout.links.map((e:any)=><path className={'netLine '+(current?(e.a.id===active||e.b.id===active?'hot':'dim'):'')} key={e.key} strokeWidth={Math.min(7,1+Math.log2(e.records.length))}/>)}
 {motion&&layout.links.slice(0,12).map((e:any,i:number)=><path key={'trace'+e.key} data-edge={i} className="netTrace" pathLength={100} style={{animationDelay:-i*1.37+'s'}}/>)}
 {layout.nodes.map((a:any,i:number)=>{
 const tint=a.cluster===undefined?(mode==='学者'?'var(--muted)':palette.nodes[i%6]):palette.nodes[a.cluster%6]
 return <g key={a.id} className={'netDot '+(a.id===active?'picked':current&&!current.peers.has(a.id)?'dim':'')} style={{color:tint}} tabIndex={0} role="button" aria-label={a.name} onKeyDown={e=>{if(e.key==='Enter')show(a.id)}}>
 <title>{a.name} · {a.records.length} 篇</title>
 <circle r={a.r+20} opacity={a.cluster===undefined ? .05 : .13}/><circle r={a.r+5} fill="none" stroke="currentColor" opacity=".54"/><circle r={a.r}/>
 <text y={a.r+20} textAnchor="middle">{a.name.length>16?a.name.slice(0,15)+'…':a.name}</text></g>})}
 </g></g></svg>}
 {!layout.nodes.length&&<p className="netEmpty">{mode==='机构'?'暂无机构证据，请先核对论文署名与机构。':mode==='团队'?'暂无重复合作组。':'暂无匹配文献。'}</p>}
 </div>
 {current&&<aside ref={aside} className="netAside" key={active}>
 <button onClick={()=>show('')}>收起 ×</button><h2>{current.name}</h2>
 <p>{current.records.length} 篇 · {current.peers.size} 个关联节点</p>
 <button onClick={()=>goTo(active)}>聚焦关系</button>
 {mode==='学者'&&<button onClick={()=>openDossier(current.id)}>学者档案 ↗</button>}
 {mode!=='机构'&&<button onClick={jump}>{mode==='团队'?'团队主页':'学者关系'} ↗</button>}
 <h3>共同署名</h3>
 {Array.from(current.peers.entries()).sort((a:any,b:any)=>b[1].records.length-a[1].records.length).map(([id,l]:any)=><button key={id} className={id===peer?'active':''} onClick={()=>compare(peer===id?'':id)}>{data.nodes.get(id).name} · {l.records.length}</button>)}
 <h3>{peer?'共同文献':'相关文献'} · {records.length}</h3>
 {records.map((r:any)=><button className="reference" key={workId(r.paper)} onClick={()=>showPaper(r.paper)}>{r.year||'—'}　{r.paper.title} ↗</button>)}</aside>}
 <div className="netFoot"><small>{focus?'聚焦 '+layout.nodes.length+' / '+data.ranking.length:'全图 '+data.ranking.length+' 个节点'} · 滚轮缩放，拖动平移 · {mode==='学者'?'同色提示重复合作群体':'同篇出现不同署名才连线'}{data.excluded>0&&' · 排除 '+data.excluded+' 篇长署名记录'}</small>
 <button onClick={()=>zoom.current(.8)}>−</button><button onClick={clear}>全图</button><button onClick={()=>zoom.current(1.25)}>＋</button></div></>
}

function linksPreview(links:any[]){
 return links.slice(0,12).map((e:any,i:number)=><path key={e.key} className="netTrace" pathLength={100} style={{animationDelay:-i*1.37+'s'}}/>)
}
function NetworkCanvas({layout,active,show,zoom,motion,mode}:any){
 const canvas=React.useRef<HTMLCanvasElement>(null)
 const selection=React.useRef(active),refresh=React.useRef(()=>{})
 React.useLayoutEffect(()=>{selection.current=active;refresh.current()},[active])
 React.useLayoutEffect(()=>{
  const el=canvas.current!,ctx=el.getContext('2d')!,style=getComputedStyle(el)
  const ink=style.getPropertyValue('--ink'),base=style.getPropertyValue('--base'),accent=style.getPropertyValue('--accent')
  const sparks=Array.from(el.parentElement!.querySelectorAll('.netSpark path'))
  const {nodes,links}=layout,by=new Map<string,any>()
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  nodes.forEach((n:any,i:number)=>{
   by.set(n.id,n)
   n.tint=palette.nodes[(n.cluster??(mode==='学者'?0:i))%6]
   n.major=i<12||n.records.length>=4
   left=Math.min(left,n.x);right=Math.max(right,n.x);top=Math.min(top,n.y);bottom=Math.max(bottom,n.y)
  })
  let cx=(left+right)/2,cy=(top+bottom)/2,w=0,h=0,z=1,scale=1
  let heat=1,frame=0,hover:any=null,drag:any=null,grid=networkGrid(nodes)
  const px=(n:any)=>w/2+(n.x-cx)*scale,py=(n:any)=>h/2+(n.y-cy)*scale
  function draw(){
   if(!w||!h)return
   ctx.clearRect(0,0,w,h)
   const chosen=by.get(selection.current),highlight=hover||chosen
   const visible:any[]=[],labels:any[]=[]
   grid(cx-(w/2+28)/scale,cy-(h/2+28)/scale,(w+56)/scale,(h+56)/scale,(n:any)=>visible.push(n))
   ctx.strokeStyle=accent
   let traced=0
   for(const {a,b,records} of links){
    const hot=highlight&&(a===highlight||b===highlight)
    if(!hot&&z>1.6&&scale<.55&&records.length===1&&!a.major&&!b.major)continue
    const x=px(a),y=py(a),u=px(b),v=py(b)
    if(Math.max(x,u)<0||Math.min(x,u)>w||Math.max(y,v)<0||Math.min(y,v)>h)continue
    if(!highlight&&traced<sparks.length&&x>=0&&x<w&&u>=0&&u<w&&y>=0&&y<h&&v>=0&&v<h){
     sparks[traced++].setAttribute('d','M'+x+' '+y+' L'+u+' '+v)
    }
    ctx.globalAlpha=hot ? .86 : highlight ? .08 : records.length>1 ? .44 : .19
    ctx.lineWidth=hot?1.8:Math.min(3,.65+Math.log2(records.length)*.6)
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
   }
   while(traced<sparks.length)sparks[traced++].removeAttribute('d')
   for(const n of visible){
    const hot=n===highlight||n===chosen,near=highlight?.peers.has(n.id)
    const r=Math.max(n.major?3.8:2,Math.min(17,n.r*scale))
    ctx.globalAlpha=highlight&&!hot&&!near ? .28 : 1
    ctx.fillStyle=n.tint;ctx.beginPath();ctx.arc(px(n),py(n),r,0,Math.PI*2);ctx.fill()
    if(hot||n.major){
     ctx.strokeStyle=n.tint;ctx.lineWidth=hot?2:1;ctx.beginPath();ctx.arc(px(n),py(n),r+(hot?4:2),0,Math.PI*2);ctx.stroke()
    }
    if(hot||near||scale>.62||n.major&&z>1.35)labels.push({n,r,priority:n===hover?5:n===chosen?4:near?3:n.major?2:1})
   }
   ctx.globalAlpha=1;ctx.font='500 13px system-ui';ctx.textAlign='center';ctx.lineWidth=4;ctx.lineJoin='round'
   const occupied=new Map<number,number[][]>()
   for(const {n,r,priority} of labels.sort((a,b)=>b.priority-a.priority||b.n.records.length-a.n.records.length)){
    const text=priority>=4?n.name:n.name.length>19?n.name.slice(0,18)+'…':n.name
    const half=Math.min(w/2,ctx.measureText(text).width/2+4)
    const x=Math.max(half,Math.min(w-half,px(n))),y=py(n)+r+20>h?py(n)-r-6:py(n)+r+16
    const row=Math.floor(y/18)
    if([row-1,row,row+1].some(k=>occupied.get(k)?.some(([dx,dy,dw])=>Math.abs(y-dy)<18&&Math.abs(x-dx)<half+dw)))continue
    if(!occupied.has(row))occupied.set(row,[])
    occupied.get(row)!.push([x,y,half])
    ctx.strokeStyle=base;ctx.fillStyle=ink
    ctx.strokeText(text,x,y,w);ctx.fillText(text,x,y,w)
   }
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(update)}
  function update(){
   frame=0
   if(heat>.015){
    const until=performance.now()+5
    do{relaxNetwork(layout,drag?.node,heat);heat*=.93}while(heat>.015&&performance.now()<until)
    grid=networkGrid(nodes)
    if(heat>.015)schedule()
   }
   draw()
  }
  function fit(){
   scale=z*Math.min(w/(right-left+180),h/(bottom-top+180))
   schedule()
  }
  refresh.current=schedule
  const resize=new ResizeObserver(()=>{
   const ratio=Math.min(2,devicePixelRatio)
   w=el.clientWidth;h=el.clientHeight
   el.width=w*ratio;el.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);fit()
  })
  resize.observe(el)
  function magnify(f:number,x=w/2,y=h/2){
   if(!scale)return
   const old=scale
   z=Math.max(.7,Math.min(Math.max(5,2.5*z/scale),z*f));fit()
   cx+=(x-w/2)*(1/old-1/scale);cy+=(y-h/2)*(1/old-1/scale)
  }
  zoom.current=magnify
  function hit(x:number,y:number){
   if(!scale)return null
   let found=null,best=Infinity
   grid(cx+(x-w/2-22)/scale,cy+(y-h/2-22)/scale,44/scale,44/scale,(n:any)=>{
    const d=Math.hypot(px(n)-x,py(n)-y)
    if(d<best&&d<Math.max(7,Math.min(20,n.r*scale+3))){found=n;best=d}
   })
   return found
  }
  el.onwheel=e=>{e.preventDefault();hover=null;magnify(Math.exp(-e.deltaY*.0015),e.offsetX,e.offsetY)}
  el.onpointerdown=e=>{
   if(e.button||!scale)return
   drag={x:e.offsetX,y:e.offsetY,node:hit(e.offsetX,e.offsetY),moved:false}
   el.setPointerCapture(e.pointerId)
  }
  el.onpointermove=e=>{
   if(!drag){
    const next=hit(e.offsetX,e.offsetY)
    if(next!==hover){hover=next;el.style.cursor=hover?'pointer':'';schedule()}
    return
   }
   const dx=e.offsetX-drag.x,dy=e.offsetY-drag.y
   if(!drag.moved&&Math.hypot(dx,dy)<3)return
   drag.moved=true;drag.x=e.offsetX;drag.y=e.offsetY
   if(drag.node){
    drag.node.x+=dx/scale;drag.node.y+=dy/scale
    heat=.75
   }else{cx-=dx/scale;cy-=dy/scale}
   schedule()
  }
  el.onpointerup=()=>{if(drag&&!drag.moved)show(drag.node?.id||'');drag=null;hover=null;schedule()}
  el.onlostpointercapture=()=>{drag=null}
  el.onpointerleave=()=>{hover=null;schedule()}
  if(!motion){for(let i=0;i<24;i++)relaxNetwork(layout,null,1-i/24);heat=0;grid=networkGrid(nodes)}
  return ()=>{resize.disconnect();cancelAnimationFrame(frame);el.onwheel=el.onpointerdown=el.onpointermove=el.onpointerup=el.onpointerleave=el.onlostpointercapture=null}
 },[layout,motion])
 return <><canvas ref={canvas} className={motion?'netMap netDrift':'netMap'} aria-label="合作网络，可通过上方搜索框聚焦节点"/>
 {motion&&<svg aria-hidden="true" className="netSpark netDrift">{linksPreview(layout.links)}</svg>}</>
}
