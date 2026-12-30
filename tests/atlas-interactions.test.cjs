const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const ctx={structuredClone,crypto}
vm.runInNewContext(fs.readFileSync('src/library.js','utf8'),ctx)
const a={title:'Attention Is All You Need',zoteroKey:'ABCD1234',tags:['classic'],doi:'10.1234/example'}
const b={title:'Another unique paper title',zoteroKey:'EFGH5678',tags:['read']}
test('Zotero selection accepts multiple citations, item links and rejects ambiguous titles',()=>{
 const pick=(text,rows=[a,b])=>ctx.zoteroSelection(rows,text)
 assert.equal(pick('Zotero, Attention is all you need. 2017.\nAnother unique paper title').rows.length,2)
 assert.equal(pick('zotero://select/library/items/ABCD1234').rows[0],a)
 assert.equal(pick(a.title,[a,{...a}]).rows.length,0)
 assert.equal(pick('unrelated').rows.length,0)
})
test('tag edits are scoped, merging and deleting preserve existing paper records',()=>{
 const state={papers:[a],intake:[{paper:b}]}
 const one=ctx.changePaperTag(state,'','read',a)
 assert.equal(one.papers[0].tags.length,2)
 assert.equal(a.tags.length,1)
 const merged=ctx.changePaperTag(one,'classic','read')
 assert.equal(merged.papers[0].tags.length,1)
 const clean=ctx.changePaperTag(merged,'read','')
 assert.equal(clean.intake[0].paper.tags.length,0)
 assert.equal(clean.papers[0].doi,a.doi)
})
test('copying a branch keeps the source and does not duplicate papers',()=>{
 const from=['R','B'],to=[...from,'A']
 const s={path:['R'],folders:[from,['R','A','X']],topics:[],papers:[]}
 const next=ctx.editMap(s,{kind:'add',from,to,branch:[['A'],['A','X']]})
 assert.ok(next.folders.some(p=>p.join('/')==='R/B/A/X'))
 assert.equal(s.folders.length,2)
 assert.equal(next.papers.length,0)
})

const {JSDOM}=require('jsdom')
const ts=require('typescript')

const path=require('path')
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')
function setup(){
 const dom=new JSDOM('<!doctype html><main></main>',{runScripts:'outside-only',url:'https://atlas.test',pretendToBeVisual:true})
 const w=dom.window
 w.atlasLocale=require('./helpers/zh-locale.cjs')
 for(const name of ['react/umd/react.production.min.js','react-dom/umd/react-dom.production.min.js','marked/marked.min.js','dompurify/dist/purify.min.js','katex/dist/katex.min.js'])w.eval(read('node_modules/'+name))
 for(const name of ['assistant','memory','agent'])w.eval(read('src/'+name+'.js')+(name==='assistant'?';window.assistantChecks=assistantChecks':''))
 w.eval(ts.transpile(read('src/Assistant.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020})+';window.rooms=assistantRooms')
 return w
}

test('Zotero drop preselects the branch, Enter adds tags without accepting the paper',async()=>{
 const w=setup(),doc=w.document
 try{
  const path=['Root','Network']
  Object.assign(w,{s:{path,folders:[path],topics:[],papers:[],blocked:[],enabled:false},chrome:{webview:{}},under:()=>true,structuredClone,send:async op=>{assert.equal(op,'intake-zotero');return JSON.stringify([a,b])}})
  w.eval(read('src/detail.js')+'\n'+read('src/library.js')+'\n'+ts.transpile(read('src/Library.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020})+';mapDrop={text:"zotero://select/library/items/ABCD1234",entries:[],list:[],path:s.path}')
  w.persistLibrary=async next=>Object.assign(w.s,next)
  const wait=()=>new Promise(r=>setTimeout(r,35))
  w.ReactDOM.render(w.React.createElement(w.Library),doc.querySelector('main'))
  await wait()
  assert.equal(w.s.intake?.length,1,doc.querySelector('output').textContent)
  assert.equal(w.s.intake[0].draft.paths[0].join('/'),'Root/Network')
  doc.querySelectorAll('.intakeTabs button')[1].click()
  const tags=doc.querySelector('.quickTags')
  assert.equal(tags.querySelector('summary').textContent,'添加标签')
  tags.querySelector('summary').click()
  assert.ok(tags.open)
  assert.ok(tags.querySelector('input'))
  doc.querySelector('.intakeRow').click();await wait()
  const input=doc.querySelector('.tagInput input')
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,'FedAvg')
  input.dispatchEvent(new w.Event('input',{bubbles:true}))
  input.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))
  await wait()
  assert.equal(w.s.intake[0].paper.tags.join(','),'classic,FedAvg')
  assert.equal(w.s.papers.length,0)
 }finally{w.close()}
})

test('map keys select the correct parent and never delete directly',()=>{
 const w=setup(),doc=w.document
 try{
  const el=doc.querySelector('main'),b=doc.createElement('button')
  const path=['Root','Network']
  b.dataset.mapPath=JSON.stringify(path);el.append(b)
  const g={lens:'field',nodes:new Map([[1,{b,show:true}]])}
  const calls=[]
  w.openMapEditor=(_,p,drop,nested,mode)=>calls.push([p.join('/'),mode])
  w.eval(read('src/tree.js'))
  w.s={step:5,path}
  w.bindMapKeys(el,g,new w.AbortController())
  const drawer=doc.createElement('div');drawer.id='drawer';drawer.className='open';doc.body.append(drawer)
  b.focus()
  b.onkeydown=e=>e.stopPropagation()
  const press=(target,key)=>target.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}))
  for(const key of ['Tab','Enter','F2','Delete'])assert.equal(press(doc.activeElement,key),false)
  const input=doc.createElement('input');drawer.append(input)
  assert.equal(press(input,'Enter'),true)
  assert.equal(press(input,'Tab'),true)
  assert.deepEqual(calls,[['Root/Network','add'],['Root','add'],['Root/Network','rename'],['Root/Network','delete']])
 }finally{w.close()}
})

