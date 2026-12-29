// UI preferences are device-local. Never rewrite workspace data or translated DOM.
const atlasLocale=(()=>{
 const keys=['atlas.language','atlas.answerLanguage']
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}}
 const valid=(v,f)=>['zh-CN','en'].includes(v)?v:f
 let ui=valid(read(keys[0]),'system'),reply=valid(read(keys[1]),'auto')
 const locale=()=>ui==='system'?(/^zh/i.test(navigator.language)?'zh-CN':'en'):ui
 function apply(){
  document.documentElement.lang=locale()
  window.chrome?.webview?.postMessage?.(['ui-language',locale(),''])
  document.title=locale()==='en'?'Atlas · Research Explorer':'Atlas · 知域'
 }
 function set(key,v){
  if(key===0)ui=valid(v,'system')
  else reply=valid(v,'auto')
  apply()
  try{localStorage.setItem(keys[key],key?reply:ui)}catch{notify(t('语言偏好未能保存'))}
 }
 function t(value,language=locale()){
  if(language!=='en'||typeof value!=='string')return value
  const key=value.trim()
  return Object.hasOwn(atlasEnglish,key)?value.replace(key,()=>atlasEnglish[key]):value
 }
 function status(value){
  if(locale()!=='en'||!value)return value
  return value.split(' → ').map(line=>t(line)
   .replace(/^查阅 (\d+) 篇，其中含摘要 (\d+) 篇，AI 摘要 (\d+) 篇$/,'Reviewed $1 papers · $2 abstracts · $3 AI summaries')
   .replace(/^联网搜索 · (?:近 (\d+) 天 · )?(\d+) 条摘要或网页片段，未读取全文$/,(_,days,count)=>'Web search · '+(days?'Last '+days+' days · ':'')+count+' abstracts or excerpts · No full text')
   .replace(/^检索「(.*)」新增 (\d+) 篇$/,'Search “$1” · $2 new papers')
   .replace(/^主题检索新增 (\d+) 篇$/,'Topic search · $1 new papers')
   .replace(/^去重后候选 (\d+) 篇$/,'$1 unique candidates')
   .replace(/^已补充 (\d+) 篇摘要$/,'Fetched $1 abstracts')
   .replace(/^对照 (\d+) 篇本地文献$/,'Comparing $1 local papers')
   .replace(/^连接超时（(\d+) 秒），请检查网络、代理或模型响应时间$/,'Connection timed out ($1 s). Check network, proxy or model response time.')
  ).join(' → ')
 }
 function prompt(value){
  const lang=reply==='auto'?locale():reply
  return (lang==='en'?'Default response language: English. ':'默认用简体中文回答。')+
   'Follow explicit language requests in the current question. Keep JSON fields, enum values, citations, source quotes and identifiers unchanged.\n'+
   value.replace(/用中文(直接|自然|简洁)?回答/,'$1回答')
 }
 apply()
 return {t,set,locale,prompt,status,get ui(){return ui},get reply(){return reply}}
})()
