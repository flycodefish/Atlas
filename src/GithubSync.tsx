const gitSyncKey='atlas.github.sync.1'
let gitSyncRunning=false
function openGithubRestore(){
 const dialog=document.createElement('dialog')
 dialog.className='paperPanel githubWelcome'
 dialog.setAttribute('aria-label','从 GitHub 恢复')
 document.body.append(dialog)
 dialog.oncancel=e=>{if(gitSyncRunning)e.preventDefault()}
 dialog.onclose=()=>{ReactDOM.unmountComponentAtNode(dialog);dialog.remove()}
 ReactDOM.render(<GithubSyncPanel welcome={dialog}/>,dialog)
 bindDrawer(dialog)
 dialog.showModal()
}
function GithubSyncPanel({welcome}:{welcome?:HTMLDialogElement}={}){
 const [cfg,setCfg]=React.useState(()=>JSON.parse(localStorage.getItem(gitSyncKey)||'{}'))
 const [repo,setRepo]=React.useState(cfg.repo||'')
 const [device,setDevice]=React.useState(cfg.device||'我的电脑')
 const token=React.useRef<HTMLInputElement>(null)
 const [msg,status]=React.useState('仅手动同步，科研数据以明文快照保存在私有仓库。')
 const [busy,lock]=React.useState(false)
 const [conflict,choose]=React.useState<any>(null)
 const [history,versions]=React.useState<any[]>([])
 if((window as any).atlasDev)return <div><h2>开发版 · 独立工作空间</h2>
 <p>GitHub 同步已停用。复制会替换开发版科研数据，并保留一次本地回退。稳定版密钥不会复制。</p>
 <button disabled={busy} onClick={()=>run(async()=>{
  const raw=await send('stable-copy')
  if(!raw)throw Error('稳定版暂无数据')
  const copy=unpack(portable(JSON.parse(raw)))
  if(!confirm('将稳定版的 '+copy.papers.length+' 篇文献及研究记录复制到开发版，替换当前开发数据？')){status('已取消');return}
  if(pendingWrite)throw Error('请等待当前保存完成')
  pendingWrite=send('sync-restore',snapshotData(syncRestore(structuredClone(s),copy)))
  try{await pendingWrite;location.reload()}finally{pendingWrite=null}
 })}>从稳定版复制科研数据</button>
 <p role="status">{busy?'正在复制…':msg.startsWith('仅手动')?'':msg}</p></div>
 if((window as any).__TAURI__)return null
 const call=(action:string,fields={})=>send('github-sync',JSON.stringify({id:cfg.id,action,...fields}))
 function remember(next:any){
  localStorage.setItem(gitSyncKey,JSON.stringify(next));setCfg(next)
 }
 async function run(fn:()=>Promise<void>){
  if(gitSyncRunning)return
  gitSyncRunning=true;lock(true);status('正在处理…')
  try{await fn()}catch(e){status(String(e))}finally{gitSyncRunning=false;lock(false)}
 }
 async function pull(){
  if(s.step!==0||pendingWrite)throw Error('请返回首次启动页后重试')
  const connection=cfg.id?cfg:JSON.parse(await call('connect',{repo:repo.trim(),token:token.current!.value.trim()}))
  if(token.current)token.current.value=''
  remember({...connection,device})
  const remote=JSON.parse(await call('read',{id:connection.id}))
  if(!remote)throw Error('未找到 workspace.atlas。请先在原电脑同步，并检查令牌的 Contents 读取权限。')
  const next=syncRestore(structuredClone(s),unpack(remote.raw))
  const payload=snapshotData(next)
  const base=await syncFingerprint(syncPayload(next))
  const cloud=await syncFingerprint(syncPayload(JSON.parse(remote.raw).data))
  if(s.step!==0||pendingWrite)throw Error('本机工作空间已变化，请重新打开')
  pendingWrite=send('sync-restore',payload)
  try{
   await pendingWrite
   try{remember({...connection,device,base,cloud,at:Date.now()})}finally{location.reload()}
  }finally{pendingWrite=null}
 }
 async function connect(){
  const info=JSON.parse(await call('connect',{repo:repo.trim(),token:token.current!.value.trim()}))
  token.current!.value=''
  remember({...info,device:device.trim()||'我的电脑'})
  status('已连接私有仓库，点击立即同步以检查数据。')
 }
 async function applyRemote(raw:string,expected:string,base?:string){
  const next=syncRestore(structuredClone(s),unpack(raw))
  const payload=snapshotData(next)
  const hash=await syncFingerprint(syncPayload(next))
  const cloud=base||await syncFingerprint(syncPayload(JSON.parse(raw).data))
  if(pendingWrite||syncPayload(s)!==expected||s.base!==next.base||s.model!==next.model||s.enabled!==next.enabled)throw Error('本地数据已变化，请重新同步')
  pendingWrite=send('sync-restore',payload)
  try{
   await pendingWrite
   try{remember({...cfg,base:base||hash,cloud,at:Date.now(),device})}catch{localStorage.removeItem(gitSyncKey)}
   recordActivity('系统',base?'恢复 GitHub 历史版本':'下载 GitHub 工作空间')
   location.reload()
  }finally{pendingWrite=null}
 }
 async function sync(force?:string){
  if(pendingWrite)await pendingWrite
  const raw=portable(ensureIds(s)),local=syncPayload(s)
  unpack(raw)
  const hash=await syncFingerprint(local)
  const remote=JSON.parse(await call('read'))
  const other=remote?unpack(remote.raw):null
  const cloud=other?await syncFingerprint(syncPayload(JSON.parse(remote.raw).data)):''
  if(pendingWrite||syncPayload(s)!==local)throw Error('本地数据已变化，请重试')
  const empty=!s.portrait&&!s.briefing&&!s.digest&&!s.watchDigest&&!['papers','folders','topics','personal','teams','people','blocked','batches','suggestions','profiles','teamNotes','opportunities','dossiers'].some(k=>(s as any)[k]?.length)&&!s.bio&&!s.name&&!s.role&&s.path.length===1&&s.path[0]==='研究领域'
  let mode=syncDirection(cfg.base,hash,cloud,empty,cfg.cloud)
  if(force&&conflict?.local===hash&&conflict?.cloud===cloud)mode=force
  choose(null)
  if(mode==='unchanged'){remember({...cfg,device,at:Date.now()});status('本地与云端均无变更');return}
  if(mode==='conflict'){
   choose({local:hash,cloud,count:other?.papers.length})
   status(other?'两端数据不同，已保留双方版本。下载前会在本机备份，上传后可从 GitHub 历史恢复。':'远端文件不存在，请检查仓库和权限。')
   return
  }
  if(mode==='download')return applyRemote(remote.raw,local)
  if(mode==='upload')await call('upload',{raw,sha:remote?.sha||'',device:device.trim()||'Atlas'})
  remember({...cfg,base:hash,cloud:hash,at:Date.now(),device})
  status(mode==='equal'?'本地与云端一致':'已上传 · '+JSON.parse(raw).data.papers.length+' 篇文献')
  recordActivity('系统',mode==='equal'?'检查 GitHub 同步':'上传 GitHub 工作空间')
  versions([])
 }
 async function restore(ref:string){
  const local=syncPayload(s)
  const raw=await call('version',{ref})
  const remote=JSON.parse(await call('read'))
  if(!remote)throw Error('无法读取云端当前版本')
  const base=await syncFingerprint(syncPayload(JSON.parse(remote.raw).data))
  if(window.confirm('恢复到本机？当前工作空间将保留一次回退，云端保持原样。'))await applyRemote(raw,local,base)
  else status('已取消恢复')
 }
 if(welcome)return <><header>从 GitHub 恢复<span className="space"/><button disabled={busy} onClick={()=>welcome.close()}>×</button></header>
 <section><fieldset disabled={busy}><h2>继续已有的科研地图</h2>
 <p>直接下载私有仓库中的工作空间，跳过新手设置。AI 密钥和搜索密钥需在本机单独配置。</p>
 {cfg.id?<p>{cfg.repo} <button onClick={()=>run(async()=>{await call('disconnect');remember({});status('')})}>更换连接</button></p>:<>
 <label>私有仓库<input autoFocus placeholder="用户名/Atlas-Data" value={repo} onChange={e=>setRepo(e.target.value)}/></label>
 <label>GitHub 令牌<input type="password" ref={token} autoComplete="off"/></label>
 <small>使用仅授权此仓库的细粒度令牌。后续同步需要 Contents 读写权限。连接将加密保存在本机。</small></>}
 <p role="status">{busy?'正在下载并核对工作空间…':msg.startsWith('仅手动')?'':msg}</p>
 <button className="primary" onClick={()=>run(pull)}>恢复并进入 Atlas</button>
 <button className="flat" onClick={()=>welcome.close()}>返回</button></fieldset></section></>
 return <div className="githubSync"><h2>GitHub 手动同步</h2>
 <fieldset disabled={busy}>
 {!cfg.id?<><small>请先创建专用私有仓库。使用仅授权该仓库、Contents 可读写的 GitHub 细粒度令牌。令牌由 Windows 加密保存。</small>
 <label>私有仓库<input placeholder="用户名/Atlas-Data" value={repo} onChange={e=>setRepo(e.target.value)}/></label>
 <label>GitHub 令牌<input ref={token} type="password" autoComplete="off"/></label></>:<>
 <b>{cfg.repo}</b><p>{cfg.login} · 最近同步 {cfg.at?new Date(cfg.at).toLocaleString():'暂无'}</p></>}
 <label>设备名称（显示在提交记录中）<input maxLength={40} value={device} onChange={e=>setDevice(e.target.value)}/></label>
 <p role="status">{atlasLocale.t(msg)}</p>
 {!cfg.id?<button className="primary" onClick={()=>run(connect)}>连接 GitHub</button>:<>
 <div className="row"><button className="primary" onClick={()=>run(()=>sync())}>立即同步</button>
 <button onClick={()=>run(async()=>{const rows=JSON.parse(await call('history'));versions(rows);status('最近 '+rows.length+' 个版本')})}>历史版本</button>
 <button onClick={()=>run(async()=>{await call('disconnect');remember({});versions([]);choose(null);status('已移除本机令牌')})}>断开连接</button></div>
 {conflict&&<div><p>本机 {s.papers.length} 篇 · 云端 {conflict.count??'未知'} 篇</p>
 <button onClick={()=>run(()=>sync('upload'))}>用本机版更新云端</button>
 {conflict.cloud&&<button onClick={()=>run(()=>sync('download'))}>用云端版替换本机</button>}</div>}
 {history.map(r=><p key={r.sha}>{new Date(r.date).toLocaleString()} · {r.message.slice(0,80)} <button onClick={()=>run(()=>restore(r.sha))}>恢复到本机</button></p>)}
 </>}
 </fieldset></div>
}
