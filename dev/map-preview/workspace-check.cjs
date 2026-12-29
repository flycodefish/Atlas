// Run after node scripts/build.mjs --dev. Uses only the offline sample library.
const {JSDOM}=require('jsdom')
const assert=require('node:assert/strict')
async function check(){
 const dom=await JSDOM.fromFile('dist/demo.html',{
  runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,
  beforeParse(w){
   Object.defineProperty(w.navigator,'language',{value:'zh-CN'})
   Object.defineProperty(w,'localStorage',{value:{getItem:()=>null,setItem(){},removeItem(){}}})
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
  assert.equal(q('#home').textContent,'居中')
  w.eval("showPaper(s.papers[0])")
  assert.ok(q('#pPrev').hidden&&q('#pNext').hidden)
  q('#pClose').click()
  for(const [page,selector] of Object.entries({'导入':'.intakeTabs','候选':'.channelBar','今日':'.pressHeader','设置':'.settingsNav','学者':'.profileHead'})){
   w.eval('tab='+JSON.stringify(page)+';render()')
   await wait()
   assert.ok(q(selector),page)
   if(page==='导入'){
    for(const button of w.document.querySelectorAll('.intakeTabs [aria-pressed]')){
     button.click()
     await wait()
     assert.equal(button.getAttribute('aria-pressed'),'true')
    }
   }
   if(page==='设置'){
    q('[data-settings-group="system"]').click()
    assert.ok(!q('[data-settings-panel="system"]').hidden)
   }
  }
  assert.equal(q('.profileHead .actionMore button').textContent,'更多')
  const effects=[]
  w.Element.prototype.animate=function(frames,options){effects.push({el:this,options});return {cancel(){}}}
  w.document.documentElement.classList.remove('still')
  for(const [tab,bar,content] of [['导入','.intakeTabs','fieldset'],['今日','.newsDesk .channelBar','.pressGrid'],['设置','.settingsNav','[data-settings-panel]']]){
   w.eval('tab='+JSON.stringify(tab)+';render()')
   await wait()
   const start=effects.length
   q(bar+' button[aria-pressed="false"]').click()
   await wait()
   assert.ok(effects.slice(start).some(e=>e.el.matches(content)),tab+' transition')
  }
  w.eval("tab='学者';render()")
  await wait()
  const selectTeam=q('.peopleNav button:nth-of-type(2)')
  selectTeam.click()
  await wait()
  assert.equal(selectTeam.getAttribute('aria-pressed'),'true')
  assert.ok(effects.some(e=>e.el.matches('.labs')))
  w.document.documentElement.classList.add('still')
  const count=effects.length
  q('.peopleNav button').click()
  await wait()
  assert.equal(effects.length,count)
  for(const max of [true,false]){
   w.atlasMaximized=max
   w.dispatchEvent(new w.Event('atlas-window-state'))
   assert.equal(q('.sys button:nth-child(2)').title,max?'还原':'最大化')
  }
  const host=w.document.createElement('div')
  w.document.body.append(host)
  w.ReactDOM.render(w.React.createElement(w.IntakePager,{current:4,total:12,change:i=>{host.dataset.page=i}}),host)
  assert.equal(host.querySelector('[aria-current]').textContent,'5')
  host.querySelector('[aria-label="第 6 页"]').click()
  assert.equal(host.dataset.page,'5')
  const jump=host.querySelector('select')
  jump.value='12'
  jump.dispatchEvent(new w.Event('change',{bubbles:true}))
  assert.equal(host.dataset.page,'11')
  w.ReactDOM.unmountComponentAtNode(host)
  assert.deepEqual(errors,[])
  console.log('PASS offline page navigation and paper controls')
 }finally{w.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