test('old review records migrate once, watch results require opt-in and an edited destination replaces the suggestion',async()=>{
 const w=setup()
 try{
  const path=['Root','Old'],other=['Root','Chosen']
  const old={...a,rank:'候选',paths:[path],authors:['Alice'],source:'OpenAlex',abstract:'original',uid:'old'}
  const watched={...b,rank:'候选',paths:[path],authors:[],watchOnly:true}
  Object.assign(w,{s:{path:['Root'],folders:[other],topics:[],papers:[old,watched],blocked:[]},structuredClone})
  w.eval(read('src/detail.js')+'\n'+read('src/library.js'))
  w.persistLibrary=async next=>Object.assign(w.s,next)
  w.migrateReview(w.s);w.migrateReview(w.s)
  assert.equal(w.s.intake.length,1)
  const q=w.s.intake[0]
  assert.equal(q.source,'OpenAlex')
  assert.equal(q.paper.abstract,'original')
  assert.equal(w.queueDiscovery(w.s,a,'search',[path]),'known')
  q.importance='核心'
  await w.confirmIntake(q.id,{paths:[other],method:[],problem:[]},'')
  assert.equal(w.s.papers[0].rank,'核心')
  assert.equal(w.s.papers[0].paths.length,1)
  assert.equal(w.s.papers[0].paths[0][1],'Chosen')
  assert.equal(w.s.intake.length,0)
  assert.equal(w.queueDiscovery(w.s,watched,'watch',[path]),'added')
  w.discardIntake(w.s,w.s.intake[0].id,false)
  w.migrateReview(w.s)
  assert.equal(w.s.intake.length,0)
  assert.equal(w.queueDiscovery(w.s,watched,'watch',[path]),'added')
  w.discardIntake(w.s,w.s.intake[0].id,true)
  assert.equal(w.queueDiscovery(w.s,watched,'watch',[path]),'blocked')
 }finally{w.close()}
})
test('unified literature navigation has five tabs, no review queue, no direct acceptance',async()=>{
 const w=setup(),doc=w.document
 try{
  Object.assign(w,{s:{path:['Root'],folders:[],topics:[],papers:[],blocked:[]},literatureTab:'文献检索',structuredClone,send:async()=>'',notify:()=>{},under:()=>true,newsPage:(rows)=>({rows,total:1,page:1}),filterLiterature:rows=>rows,ieeeSource:'IEEE',ieeeVenues:{},paperSources:['OpenAlex','Crossref','arXiv','IEEE','Scholar'],queries:new Map(),scholarSource:'Scholar',paperStatus:()=>'',newsLink:()=>false})
  w.eval(read('src/detail.js')+'\n'+read('src/library.js')+'\n'+ts.transpile(read('src/Library.tsx')+'\n'+read('src/Literature.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020})+';litSession.rows=[{title:"Test article",authors:[],source:"Crossref"}];litSession.done=true')
  w.persistLibrary=async next=>Object.assign(w.s,next)
  w.ReactDOM.render(w.React.createElement(w.Library,{unified:true}),doc.querySelector('main'))
  assert.equal(doc.querySelectorAll('.intakeTabs [aria-pressed]').length,5)
  assert.doesNotMatch(doc.body.textContent,/待审核|直接收录/)
  assert.equal(doc.querySelector('.modePanel'),null)
  doc.querySelector('.modeToggle').click()
  assert.equal(doc.querySelectorAll('.modePanel [aria-pressed]').length,3)
  assert.equal(doc.querySelector('.sourceChoices'),null)
  doc.querySelector('.sourceToggle').click()
  assert.equal(doc.querySelectorAll('.sourceChoices input:checked').length,6)
  doc.querySelectorAll('.sourceChoices input')[1].click()
  assert.equal(doc.querySelectorAll('.sourceChoices input:checked').length,4)
  doc.querySelector('.modeToggle').click()
  const add=[...doc.querySelectorAll('button')].find(b=>b.textContent==='加入待处理')
  assert.ok(add);add.click()
  await new Promise(resolve=>setTimeout(resolve,30))
  assert.equal(w.s.intake.length,1)
  assert.equal(w.s.papers.length,0)
  assert.match(doc.querySelector('.intakeTabs').textContent,/待处理 · 1/)
 }finally{w.close()}
})

test('Cosmos toggles icons, local controls, reset and classic themes',()=>{
 const w=setup(),d=w.document
 try{
  d.body.insertAdjacentHTML('afterbegin','<div id="bar"></div>')
  Object.assign(w,{palettes:['deep','paper','stellar','valley','water','wind'].map(n=>JSON.parse(read('themes/'+n+'.json'))),s:{step:5},tab:'设置',brand:'',watchRows:()=>[],teamUnread:()=>0,save:async()=>{},wakeSky:()=>{},TraySetting:()=>null,MemorySettings:()=>null,GithubSyncPanel:()=>null,exportSpace:()=>{},chooseSpace:()=>{},undoSpace:()=>{}})
  w.eval(ts.transpile(read('src/Shell.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020})+';applyTheme();ReactDOM.render(React.createElement(Appearance),document.querySelector("main"))')
  const buttons=d.querySelectorAll('.swatches button')
  assert.equal(buttons.length,6)
  assert.equal(d.documentElement.dataset.theme,'paper')
  w.palettes[4].story=w.palettes[5].story=true
  for(const [i,id] of [[4,'bubble'],[5,'voyage']]){
   w.palettes[i].wallpaper=id+'-default.webp'
   buttons[i].click()
   assert.equal(d.documentElement.dataset.theme,id)
   assert.ok(d.documentElement.style.getPropertyValue('--space-image').includes(id+'-default.webp'))
   const slider=d.querySelector('.backingTransparency')
   assert.equal(slider.value,'45')
   Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(slider,i===4?'100':'0')
   slider.dispatchEvent(new w.Event('input',{bubbles:true}))
   assert.equal(d.documentElement.style.getPropertyValue('--map-backing'),i===4?'0%':'100%')
   assert.ok(d.documentElement.classList.contains('oceanBuddy'))
   const choice=d.querySelector('.storyChoice')
   choice.value='story';choice.dispatchEvent(new w.Event('change',{bubbles:true}))
   assert.ok(d.documentElement.style.getPropertyValue('--space-image').includes(id+'-story.png'))
   const gulls=d.querySelector('.gullToggle')
   assert.equal(!!gulls,id==='voyage')
   if(gulls){
    gulls.click()
    assert.ok(d.querySelector('.buddyToggle').checked)
    assert.equal(JSON.parse(w.localStorage.getItem('atlas.voyage.options')).gulls,false)
    gulls.click()
   }
   d.querySelector('.buddyToggle').click()
   if(gulls)assert.ok(gulls.checked)
   assert.equal(JSON.parse(w.localStorage.getItem('atlas.'+id+'.options')).buddy,false)
  }
  buttons[4].click()
  assert.equal(d.querySelector('.backingTransparency').value,'100')
  assert.equal(d.querySelector('.storyChoice').value,'story')
  assert.ok(!d.querySelector('.buddyToggle').checked)
  d.querySelector('.spaceSettings button').click()
  assert.ok(d.querySelector('.buddyToggle').checked)
  buttons[2].click()
  assert.equal(d.documentElement.dataset.theme,'cosmos')
  const icon=()=>d.querySelector('.pages svg path').getAttribute('d')
  const star=icon()
  const toggle=d.querySelectorAll('.spaceSettings input[type=checkbox]')[1]
  toggle.click()
  assert.equal(JSON.parse(w.localStorage.getItem('atlas.cosmos.options')).eco,true)
  buttons[3].click()
  assert.equal(d.documentElement.dataset.theme,'shanhai')
  assert.notEqual(icon(),star)
  assert.match(d.documentElement.style.getPropertyValue('--space-image'),/shanhai.png/)
  assert.ok(!d.querySelector('.spaceSettings input[type=range]').disabled)
  d.querySelector('.spaceSettings button').click()
  assert.equal(JSON.parse(w.localStorage.getItem('atlas.shanhai.options')).eco,false)
  buttons[1].click()
  assert.equal(d.documentElement.dataset.theme,'paper')
  assert.notEqual(icon(),star)
  assert.equal(d.querySelector('.spaceSettings'),null)
  buttons[2].click()
  assert.ok(d.querySelector('.spaceSettings input[type=range]').disabled)
  d.querySelector('.spaceSettings button').click()
  assert.ok(!d.querySelector('.spaceSettings input[type=range]').disabled)
  buttons[0].click()
  assert.equal(d.documentElement.dataset.theme,'deep')
 }finally{w.close()}
})
