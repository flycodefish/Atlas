type Theme={id:string;name:string;nodes:string[];colors:Record<string,string>}
type Preferences={theme:string;motion:boolean;intro:boolean;stars:boolean;flow:boolean;speed:number;density:number;drawerTransparency:number}
declare const palettes:Theme[],brand:string,s:{step:number;appearance?:Preferences}
declare let tab:string
declare function send(name:string):Promise<string>
declare function render():void
declare function save():Promise<string>
let prefsUI:Preferences={theme:'deep',motion:true,intro:true,stars:true,flow:true,speed:1,density:1,drawerTransparency:40},palette=palettes[0],started=false
declare function wakeSky():void
let drawerTimer=0
function applyDrawerGlass(){
 const value=prefsUI.drawerTransparency
 const amount=Number.isFinite(value)?Math.max(0,Math.min(80,value)):40
 document.documentElement.style.setProperty('--drawer-fill',(100-amount)+'%')
}
function applyTheme(){
 palette=palettes.find(p=>p.id===prefsUI.theme)||palettes[0]
 const root=document.documentElement
 root.dataset.theme=palette.id
 applyDrawerGlass()
 root.classList.toggle('still',!prefsUI.motion)
 for(const [k,v] of Object.entries(palette.colors))root.style.setProperty('--'+k,v)
 root.style.setProperty('--tempo',String(1/prefsUI.speed))
 wakeSky()
}
function Logo(){return <><span dangerouslySetInnerHTML={{__html:brand}}/>{(window as any).atlasDev&&<strong className="devBadge">DEV</strong>}</>}
const chromePaths:Record<string,string>={
 今日:'M4 4h16v16H4z M8 8h3v4H8z M15 8h2m-2 4h2M8 16h9',
 探索:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z M16 8l-2.5 5.5L8 16l2.5-5.5Z',
 学者:'M12 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM2 20v-1a6.5 5 0 0 1 13 0v1M16 5a3.5 3.5 0 0 1 0 6.5M18 15q4 1 4 5',
 候选:'M3 13l3-9h12l3 9v7H3z M3 13h5l2 3h4l2-3h5',
 导入:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 设置:'M3 7h3m5 0h10M3 17h10m5 0h3 M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
 min:'M5 12h14',max:'M5 5h14v14H5z',close:'M5 5l14 14M19 5 5 19'
}
function ChromeIcon({name}:{name:string}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={chromePaths[name]}/></svg>
}
function Chrome({ready}:{ready:boolean}){
 const literatureCount=ready?updateUnread(s)+((s as any).radar?.items.filter(x=>x.unread).length||0):0
 return <div id="chrome">
 <div className="drag" onMouseDown={e=>{if(e.button===0)send(e.detail===2?'max':'drag')}}><Logo/></div>
 {ready&&<div className="pages">{['今日','探索','学者','候选','导入','设置'].map(p=><button key={p} aria-label={p==='学者'?'学者与团队':undefined} className={(p===tab||(p==='学者'&&tab==='团队'))?'here':''} onClick={()=>{if(tab!==p&&!(tab==="团队"&&p==="学者")){tab=p;render()}}}><ChromeIcon name={p}/>{p==='学者'?<>学者<span className="teamSuffix">与团队</span></>:p==='候选'?'文献':p}{p==='候选'&&literatureCount>0&&<b className="badge">{literatureCount}</b>}{p==='学者'&&teamUnread(s)>0&&<b className="badge">{teamUnread(s)}</b>}</button>)}</div>}
 {ready&&<button className="askAtlas" title="AI 科研助手 · Ctrl+J" onClick={()=>openAssistant()}>✦ AI<span className="askSuffix"> 助手</span></button>}
 <div className="sys">{[['min','最小化'],['max','最大化或还原'],['close','关闭']].map(([op,title])=><button key={op} aria-label={title} title={title} onClick={()=>send(op)}><ChromeIcon name={op}/></button>)}</div></div>
}
declare function exportSpace():Promise<void>
declare function chooseSpace():void
declare function undoSpace():Promise<void>
function Appearance(){
 const [cfg,setCfg]=React.useState(prefsUI)
 function update(patch:Partial<Preferences>){
  prefsUI={...prefsUI,...patch}
  setCfg(prefsUI);s.appearance=prefsUI
  clearTimeout(drawerTimer)
  if(patch.drawerTransparency!==undefined){
   applyDrawerGlass()
   drawerTimer=window.setTimeout(()=>save().catch(e=>notify(String(e))),250)
  }else{applyTheme();save()}
 }
 return <section className="appearance"><h2>外观与动效</h2>
 <div className="swatches">{palettes.map(p=><button key={p.id} aria-pressed={cfg.theme===p.id} onClick={()=>update({theme:p.id})}>
 <span style={{background:'radial-gradient(ellipse at 35% 60%,'+p.colors.halo+','+p.colors.base+')'}}>{p.nodes.slice(0,3).map(c=><i key={c} style={{background:c,boxShadow:'0 0 13px '+c}}/>)}</span>{p.name} {p.id===cfg.theme?' ✓':''}</button>)}</div>
 <div className="drawerSetting">
 <label htmlFor="drawerTransparency">侧边栏透明度 <output>{cfg.drawerTransparency}%</output></label>
 <div className="glassSample" aria-hidden="true"><span>侧栏预览</span></div>
 <div className="glassScale"><span>不透明</span><input id="drawerTransparency" type="range" min="0" max="80" step="1" value={cfg.drawerTransparency} aria-valuetext={cfg.drawerTransparency+'%'} onChange={e=>update({drawerTransparency:Number(e.target.value)})}/><span>更透明</span></div>
 </div>
 {(['intro','motion','stars','flow'] as const).map((k,i)=><label key={k}>{['启动动画','界面动效','星空背景','连线流光'][i]}<input type="checkbox" checked={cfg[k]} onChange={()=>update({[k]:!cfg[k]})}/></label>)}
 {(['speed','density'] as const).map(k=><label key={k}>{k==='speed'?'动画速度':'星尘密度'} · {cfg[k]}×<input type="range" min=".5" max="2" step=".25" value={cfg[k]} onChange={e=>update({[k]:Number(e.target.value)})}/></label>)}
 <small>外观即时保存 · 系统减少动效设置优先</small>
 <TraySetting/>
 <StorageSettings/>
 <h2>工作空间</h2><p>备份文献、科研地图、个人档案和审核记录。文件为明文，不包含 API 配置和附件。</p>
 <div className="row"><button onClick={exportSpace}>导出 .atlas</button><button onClick={chooseSpace}>导入工作空间</button><button onClick={undoSpace}>切换上一次备份</button></div><GithubSyncPanel/><ReleasePanel/></section>
}
function StorageSettings(){
 const [info,setInfo]=React.useState<any>(null)
 const [busy,setBusy]=React.useState('')
 const [message,setMessage]=React.useState('')
 const available=typeof (window as any).atlasTray==='boolean'
 async function run(op:string){
  if(busy)return
  if(op==='data-move'&&(pendingWrite||gitSyncRunning||checking)){notify('请等待保存、同步或更新完成');return}
  setBusy(op);setMessage('')
  try{
   if(op!=='data-info')await send(op)
   if(op==='data-cache')setMessage('已清理网页磁盘缓存')
   if(op!=='data-open')setInfo(JSON.parse(await send('data-info')))
  }catch(e){setMessage(String(e))}
  finally{setBusy('')}
 }
 React.useEffect(()=>{if(available)run('data-info')},[])
 if(!available)return null
 const mb=(n:number)=>(n/1048576).toFixed(1)+' MB'
 return <><h2>数据存储</h2>
 {info&&<><p style={{overflowWrap:'anywhere'}}>{info.path}</p>
 <p>科研数据库 {mb(info.bytes)} · 浏览器数据约 {mb(info.viewBytes)}</p></>}
 <div className="row">
 <button disabled={!!busy} onClick={()=>run('data-open')}>打开数据目录</button>
 <button disabled={!!busy} onClick={()=>run('data-move')}>迁移数据库并重启</button>
 <button disabled={!!busy} onClick={()=>run('data-cache')}>清理缓存</button>
 </div>
 <small>迁移后保留原数据库备份，密钥和浏览器数据留在本机原位置。仅清理网页磁盘缓存，不删除文献、设置或登录信息。</small>
 <p role="status">{busy==='data-info'?'正在计算占用空间…':busy?'正在处理…':message}</p></>
}
function TraySetting(){
 const [enabled,setEnabled]=React.useState((window as any).atlasTray)
 const [saving,setSaving]=React.useState(false)
 if(typeof enabled!=='boolean')return null
 async function toggle(){
  setSaving(true)
  try{
   await send('tray',enabled?'off':'on')
   ;(window as any).atlasTray=!enabled
   setEnabled(!enabled)
  }catch{}finally{setSaving(false)}
 }
 return <><h2>后台运行</h2>
 <label>关闭窗口后最小化到系统托盘<input type="checkbox" checked={enabled} disabled={saving} onChange={toggle}/></label>
 <small>单击托盘图标恢复窗口，右键可重启或退出 Atlas。仅对本机当前版本生效。</small></>
}
let firstWelcome=false
function initShell(){
 if(started)return
 started=true;document.documentElement.classList.toggle("legacy",location.protocol==="file:"&&!location.pathname.includes("/dist/"));prefsUI={...prefsUI,...s.appearance};applyTheme()
 firstWelcome=s.step===0
 try{
  firstWelcome=firstWelcome&&!localStorage.getItem('atlas.opened')
  localStorage.setItem('atlas.opened','1')
 }catch{/* Fall back to onboarding progress when storage is unavailable. */}
 // The first welcome uses the live sky behind the onboarding page.
 if(firstWelcome||!prefsUI.intro||!prefsUI.motion||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const splash=document.getElementById('splash')!
 const duration=1350/prefsUI.speed
 splash.dataset.phase='waiting'
 splash.hidden=false
 let finished=false,timer=0
 function end(){
  if(finished)return
  finished=true
  clearTimeout(timer)
  window.removeEventListener('keydown',end,true)
  document.removeEventListener('visibilitychange',start)
  splash.removeEventListener('animationend',complete)
  splash.hidden=true
  ReactDOM.unmountComponentAtNode(splash)
 }
 splash.style.setProperty('--opening',duration+'ms')
 function complete(e:AnimationEvent){
  if(e.target===splash&&e.animationName==='atlasStartupFade')end()
 }
 function start(){
  if(finished||document.hidden||splash.dataset.phase!=='waiting')return
  splash.dataset.phase='playing'
  timer=window.setTimeout(end,duration+350)
 }
 ReactDOM.render(<Opening skip={end}/>,splash)
 splash.addEventListener('animationend',complete)
 document.addEventListener('visibilitychange',start)
 window.addEventListener('keydown',end,true)
 requestAnimationFrame(()=>requestAnimationFrame(start))
}
function Opening({skip}:{skip:()=>void}){
 return <button type="button" aria-label="跳过启动动画" onClick={skip}>
  <svg className="openingOrbit" viewBox="0 0 400 400" aria-hidden="true" fill="none" stroke="currentColor">
   <circle cx="200" cy="200" r="176" opacity=".18"/>
   <circle cx="200" cy="200" r="190" strokeDasharray="1 9" opacity=".45"/>
   <g strokeLinecap="round" strokeWidth="2">
    <circle cx="200" cy="200" r="176" pathLength="100" strokeDasharray="12 38"/>
    <circle cx="376" cy="200" r="4" fill="currentColor"/>
    <circle cx="24" cy="200" r="4" fill="currentColor"/>
   </g>
  </svg>
  <Logo/><small>点击跳过</small>
 </button>
}
function shell(){
 ReactDOM.render(<Chrome ready={s.step>=5}/>,document.getElementById('bar'))
 const a=document.getElementById('appearance')
 if(a)ReactDOM.render(<Appearance/>,a)
 const discovery=document.getElementById('discovery')
 if(discovery)ReactDOM.render(<Literature/>,discovery)
 const l=document.getElementById('library')
 if(l)ReactDOM.render(<Library/>,l)
 const graph=document.getElementById('scholars')
 if(s.step>=5){startReleaseChecks();startWatch();startNews();startBriefing();watchPaint()}
 if(graph)ReactDOM.render(<People/>,graph)


}





function People(){
 const [,force]=React.useReducer((n:number)=>n+1,0)
 const [mode,pick]=React.useState(tab)
 const [opened,show]=React.useState(tab==='团队')
 const [lab,resetLab]=React.useState(labKey)
 function select(next:string,reset=false){
  tab=next;pick(next)
  if(next==='团队'){show(true);if(reset)resetLab(labKey)}
  refreshBadge();window.scrollTo(0,0)
 }
 React.useLayoutEffect(()=>{
  window.addEventListener('atlas-unread',force)
  const visit=()=>select('学者')
  window.addEventListener('atlas-scholar',visit)
  jumpTeam=()=>select('团队',true)
  return ()=>{window.removeEventListener('atlas-scholar',visit);jumpTeam=null;window.removeEventListener('atlas-unread',force)}
 },[])
 return <><div className="peopleNav"><h1>学者与团队</h1>
 {['学者','团队'].map(p=><button className={mode===p?'active':''} key={p} onClick={()=>select(p)}>{p==='学者'?'学者关系':'团队与动态'}{p==='团队'&&teamUnread(s)>0&&<b className="badge">{teamUnread(s)}</b>}</button>)}<button className="primary" onClick={()=>networkPanel((s as any).papers)}>✦ 学术网络</button></div>
 <WatchFeed manage/>
 <div hidden={mode!=='学者'}><Scholars/></div>
 {opened&&<div hidden={mode!=='团队'}><Teams key={lab}/></div>}</>
}

