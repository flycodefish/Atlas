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
function activityPanel(){
 return '<details id="activity"><summary>软件日志</summary><div class="activityControls"><label>操作类别<select id="activityType"><option value="">全部类别</option>'+activityCategories.map(c=>'<option>'+c+'</option>').join('')+'</select></label><label>保留条数（1–10000）<input id="activityLimit" type="number" min="1" max="10000"></label>'+btn('保存上限',saveActivityLimit)+'</div><small>仅保存在本机。调低上限会删除最早的记录。</small><p id="activityStatus" role="status"></p><div id="activityRows"></div>'+btn('上一页',()=>showActivity(-1))+btn('下一页',()=>showActivity(1))+'</details>'
}
function bindActivity(){
 const panel=$('#activity')
 if(!panel)return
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
function showActivity(delta=0,init=false){
 const list=$('#activityRows'),type=$('#activityType').value
 try{
  const data=readActivity(),rows=data.rows.filter(r=>!type||r.category===type)
  if(init)$('#activityLimit').value=data.limit
  const pages=Math.max(1,Math.ceil(rows.length/20))
  const page=delta?Math.max(0,Math.min(pages-1,Number(list.dataset.page)+delta)):0
  list.dataset.page=page
  list.nextElementSibling.disabled=!page
  list.nextElementSibling.nextElementSibling.disabled=page===pages-1
  $('#activityStatus').textContent='已保留 '+data.rows.length+' / '+data.limit+' 条 · 当前分类 '+rows.length+' 条 · 第 '+(page+1)+' / '+pages+' 页'
  list.innerHTML=rows.slice(page*20,page*20+20).map(r=>'<div><small>'+esc(new Date(r.at).toLocaleString())+'</small><b>'+esc(r.category)+'</b><span>'+esc(r.message)+'</span></div>').join('')||'暂无记录'
  list.scrollTop=0
 }catch{$('#activityStatus').textContent='暂时无法读取本机日志'}
}
