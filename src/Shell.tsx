type Theme={wallpaper?:string;story?:boolean;id:string;name:string;nodes:string[];colors:Record<string,string>}
type Preferences={theme:string;motion:boolean;intro:boolean;stars:boolean;flow:boolean;speed:number;density:number;drawerTransparency:number}
declare const palettes:Theme[],brand:string,s:{step:number;appearance?:Preferences}
declare let tab:string
declare function send(name:string):Promise<string>
declare function render():void
declare function save():Promise<string>
let prefsUI:Preferences={theme:'paper',motion:true,intro:true,stars:true,flow:true,speed:1,density:1,drawerTransparency:40},palette=palettes.find(p=>p.id==='paper')||palettes[0],started=false
declare function wakeSky():void
let drawerTimer=0
function applyDrawerGlass(){
 const value=prefsUI.drawerTransparency
 const amount=Number.isFinite(value)?Math.max(0,Math.min(80,value)):40
 document.documentElement.style.setProperty('--drawer-fill',(100-amount)+'%')
}

const starDefaults={blur:0,light:94,shade:22,glass:72,position:50,parallax:true,eco:false,buddy:true,gulls:true,backingTransparency:45,art:'local'}
const oceanTheme=(id:string)=>id==='bubble'||id==='voyage'
const landscape=(id:string)=>id==='cosmos'||id==='shanhai'||oceanTheme(id)
const mistDefaults={...starDefaults,light:100,shade:33,glass:80}
let skyKey='',imageKey=''
function landscapeDefaults(id:string){
 if(oceanTheme(id))return {...mistDefaults,art:palette.wallpaper?'default':'local',shade:id==='bubble'?24:20,glass:86}
 return id==='shanhai'?mistDefaults:starDefaults
}
function loadLandscape(id:string){
 skyKey='atlas.'+id+'.options';imageKey='atlas.'+id+'.wallpaper'
 appliedPhoto=undefined
 starOptions={...landscapeDefaults(id),gulls:prefsUI.stars}
 starPhoto=''

try{
 const stored=JSON.parse(localStorage.getItem(skyKey)||'{}')
 for(const k of Object.keys(starDefaults))if(typeof stored[k]===typeof starDefaults[k])starOptions[k]=stored[k]
 if(palette.wallpaper&&stored.wallpaperVersion!==1){
  starOptions.art='default'
  localStorage.setItem(skyKey,JSON.stringify({...starOptions,wallpaperVersion:1}))
 }
 const saved=localStorage.getItem(imageKey)||''
 starPhoto=/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(saved)?saved:''
}catch{}
}
let starOptions={...starDefaults},starPhoto=''
let appliedPhoto:string|undefined
function paintSky(){
 const root=document.documentElement
 const {blur,light,shade,glass,position,eco,parallax}=starOptions
 const photo=palette.wallpaper&&starOptions.art==='default'?palette.wallpaper:starOptions.art==='local'&&starPhoto?starPhoto:palette.id+(starOptions.art==='story'&&palette.story?'-story':'')+'.png'
 if(appliedPhoto!==photo){
  appliedPhoto=photo
  root.style.setProperty('--space-image','url('+JSON.stringify(photo)+')')
 }
 root.style.setProperty('--space-blur',(eco?0:blur)+'px')
 root.style.setProperty('--space-light',light+'%')
 root.style.setProperty('--map-backing',(100-starOptions.backingTransparency)+'%')
 root.style.setProperty('--space-mask',shade+'%')
 root.style.setProperty('--space-glass',glass+'%')
 root.style.setProperty('--space-position',position+'%')
 root.classList.toggle('oceanBuddy',oceanTheme(palette.id)&&starOptions.buddy)
 root.classList.toggle('spaceEco',landscape(palette.id)&&eco)
 if(!parallax||eco||!prefsUI.motion)root.style.removeProperty('--space-x')
}
function applyTheme(){
 palette=palettes.find(p=>p.id===prefsUI.theme)||palettes.find(p=>p.id==='paper')||palettes[0]
 const root=document.documentElement
 root.dataset.theme=palette.id
 if(landscape(palette.id)){if(skyKey!=='atlas.'+palette.id+'.options')loadLandscape(palette.id);paintSky()}
 else root.classList.remove('spaceEco','oceanBuddy')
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
 assistant:'M4 4h16v13H10l-5 4v-4H4z M8 9h8 M8 12h5',restore:'M4 8h12v12H4z M8 8V4h12v12h-4',min:'M5 12h14',max:'M5 5h14v14H5z',close:'M5 5l14 14M19 5 5 19'
}
const bubbleIcons={
 今日:'M7 19C-6 7 7 4 7 6Q12 0 17 6C22 4 29 10 17 19Z M7 6l3 10m2-12v12m5-10-3 10M8 19v2h8v-2',
 探索:'M3 13a9 9 0 0 1 18 0q-3 3-6 0-3 3-6 0-3 3-6 0ZM7 15q-3 3 0 6m5-6q3 3 0 6m5-6q-3 3 0 6M8 9l1-1',
 学者:'M2 7q6-7 13 0l5-3v6l-5-3Q8 14 2 7ZM6 7h.3M22 17q-5-6-11 0l-5-3v6l5-3q6 6 11 0ZM18 17h.3',
 候选:'M14 3l7 7m-6-6-4 4-4 1-5 6 7 7 6-5 1-4 4-4M6 12l6 6M10 10l4 4',
 设置:'M12 2l3 7 7 1-6 5 2 7-6-4-6 4 2-7-6-5 7-1ZM12 12h.2',
 assistant:'M17 10a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM2 12Q12 22 22 12q-2 10-10 9T2 12M10 9l1-1'
}
const voyageIcons={
 今日:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 探索:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 2v3m0 14v3M2 12h3m14 0h3M17 7l-3 7-7 3 3-7Z',
 学者:'M2 15h20l-4 5H6ZM11 3v10H3ZM14 5v8h6Z',
 候选:'M6 3h13v18H6q-3-2 0-4h13M6 3v14M10 8h5m-5 4h3',
 设置:'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM12 2v20M2 12h20M5 5l14 14M5 19 19 5',
 assistant:'M2 13l14-9 4 8-16 5ZM16 3l5 10M8 10l2 5m2 0-4 7m4-7 5 7'
}
const mistPaths={
 今日:'M2 15h20M6 15a6 6 0 0 1 12 0M12 3v3M4 7l2 2M20 7l-2 2M5 18h14M9 21h6',
 探索:'M2 19 10 5l8 14H2ZM7 11l3 2 3-2M14 12l3-5 6 12h-5',
 学者:'M2 10q6-1 9 5 3-7 11-8M4 5q3 0 5 3 2-4 6-5M9 20q4-3 6 0 2-4 7-5',
 候选:'M6 3h12q4 0 3 5h-4M17 6v12q0 3-3 3H5q-4 0-3-5h12q-1 5 2 4M5 16V6q0-3 3-3M8 8h6m-6 4h4',
 设置:'M12 2Q3 12 5 17a8 8 0 0 0 14 0Q21 12 12 2ZM9 15q0 3 3 3',
 assistant:'M3 20Q20 22 21 3 2 4 5 17M3 21 16 9m-6 5v-4m3 1h4'
}
const starPaths={
 今日:'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z M18 4h3m-1.5-1.5v3',
 探索:'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM5 11C-9 26 31 9 20 6L18 6',
 学者:'M6 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM22 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM15 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM5 9l5 7m4 0 5-9M6 7l12-2',
 候选:'M3 5q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1ZM12 6v15M7 8v6m-2-3h4m6-1h3m-3 4h3',
 设置:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2l9 5v10l-9 5-9-5V7ZM12 2v3m0 14v3',
 assistant:'M12 2l8 10-8 10-8-10ZM12 7l3 5-3 5-3-5ZM2 4h4M4 2v4'
}
function ChromeIcon({name}:{name:string}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={(palette.id==='bubble'&&bubbleIcons[name])||(palette.id==='voyage'&&voyageIcons[name])||(palette.id==='shanhai'&&mistPaths[name])||(palette.id==='cosmos'&&starPaths[name])||chromePaths[name]}/></svg>
}
// Animate incoming content only. Keep the tabs mounted and preserve keyboard focus.
function panelMotionAllowed(){
 return !document.documentElement.classList.contains('still')&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
const panelEffects=new WeakMap<Element,Animation>()
function revealPanel(el:Element,delay=0){
 if(!el?.animate||!panelMotionAllowed())return
 panelEffects.get(el)?.cancel()
 const effect=el.animate([{opacity:.42,translate:'0 5px'},{opacity:1,translate:'0 0'}],
  {duration:220,delay,easing:'cubic-bezier(.2,.7,.25,1)',fill:'backwards'})
 panelEffects.set(el,effect)
}
function panelSwitch(e:MouseEvent){
 const b=(e.target as Element)?.closest('button')
 if(!b||b.matches(':disabled,.active,[aria-pressed=true],[aria-current=page]')||!panelMotionAllowed())return
 const bar=b.closest('.intakeTabs,.peopleNav,.settingsNav,.channelBar,.matrixTabs,.labTabs,.imTabs,.textNav,.pressList nav,.researchHome nav,.literature [aria-label="检索方式"],.workspacePager,.streamSwitch,.portrait nav,.opportunityFilters,.networkPanel header,.topicGroup,.atlasPeople aside .roll,.solutionList,.labs .textChoices')
 if(!bar)return
 if(bar.matches('.intakeTabs,.peopleNav')&&!b.hasAttribute('aria-pressed'))return
 const pager=bar.closest('.workspacePager,.streamSwitch')
 const scope=bar.closest('.newsDesk,.library,.literature,#activity')
 const fallback=bar.matches('.literature .channelBar')?'.literature .channelBar':''
 requestAnimationFrame(()=>{
  const group=bar.isConnected?bar:fallback?document.querySelector(fallback):null
  if(pager){
   if(scope?.matches('.literature')){scope.querySelectorAll('.litResult').forEach(el=>revealPanel(el));return}
   const page=scope?.querySelector('.pressList,#activityRows,fieldset')
   if(page)revealPanel(page)
   return
  }
  if(!group)return
  if(group.matches('.topicGroup')){revealPanel(scope?.querySelector('.pressGrid'));return}
  if(group.matches('.roll')){revealPanel(group.closest('.atlasPeople')?.querySelector(':scope > section'));return}
  if(group.matches('.settingsNav')){revealPanel(document.querySelector('[data-settings-panel]:not([hidden])'));return}
  if(group.matches('.peopleNav')){revealPanel(document.querySelector('.peopleNav ~ div:not([hidden]) > :is(.labs,.scholars)'));return}
  if(group.matches('.literature .channelBar')&&document.querySelector('#reviewQueue'))revealPanel(document.querySelector('#reviewQueue'))
  if(group.matches('.imTabs')){revealPanel(group.parentElement?.querySelector('.imScroll'));return}
  let count=0
  for(let node=group.nextElementSibling;node;node=node.nextElementSibling){
   if(node.matches('[hidden],output,script,style,footer'))continue
   revealPanel(node,Math.min(count++,3)*18)
  }
 })
}
async function windowCommand(op:string){
 const app=document.getElementById('app')
 if(op==='min'&&app?.animate&&panelMotionAllowed()){
  const exit=app.animate([{opacity:1},{opacity:.55,translate:'0 5px'}],{duration:105,easing:'ease-in',fill:'forwards'})
  try{await Promise.race([exit.finished,new Promise(resolve=>setTimeout(resolve,150))])}catch{}
  finally{exit.cancel()}
 }
 return send(op)
}
function useWindowControls(){
 const [maximized,setMaximized]=React.useState(!!window.atlasMaximized)
 React.useLayoutEffect(()=>{
  const sync=()=>{
   setMaximized(!!window.atlasMaximized)
   if(!window.atlasMinimized)revealPanel(document.getElementById('app'))
  }
  window.addEventListener('atlas-window-state',sync)
  document.addEventListener('click',panelSwitch,true)
  return ()=>{window.removeEventListener('atlas-window-state',sync);document.removeEventListener('click',panelSwitch,true)}
 },[])
 return maximized
}
function Chrome({ready}:{ready:boolean}){
 const maximized=useWindowControls()
 const literatureCount=ready?watchRows(s).filter(({x})=>x.unread).length:0
 return <div id="chrome">
 <div className="drag" onMouseDown={e=>{if(e.button===0)send(e.detail===2?'max':'drag')}}><Logo/></div>
 {ready&&<div className="pages">{['今日','探索','学者','候选','设置'].map(p=><button key={p} aria-label={p==='学者'?'学者与团队':undefined} className={(p===tab||(p==='学者'&&tab==='团队'))?'here':''} onClick={()=>{if(tab!==p&&!(tab==="团队"&&p==="学者")){tab=p;render()}}}><ChromeIcon name={p}/>{p==='学者'?<>学者<span className="teamSuffix">{atlasLocale.locale()==="en"?" ":""}与团队</span></>:p==='候选'?'文献':atlasLocale.t(p)}{p==='今日'&&literatureCount>0&&<b className="badge">{literatureCount}</b>}{p==='学者'&&teamUnread(s)>0&&<b className="badge">{teamUnread(s)}</b>}</button>)}</div>}
 {ready&&<button className="askAtlas" title="AI 科研助手 · Ctrl+J" onClick={()=>openAssistant()}><ChromeIcon name="assistant"/>AI<span className="askSuffix"> 助手</span></button>}
 <div className="sys">{[['min','最小化'],['max',maximized?'还原':'最大化'],['close','关闭']].map(([op,title])=><button key={op} aria-label={atlasLocale.t(title)} title={atlasLocale.t(title)} onClick={()=>windowCommand(op)}><ChromeIcon name={op==="max"&&maximized?"restore":op}/></button>)}</div></div>
}
declare function exportSpace():Promise<void>
declare function chooseSpace():void
declare function undoSpace():Promise<void>
function SpaceSettings(){
 const [cfg,set]=React.useState(starOptions)
 const [busy,lock]=React.useState(false)
 function update(patch:Partial<typeof starOptions>){
  starOptions={...starOptions,...patch}
  set(starOptions);paintSky();wakeSky()
  try{localStorage.setItem(skyKey,JSON.stringify({...starOptions,wallpaperVersion:1}))}catch(e){notify(String(e))}
 }
 async function choose(file:File){
  const target=imageKey
  lock(true)
  try{
   if(file.size>32*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error()
   const bitmap=await createImageBitmap(file)
   const scale=Math.min(1,2560/Math.max(bitmap.width,bitmap.height))
   const canvas=document.createElement('canvas')
   canvas.width=Math.max(1,Math.round(bitmap.width*scale))
   canvas.height=Math.max(1,Math.round(bitmap.height*scale))
   canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
   bitmap.close()
   let data=canvas.toDataURL('image/jpeg',.88)
   if(data.length>1500000)data=canvas.toDataURL('image/jpeg',.6)
   if(data.length>2000000)throw Error()
   if(target!==imageKey)return
   localStorage.setItem(imageKey,data);starPhoto=data;update({art:'local'})
  }catch{notify(atlasLocale.t('无法保存背景，请尝试较小的 JPG、PNG 或 WebP 图片'))}finally{lock(false)}
 }
 return <div className="spaceSettings">
 <div className="starPreview" aria-hidden="true"/>
 {(palette.story||palette.wallpaper)&&<label>背景插画<select className="storyChoice" disabled={busy} value={cfg.art==='local'&&!starPhoto?'original':cfg.art} onChange={e=>update({art:e.target.value})}>
 {palette.wallpaper&&<option value="default">{palette.id==='bubble'?'比奇堡 · 默认':'千阳号 · 默认'}</option>}
 <option value="original">原版风景</option>
 {palette.story&&<option value="story">{palette.id==='bubble'?'海底邮局':'向风而行'}</option>}
 {starPhoto&&<option value="local">我的图片</option>}
 </select></label>}
 <div className="row"><label className="starChoose">选择本地背景<input disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)choose(file)}}/></label>
 <button disabled={busy} onClick={()=>{localStorage.removeItem(imageKey);starPhoto='';update(landscapeDefaults(palette.id))}}>{oceanTheme(palette.id)?'恢复主题默认设置':palette.id==='shanhai'?'恢复山海默认设置':'恢复星穹默认设置'}</button></div>
 <small>背景图片仅保存在本机</small>
 {(['blur','light','shade','glass','position'] as const).map((key,i)=><label key={key}>{atlasLocale.t(['背景模糊','背景亮度','暗色遮罩','面板不透明度','水平裁剪位置'][i])}
 <input type="range" min={[0,30,0,35,0][i]} max={[40,140,95,100,100][i]} disabled={key==='blur'&&cfg.eco} value={cfg[key]} onChange={e=>update({[key]:Number(e.target.value)})}/><output>{cfg.eco&&key==='blur'?0:cfg[key]}{i?'%':'px'}</output></label>)}
 {oceanTheme(palette.id)&&<label>地图文字底色透明度<input className="backingTransparency" type="range" min="0" max="100" value={cfg.backingTransparency} onChange={e=>update({backingTransparency:Number(e.target.value)})}/><output>{cfg.backingTransparency}%</output></label>}
 <label>地图背景视差<input type="checkbox" disabled={cfg.eco||!prefsUI.motion} checked={cfg.parallax} onChange={e=>update({parallax:e.target.checked})}/></label>
 {oceanTheme(palette.id)&&<label>{palette.id==='bubble'?'地图小伙伴 · 水母':'地图小伙伴 · 帆船'}<input className="buddyToggle" type="checkbox" checked={cfg.buddy} onChange={e=>update({buddy:e.target.checked})}/></label>}
 {palette.id==='voyage'&&<label>天空海鸥<input className="gullToggle" type="checkbox" checked={cfg.gulls} onChange={e=>update({gulls:e.target.checked})}/></label>}
 <label>低性能模式<input type="checkbox" checked={cfg.eco} onChange={e=>update({eco:e.target.checked})}/></label>
 </div>
}
function Appearance(){
 const [cfg,setCfg]=React.useState(prefsUI)
 function update(patch:Partial<Preferences>){
  prefsUI={...prefsUI,...patch}
  setCfg(prefsUI);s.appearance=prefsUI
  clearTimeout(drawerTimer)
  if(patch.drawerTransparency!==undefined){
   applyDrawerGlass()
   drawerTimer=window.setTimeout(()=>save().catch(e=>notify(String(e))),250)
  }else{applyTheme();if(patch.theme)ReactDOM.render(<Chrome ready={s.step>=5}/>,document.getElementById('bar'));save()}
 }
 return <section className="appearance"><div data-settings-panel="general"><h2>外观与动效</h2>
 <div className="languageFields">
 <label>界面语言<select id="uiLanguage" value={atlasLocale.ui} onChange={e=>{atlasLocale.set(0,e.target.value);render();document.getElementById('uiLanguage')?.focus()}}>
 <option value="system">跟随系统</option><option value="zh-CN">简体中文</option><option value="en">English</option></select></label>
 <label>AI 助手回复语言<select id="replyLanguage" defaultValue={atlasLocale.reply} onChange={e=>atlasLocale.set(1,e.target.value)}>
 <option value="auto">跟随界面</option><option value="zh-CN">简体中文</option><option value="en">English</option></select></label>
 </div>
 <div className="swatches">{palettes.map(p=><button key={p.id} aria-pressed={cfg.theme===p.id} onClick={()=>update({theme:p.id})}>
 <span style={{background:landscape(p.id)?'url('+(p.wallpaper||p.id+'.png')+') center/cover':'radial-gradient(ellipse at 35% 60%,'+p.colors.halo+','+p.colors.base+')'}}>{p.nodes.slice(0,3).map(c=><i key={c} style={{background:c,boxShadow:'0 0 13px '+c}}/>)}</span>{atlasLocale.t(p.name)} {p.id===cfg.theme?' ✓':''}</button>)}</div>
 {landscape(cfg.theme)&&<SpaceSettings key={cfg.theme}/>}
 <details><summary>透明度与动效选项</summary>
 <div className="drawerSetting">
 <label htmlFor="drawerTransparency">侧边栏透明度 <output>{cfg.drawerTransparency}%</output></label>
 <div className="glassSample" aria-hidden="true"><span>侧栏预览</span></div>
 <div className="glassScale"><span>不透明</span><input id="drawerTransparency" type="range" min="0" max="80" step="1" value={cfg.drawerTransparency} aria-valuetext={cfg.drawerTransparency+'%'} onChange={e=>update({drawerTransparency:Number(e.target.value)})}/><span>更透明</span></div>
 </div>
 {(['intro','motion','stars','flow'] as const).map((k,i)=><label key={k}>{atlasLocale.t(['启动动画','界面动效',cfg.theme==='bubble'?'气泡与游鱼':cfg.theme==='voyage'?'海面波光':cfg.theme==='shanhai'?'浮光':'星空背景','连线流光'][i])}<input type="checkbox" checked={cfg[k]} onChange={()=>update({[k]:!cfg[k]})}/></label>)}
 {(['speed','density'] as const).map(k=><label key={k}>{k==='speed'?'动画速度':oceanTheme(cfg.theme)?'环境动效密度':cfg.theme==='shanhai'?'浮光密度':'星尘密度'} · {cfg[k]}×<input type="range" min=".5" max="2" step=".25" value={cfg[k]} onChange={e=>update({[k]:Number(e.target.value)})}/></label>)}
 </details>
 <small>外观即时保存 · 系统减少动效设置优先</small>
 <TraySetting/></div>
 <div data-settings-panel="ai"><MemorySettings/></div>
 <div data-settings-panel="system">
 <h2>工作空间</h2><p>备份文献、科研地图、个人档案和审核记录。文件为明文，不包含 API 配置和附件。</p>
 <div className="row"><button onClick={exportSpace}>导出 .atlas</button><button onClick={chooseSpace}>导入工作空间</button><button onClick={undoSpace}>切换上一次备份</button></div><GithubSyncPanel/></div></section>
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
   if(op!=='data-open'){const data=JSON.parse(await send('data-info'));setInfo(data);(window as any).atlasZoteroVersion=data.zoteroVersion}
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
 {info?.zotero&&<><h2>Zotero 数据目录</h2><p style={{overflowWrap:'anywhere'}}>{info.zotero}</p>
 <small>选择包含 zotero.sqlite 的文件夹。书目导入和 PDF 匹配共用此位置。只在本机保存，不移动原文件。</small>
 <div className="row"><button disabled={!!busy} onClick={()=>run('zotero-directory')}>选择目录</button>
 {info.customZotero&&<button disabled={!!busy} onClick={()=>run('zotero-default')}>恢复默认位置</button>}</div></>}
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
 const system=document.getElementById('systemSettings')
 if(system)ReactDOM.render(<><ReleasePanel/><StorageSettings/><MaintenanceSettings/></>,system)
 const discovery=document.getElementById('discovery')
 if(discovery)ReactDOM.render(<Library unified/>,discovery)
 const l=document.getElementById('library')
 if(l)ReactDOM.render(<Library/>,l)
 const graph=document.getElementById('scholars')
 if(s.step>=5){startReleaseChecks();startWatch();startAcademicMaintenance();startNews();startBriefing();watchPaint()}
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
 {['学者','团队'].map(p=><button aria-pressed={mode===p} key={p} onClick={()=>select(p)}>{p==='学者'?'学者关系':'团队与动态'}{p==='团队'&&teamUnread(s)>0&&<b className="badge">{teamUnread(s)}</b>}</button>)}<button className="actionText academicLink" onClick={()=>networkPanel((s as any).papers)}>学术网络</button></div>
 <WatchFeed manage/>
 <div hidden={mode!=='学者'}><Scholars/></div>
 {opened&&<div hidden={mode!=='团队'}><Teams key={lab}/></div>}</>
}


