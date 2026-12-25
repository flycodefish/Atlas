const installed=typeof window==='undefined'?null:(window as any).atlasVersion
let release:any={},checking=false,releaseTimer=0,releaseText=''
function paintRelease(){
 window.dispatchEvent(new Event('atlas-release'))
}
async function checkRelease(manual=false){
 if(!installed||checking||release.retryAt>Date.now())return
 checking=true;releaseText='正在检查…';paintRelease()
 try{
  release=JSON.parse(await send('release'))
  if(release.retryAt){
   const at=release.retryAt
   releaseText='GitHub 请求已达上限，将于 '+new Date(at).toLocaleTimeString()+' 自动重试'
   window.setTimeout(()=>{if(release.retryAt===at)checkRelease()},Math.max(0,at-Date.now())+100)
   return
  }
  if(release.missing){releaseText='未找到公开的正式发布版本';return}
  releaseText=release.version?'发现新版本 v'+release.version:'暂无更新'
  if(release.version&&!manual&&localStorage.getItem('atlas.later')!==release.version){
   let target=document.getElementById('releaseNotice')
   if(!target){target=document.createElement('aside');target.id='releaseNotice';document.body.append(target)}
   ReactDOM.render(<ReleasePanel notice/>,target)
  }
 }catch(e){release={};releaseText=e instanceof Error?e.message:'检查失败，请稍后重试'}
 finally{checking=false;paintRelease()}
}
function startReleaseChecks(){
 if(!installed||releaseTimer)return
 window.setTimeout(()=>checkRelease(),4500)
 releaseTimer=window.setInterval(()=>checkRelease(),6*3600000)
}
function ReleasePanel({notice=false}={}) {
 const [,refresh]=React.useReducer((x:number)=>x+1,0)
 React.useEffect(()=>{const fn=()=>refresh();window.addEventListener('atlas-release',fn);return ()=>window.removeEventListener('atlas-release',fn)},[])
 if(!installed||notice&&!release.version)return null
 async function update(){
  if(checking||pendingWrite||gitSyncRunning){notify('请等待当前操作完成');return}
  checking=true;releaseText='正在下载并校验，完成后自动重启…';paintRelease()
  try{const result=JSON.parse(await send('release',release.version));if(result.retryAt){release=result;releaseText='GitHub 请求已达上限，请于 '+new Date(result.retryAt).toLocaleTimeString()+' 后重新检查';window.setTimeout(()=>{if(release===result){release={};releaseText='可以重新检查更新';paintRelease()}},Math.max(0,result.retryAt-Date.now())+100);return}release={};releaseText='版本已变化，请重新检查'}
  catch(e){releaseText='更新失败 · '+String(e)}
  finally{checking=false;paintRelease()}
 }
 function later(){
  localStorage.setItem('atlas.later',release.version)
  const el=document.getElementById('releaseNotice')
  if(el){ReactDOM.unmountComponentAtNode(el);el.remove()}
 }
 return <section className="releasePanel">
 <h2>软件更新 · v{installed}</h2><p role="status">{releaseText}</p>
 {release.version&&release.notes&&<details><summary>更新说明</summary><p>{release.notes}</p></details>}
 <div className="row">
 {release.version&&<button className="primary" disabled={checking} onClick={update}>更新并重启</button>}
 {notice?<button disabled={checking} onClick={later}>稍后</button>:<button disabled={checking||release.retryAt>Date.now()} onClick={()=>checkRelease(true)}>检查更新</button>}
 </div></section>
}
