// Run after node scripts/build.mjs --dev. Uses only the offline sample library.
const {JSDOM}=require('jsdom')
const assert=require('node:assert/strict')
async function check(){
 const prefs=new Map()
 const dom=await JSDOM.fromFile('dist/demo.html',{
  runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,
  beforeParse(w){
   Object.defineProperty(w.navigator,'language',{value:'en-US'})
   Object.defineProperty(w,'localStorage',{value:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v),removeItem:k=>prefs.delete(k)}})
   w.structuredClone=structuredClone
   w.scrollTo=()=>{}
   w.HTMLElement.prototype.scrollIntoView=()=>{}
   w.HTMLElement.prototype.getAnimations=()=>[]
   w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
   w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))}
   w.ResizeObserver=class{observe(){} disconnect(){}}
   w.matchMedia=()=>({matches:false,addEventListener(){}})
   w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({},{get:()=>()=>({addColorStop(){}})})
  }
 })
 const w=dom.window,q=s=>w.document.querySelector(s)
 const wait=()=>new Promise(resolve=>setTimeout(resolve,60))
 const errors=[]
 w.addEventListener('error',e=>errors.push(e.message))
 try{
  for(let i=0;i<100&&!q('#tools');i++)await wait()


  const change=(id,value)=>{
   const el=q(id)
   el.value=value
   el.dispatchEvent(new w.Event('change',{bubbles:true}))
  }
  const before=w.eval('JSON.stringify([s.path,s.papers,s.personal])')
  assert.equal(q('html').lang,'en')
  assert.equal(q('#home').textContent,'Center')
  assert.match(q('#bar').textContent,/TodayExploreScholars & TeamsPapersImportSettings/)
  for(const [page,selector,expected] of [
   ['导入','.intakeTabs','Import papers'],['候选','.channelBar','Paper search'],
   ['今日','.pressHeader','Save and refresh'],['学者','.peopleNav','Academic network'],
   ['设置','.settingsNav','General']
  ]){
   w.eval('tab='+JSON.stringify(page)+';render()')
   await wait()
   assert.ok(q(selector),page)
   assert.ok(w.document.body.textContent.includes(expected),q(selector).textContent.slice(0,180))
  }
  // The demo normally substitutes an empty log panel. Exercise the desktop implementation in memory.
  w.eval(require('node:fs').readFileSync('dist/activity.js','utf8'))
  w.eval('render()')
  q('[data-settings-group="system"]').click()
  const records=Array.from({length:21},()=>({category:'文献',at:new Date().toISOString(),message:'收录为核心 · 研究方向 · 今日'}))
  records.push({category:'文献',at:new Date().toISOString(),message:'补全摘要 4 篇'})
  const snapshot=JSON.stringify({rows:records,limit:1000})
  prefs.set('atlas.activity.v1',snapshot)
  q('#activity').open=true
  await wait()
  change('#activityType','文献')
  w.eval('showActivity(1)')
  assert.match(q('#activityRows').textContent,/Added as core · 研究方向 · 今日/)
  assert.match(q('#activityRows').textContent,/Fetched 4 abstracts/)
  change('#activityLanguage','zh-CN')
  assert.match(q('#activityRows').textContent,/补全摘要 4 篇/)
  assert.equal(q('#activityRows').dataset.page,'1')
  assert.equal(q('#activityType').value,'文献')
  assert.equal(q('#activityRows b').textContent,'文献')
  change('#activityLanguage','en')
  assert.equal(q('#activityRows b').textContent,'Papers')
  assert.equal(prefs.get('atlas.activity.v1'),snapshot)
  q('[data-settings-group="general"]').click()
  assert.equal(q('#uiLanguage').value,'system')
  assert.equal(q('#replyLanguage').value,'auto')
  change('#replyLanguage','en')
  const input=q('[data-k=name]')
  input.value='研究者'
  input.dispatchEvent(new w.Event('input',{bubbles:true}))
  change('#uiLanguage','zh-CN')
  await wait()
  assert.equal(q('html').lang,'zh-CN')
  assert.match(q('#bar').textContent,/今日探索/)
  assert.equal(q('#replyLanguage').value,'en')
  assert.equal(q('[data-k=name]').value,'研究者')
  assert.equal(prefs.get('atlas.language'),'zh-CN')
  assert.equal(prefs.get('atlas.answerLanguage'),'en')
  assert.match(w.eval("atlasLocale.prompt('用中文回答当前问题。')"),/^Default response language: English/)
  change('#replyLanguage','auto')
  assert.match(w.eval("atlasLocale.prompt('question')"),/^默认用简体中文/)
  change('#uiLanguage','en')
  await wait()
  assert.equal(q('#uiLanguage').value,'en')
  assert.equal(q('#replyLanguage').value,'auto')
  assert.equal(q('[data-k=mode]').value,w.eval('s.mode'))
  assert.equal(w.eval('JSON.stringify([s.path,s.papers,s.personal])'),before)
  w.eval('s.step=0;render()')
  assert.match(w.document.body.textContent,/Start exploring/)
  assert.deepEqual(errors,[])
  console.log('PASS language switching, preferences, data, setup and main pages')
 }finally{w.close()}
}
check().catch(err=>{console.error(err);process.exitCode=1})