function ActionGlyph({name}:any){
 const paths={star:'M12 3l2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9Z',network:'M12 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6M5 21a3 3 0 1 0 0-6 3 3 0 1 0 0 6M19 21a3 3 0 1 0 0-6 3 3 0 1 0 0 6M10 8l-4 7m8-7 4 7M8 18h8',more:'M5 12h.01M12 12h.01M19 12h.01',ai:'M10 4Q10 13 2 13Q10 13 10 22Q10 13 18 13Q10 13 10 4ZM19 2v6m-3-3h6'}
 return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={name==='more'?3.5:1.7} strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={paths[name]}/></svg>
}
function ProfileFollow({active,kind,busy,toggle}:any){
 const label=active?'取消关注'+kind:'关注'+kind
 return <button type="button" title={label} aria-label={label} aria-pressed={active} className="profileCommand" disabled={busy} onClick={toggle}>{active?'已关注':'关注'}</button>
}
function ActionMore({label,children}:any){
 const [open,set]=React.useState(false)
 const root=React.useRef<HTMLDivElement>(null)
 const trigger=React.useRef<HTMLButtonElement>(null)
 React.useLayoutEffect(()=>{
  if(!open)return
  const el=root.current!,panel=el.lastElementChild as HTMLElement
  const rect=panel.getBoundingClientRect()
  if(rect.left<8)panel.style.right=(rect.left-8)+"px"
  if(rect.bottom>window.innerHeight-10&&el.getBoundingClientRect().top>rect.height)panel.classList.add('above')
  const outside=(e:Event)=>{if(!el.contains(e.target as Node))set(false)}
  document.addEventListener('pointerdown',outside)
  document.addEventListener('focusin',outside)
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside)}
 },[open])
 return <div className="actionMore" ref={root} onKeyDown={e=>{if(open&&e.key==='Escape'){e.preventDefault();e.stopPropagation();set(false);trigger.current?.focus()}}}>
 <button type="button" className="profileCommand" ref={trigger} title={label} aria-label={label} aria-expanded={open} onClick={()=>set(!open)}>更多</button>
 {open&&<div className="actionPopup" role="group" aria-label={label} onClick={e=>{if((e.target as HTMLElement).closest('button:not(:disabled)')){if(root.current?.contains(document.activeElement))trigger.current?.focus();set(false)}}}>{children}</div>}
 </div>
}
