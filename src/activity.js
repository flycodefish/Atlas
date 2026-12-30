const activityKey='atlas.activity.v1'
const activityCategories=['地图','文献','学者与团队','研究记录','新闻','AI','设置','系统']
function readActivity(){
 const data=JSON.parse(localStorage.getItem(activityKey)||'null')
 return data||{limit:1000,rows:[]}
}
function storeActivity(data){
 data.rows.length=Math.min(data.rows.length,data.limit)
 localStorage.setItem(activityKey,JSON.stringify(data))
}
function recordActivity(category,message){
 try{
  const data=readActivity()
  data.rows.unshift({at:new Date().toISOString(),category,message:message.slice(0,200)})
  storeActivity(data)
 }catch{console.warn('软件日志写入失败')}
}
function migrateActivity(state){
 const history=state.researchUpdates?.rows
 if(history?.length){
  try{
   const data=readActivity()
   if(!data.archivedChanges){
    const titles=new Map(state.papers.map(p=>[p._id,p.title]))
    for(const row of history){
     if(!Number.isFinite(row.at))continue
     data.rows.push({at:new Date(row.at).toISOString(),category:'研究记录',message:('历史研究变化 · '+(titles.get(row.paper)||row.paper)+' · '+(row.ai?.text||row.status)).slice(0,200)})
    }
    data.rows.sort((a,b)=>b.at.localeCompare(a.at))
    data.archivedChanges=true
    storeActivity(data)
   }
  }catch{console.warn('旧日志暂未迁移')}
 }
 if(!Array.isArray(state.mapLog))return
 try{
  const data=readActivity()
  if(!data.migrated){
   for(const row of state.mapLog)data.rows.push({at:row.at,category:'地图',message:'重命名 · '+row.from.at(-1)+' → '+row.to.at(-1)})
   data.rows.sort((a,b)=>b.at.localeCompare(a.at))
   data.migrated=true
   storeActivity(data)
  }
  delete state.mapLog
 }catch{console.warn('旧日志暂未迁移')}
}
const activityLanguageKey='atlas.activity.language'
function activityMessage(message,language){
 if(language!=='en')return message
 const [action,...details]=message.split(' · ')
 const suffix=details.join(' · ')
 const tr=value=>atlasLocale.t(value,language)
 // Only translate known event templates. Paper titles and topic names are opaque.
 const templates=[
  [/^日志保留上限改为 (\d+) 条$/,'Log limit set to $1 entries'],
  [/^智能检索补充摘要 (\d+) 篇$/,'Smart search fetched $1 abstracts'],
  [/^检索新增候选 (\d+) 篇$/,'Added $1 search candidates'],
  [/^导入 (\d+) 条书目$/,'Imported $1 references'],
  [/^补全摘要 (\d+) 篇$/,'Fetched $1 abstracts'],
  [/^公开原摘要 (\d+) 篇 · AI 摘要 (\d+) 篇$/,'Public abstracts: $1 · AI summaries: $2'],
  [/^批量整理 · (\d+) 项$/,'Organized $1 items']
 ]
 for(const [pattern,format] of templates)if(pattern.test(message))return message.replace(pattern,format)
 const label=action.replace(/^导入 (\d+) 条书目$/,'Imported $1 references')
 if(!details.length)return tr(label)
 return tr(label)+' · '+(action==='建议审核'?tr(suffix):suffix)
}
function activityPanel(){
 return '<details id="activity"><summary>软件日志</summary><div class="activityControls"><label>日志语言<select id="activityLanguage"><option value="auto">跟随界面</option><option value="zh-CN">简体中文</option><option value="en">English</option></select></label><label>操作类别<select id="activityType"><option value="">全部类别</option>'+activityCategories.map(c=>'<option value="'+c+'">'+atlasLocale.t(c)+'</option>').join('')+'</select></label><label>保留条数（1–10000）<input id="activityLimit" type="number" min="1" max="10000"></label>'+btn('保存上限',saveActivityLimit)+'</div><small>仅保存在本机。调低上限会删除最早的记录。</small><p id="activityStatus" role="status"></p><div id="activityRows"></div>'+'<div id="activityPager"></div>'+'</details>'
}
function bindActivity(){
 const panel=$('#activity')
 if(!panel)return
 const language=$('#activityLanguage')
 const saved=localStorage.getItem(activityLanguageKey)
 language.value=['en','zh-CN'].includes(saved)?saved:'auto'
 language.onchange=()=>{
  showActivity(0,false,true)
  try{localStorage.setItem(activityLanguageKey,language.value)}catch{notify('语言偏好未能保存')}
 }
 panel.ontoggle=()=>{if(panel.open)showActivity(0,true)}
 $('#activityType').onchange=()=>showActivity()
}
function saveActivityLimit(){
 const limit=$('#activityLimit').valueAsNumber
 if(!Number.isInteger(limit)||limit<1||limit>10000){$('#activityStatus').textContent='请输入 1 到 10000 之间的整数';return}
 try{
  const data=readActivity()
  data.limit=limit
  data.rows.unshift({at:new Date().toISOString(),category:'设置',message:'日志保留上限改为 '+limit+' 条'})
  storeActivity(data)
  showActivity(0,true)
 }catch{$('#activityStatus').textContent='保存失败，请检查本机存储空间'}
}
function showActivity(delta=0,init=false,keepPage=false){
 const list=$('#activityRows'),type=$('#activityType').value
 try{
  const data=readActivity(),rows=data.rows.filter(r=>!type||r.category===type)
  if(init)$('#activityLimit').value=data.limit
  const pages=Math.max(1,Math.ceil(rows.length/20))
  const page=delta||keepPage?Math.max(0,Math.min(pages-1,Number(list.dataset.page)+delta)):0
  list.dataset.page=page
  ReactDOM.render(React.createElement(WorkspacePager,{label:'软件日志分页',page:page+1,total:pages,turn:n=>showActivity(n-page-1)}),$('#activityPager'))
  $('#activityStatus').textContent='已保留 '+data.rows.length+' / '+data.limit+' 条 · 当前分类 '+rows.length+' 条 · 第 '+(page+1)+' / '+pages+' 页'
  const selected=$('#activityLanguage').value
  const language=selected==='auto'?atlasLocale.locale():selected
  list.innerHTML=rows.slice(page*20,page*20+20).map(r=>'<div><small>'+esc(new Date(r.at).toLocaleString(language))+'</small><b>'+esc(atlasLocale.t(r.category,language))+'</b><span>'+esc(activityMessage(r.message,language))+'</span></div>').join('')||'暂无记录'
  list.scrollTop=0
 }catch{$('#activityStatus').textContent='暂时无法读取本机日志'}
}
