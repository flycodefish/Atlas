function bindMapNode(g:any,button:HTMLButtonElement,path:string[]){
 button.oncontextmenu=e=>{e.preventDefault();openMapEditor(g,path)}
 button.draggable=path.length>1
 button.ondragstart=e=>{
  if(!e.dataTransfer)return
  g.dragPath=path
  e.dataTransfer.setData('application/x-atlas-path',JSON.stringify(path))
  e.dataTransfer.effectAllowed='move'
 }
 button.ondragover=e=>{
  if(!g.dragPath||under(path,g.dragPath))return
  e.preventDefault();button.classList.add('dropTarget')
 }
 button.ondragleave=()=>button.classList.remove('dropTarget')
 button.ondragend=()=>{g.dragPath=null;document.querySelectorAll('.dropTarget').forEach(b=>b.classList.remove('dropTarget'))}
 button.ondrop=e=>{
  e.preventDefault();button.classList.remove('dropTarget')
  const source=g.dragPath;g.dragPath=null
  if(source&&!under(path,source))openMapEditor(g,source,path)
 }
}
function openMapEditor(g:any,path:string[],drop?:string[],nested=false){
 stopClock(g);syncClock(g);if(!nested)closeDrawer()
 const dialog=document.createElement('dialog')
 if(nested)dialog.dataset.nested='true'
 dialog.className='paperPanel notebook mapEditor'
 dialog.setAttribute('aria-label','地图管理')
 document.body.append(dialog)
 dialog.onkeydown=e=>e.stopPropagation()
 dialog.onclose=()=>{ReactDOM.unmountComponentAtNode(dialog);dialog.remove()}
 ReactDOM.render(<MapEditor {...{g,path,drop,dialog}}/>,dialog)
 bindDrawer(dialog)
 dialog.showModal()
}
function MapEditor({g,path,drop,dialog}:any){
 const [mode,setMode]=React.useState(drop?'move':'')
 const [target,pick]=React.useState<string[]>(drop||[])
 const [name,write]=React.useState('')
 const [term,searchFor]=React.useState('')
 const [ids,choose]=React.useState<string[]>([])
 const [err,status]=React.useState('')
 const [busy,lock]=React.useState(false)
 const all:string[][]=React.useMemo(()=>libraryTree(s),[])
 const matches=(v:string)=>v.toLowerCase().includes(term.trim().toLowerCase())
 const direct=React.useMemo(()=>s.papers.filter((p:any)=>p.rank!=='候选'&&p.paths.some((a:string[])=>samePath(a,path))),[])
 const total=React.useMemo(()=>s.papers.filter((p:any)=>p.rank!=='候选'&&p.paths.some((a:string[])=>under(a,path))).length,[])
 const actions=[['add','新增子方向'],['rename','重命名'],['move','移动到'],['merge','合并到'],['split','拆分方向'],['assign','移动文献'],['copy','追加文献归属'],['delete','删除节点']]
 const root=path.length===1
 const selecting=['split','assign','copy'].includes(mode)
 const named=['rename','add','split'].includes(mode)
 const needsTarget=['move','merge','assign','copy'].includes(mode)
 const dest=named?[...(mode==='rename'?path.slice(0,-1):path),name.trim()]:mode==='move'?[...target,path.at(-1)]:target
 const targets=all.filter(a=>!samePath(a,path)&&(!['move','merge'].includes(mode)||!under(a,path))&&(mode!=='merge'||a.length>1))
 const results=term.trim()?all.filter(a=>matches(a.join(' › '))):[]
 React.useLayoutEffect(()=>{dialog.oncancel=(e:Event)=>{if(busy)e.preventDefault()}})
 function change(key:string){setMode(key);pick([]);write(key==='rename'?path.at(-1):'');choose([]);searchFor('');status('')}
 function locate(a:string[]){dialog.close();closeDrawer();g.since=g.until=0;zoomPath(g,a)}
 async function apply(kind:string){
  if(busy)return
  lock(true);status('')
  try{
   await commitMap({kind,from:path,to:dest,ids})
   dialog.close();closeDrawer();g.since=g.until=0;g.offset=0;g.refit=true;focusTree()
   notify(kind==='undo'?'已撤销':kind==='redo'?'已重做':'地图已更新')
  }catch(e){status(String(e))}finally{lock(false)}
 }
 return <><header>{dialog.dataset.nested&&<button disabled={busy} onClick={()=>dialog.close()}>‹ 返回</button>}地图管理<span className="space"/><button disabled={busy} onClick={()=>dialog.close()}>×</button></header>
 <section><fieldset disabled={busy}>
 <small>{path.join(' › ')}</small><h2>{path.at(-1)}</h2>
 <p>直属 {direct.length} 篇 · 含子方向共 {total} 篇　按全部时间管理</p>
 {!mode?<><input autoFocus placeholder="搜索全图方向或已收录论文 · Ctrl+K" value={term} onChange={e=>searchFor(e.target.value)}/>
 {term.trim()?<>
 {results.slice(0,50).map(a=><button className="reference" key={JSON.stringify(a)} onClick={()=>locate(a)}>{a.join(' › ')} ↗</button>)}
 {s.papers.filter((p:any)=>p.rank!=='候选'&&matches(p.title)).slice(0,50).map((p:any)=><button className="reference" key={workId(p)} onClick={()=>showPaper(p)}>{p.title} ↗</button>)}
 <small>每类最多显示 50 条，点击方向可定位。</small></>:<>
 <h3>编辑方向</h3>
 {actions.map(([key,label])=><button key={key} disabled={(root&&['move','merge','delete'].includes(key))||(!direct.length&&['split','assign','copy'].includes(key))} onClick={()=>change(key)}>{label}</button>)}
 <h3>本次会话</h3>
 <button disabled={!mapPast.length} onClick={()=>apply('undo')}>↶ 撤销</button>
 <button disabled={!mapFuture.length} onClick={()=>apply('redo')}>↷ 重做</button>
 <p>右键节点编辑，也可拖到另一节点上调整层级。拆分与文献归属仅处理直属文献。</p>
 </>}</>:<>
 <button onClick={()=>change('')}>← 返回</button><h3>{actions.find(a=>a[0]===mode)?.[1]}</h3>
 {named&&<input autoFocus maxLength={90} placeholder="方向名称" value={name} onChange={e=>write(e.target.value)}/>}
 {needsTarget&&<select aria-label="目标方向" value={JSON.stringify(target)} onChange={e=>pick(JSON.parse(e.target.value))}>
 <option value="[]">{mode==='move'?'选择新的上级方向':'选择目标方向'}</option>
 {targets.map(a=><option key={JSON.stringify(a)} value={JSON.stringify(a)}>{a.join(' › ')}</option>)}</select>}
 {mode==='delete'?<p>删除这一层。子方向、直属论文与笔记会移到上一级，重名分支合并，当前节点的关注将取消。论文和笔记保留。</p>:<p>目标路径　{dest.join(' › ')}</p>}
 {mode==='merge'&&<p>并入目标方向，重名子分支合并，保留双方笔记及较高的掌握程度。</p>}
 {selecting&&<><input placeholder="筛选直属文献" value={term} onChange={e=>searchFor(e.target.value)}/>
 <p>已选 {ids.length} 篇 · {mode==='copy'?'保留原归属':'移出当前方向，保留其他分类'}</p>
 {direct.filter((p:any)=>matches(p.title)).map((p:any)=>{
 const id=workId(p)
 return <label key={id}><input type="checkbox" checked={ids.includes(id)} onChange={()=>choose(ids.includes(id)?ids.filter(v=>v!==id):[...ids,id])}/>{p.title}</label>
 })}</>}
 <button className="primary" disabled={!!((named&&!name.trim())||(needsTarget&&!target.length)||(selecting&&!ids.length))} onClick={()=>apply(mode)}>确认{actions.find(a=>a[0]===mode)?.[1]}</button>
 </>}
 </fieldset><output role="status">{err}</output></section></>
}
