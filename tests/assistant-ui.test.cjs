
const test=require('node:test')
const assert=require('node:assert/strict')
const {JSDOM}=require('jsdom')
const ts=require('typescript')
const fs=require('fs')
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
test('Markdown, tables, fenced code, TeX and untrusted HTML',()=>{
 const w=setup()
 try{
  const box=w.document.createElement('div')
  box.innerHTML=w.assistantMarkup('**bold** $x_i$\n\n|a|b|\n|---|---|\n|1|2|\n\n~~~js\n$x$\n~~~\n\n$$y^2$$\n\n<script>alert(1)</script>\n\n![x](https://example.org/bad)')
  assert.equal(box.querySelector('strong').textContent,'bold')
  assert.equal(box.querySelectorAll('td').length,2)
  assert.equal(box.querySelector('pre code').textContent.trim(),'$x$')
  assert.equal(box.querySelectorAll('.katex').length,2)
  assert.equal(box.querySelectorAll('img,script,iframe').length,0)
 }finally{w.close()}
})
test('assistant abort drops late chunks and sends a targeted cancellation',async()=>{
 const w=setup(),out=[]
 try{
  w.chrome={webview:{addEventListener(){},postMessage:m=>out.push(m)}}
  w.eval(read('src/app.js').split('const $=')[0])
  const controller=new w.AbortController()
  const promise=w.send('model-stream','payload',()=>{},controller.signal)
  controller.abort()
  await assert.rejects(promise,/已停止/)
  assert.deepEqual(Array.from(out[1]).slice(0,2),['model-cancel',out[0][2]])
 }finally{w.close()}
})

test('regeneration retains the current draft and replaces only on success',async()=>{
 const w=setup(),doc=w.document
 const wait=async fn=>{for(let i=0;i<80;i++){if(fn())return;await new Promise(r=>setTimeout(r,10))}assert.fail('UI timeout: '+doc.querySelector('output')?.textContent)}
 const button=label=>[...doc.querySelectorAll('button')].find(b=>b.textContent===label)
 try{
  w.eval(read('src/library.js'))
  Object.assign(w,{s:{path:['scope'],topics:[],papers:[],enabled:true,model:'test',bound:'test'},tab:'探索',useMemories:()=>({enabled:false}),
   endpoint:()=> 'test',workId:()=>'',coverage:()=>({complete:0,pending:[]}),indexedDB:new (require('fake-indexeddb').IDBFactory)()})
  w.ReactDOM.render(w.React.createElement(w.Assistant,{nested:true}),doc.querySelector('main'))
  await wait(()=>!doc.querySelector('textarea').disabled)
  const room=[...w.rooms.values()][0].list[0]
  room.turns.push({question:'只用模型知识解释测试',route:'general',items:[{text:'old reply',refs:[]}]})
  room.refresh()
  const reuse=()=>[...doc.querySelectorAll('.turnActions button')].find(b=>b.textContent==='编辑问题')
  assert.equal(doc.querySelector('.sendScope').open,false)
  assert.equal(doc.body.textContent.includes('一键测试'),false)
  w.atlasDev=true
  room.refresh()
  assert.equal(doc.body.textContent.includes('一键测试'),true)
  assert.equal(doc.body.textContent.includes('Atlas-Chat-Logs'),false)
  reuse().click()
  assert.equal(room.draft,room.turns[0].question)
  assert.equal(doc.activeElement,doc.querySelector('textarea'))
  assert.equal(reuse().disabled,true)
  room.draft='keep draft'
  room.refresh()
  w.chat=async()=>{throw new w.Error('offline')}
  button('重新生成').click()
  await wait(()=>room.error==='offline')
  assert.equal(room.turns[0].items[0].text,'old reply')
  w.chat=async()=>JSON.stringify({items:[{text:'new reply'}]})
  button('重新生成').click()
  await wait(()=>room.turns[0].items[0].text==='new reply')
  assert.equal(room.turns.length,1)
  assert.equal(room.draft,'keep draft')
  button('管理').click()
  doc.querySelector('[name=title]').value='renamed'
  button('保存名称').click()
  assert.equal(room.name,'renamed')
 }finally{w.ReactDOM.unmountComponentAtNode(doc.querySelector('main'));w.close()}
})

for(const full of [false,true])test('intake recommendations require selection, local excerpts '+full,async()=>{
 const w=setup(),doc=w.document
 try{
  let prompt=''
  const paper={title:'Sample',authors:[],abstract:'We design a topology.'}
  Object.assign(w,{s:{path:['R'],topics:[],folders:[['R','Network']],papers:[],intake:[{id:'p',paper,draft:{paths:[],problem:[],method:[]}}],enabled:true,bound:'test'},
   under:()=>true,structuredClone,endpoint:()=> 'test',readPaperSections:async()=>full?[{text:'body evidence',source:'PDF'}]:[],
   chat:async text=>{prompt=text;return JSON.stringify({paths:[1],reason:'Network method',method:['Grouping']})}})
  w.eval(read('src/detail.js')+'\n'+read('src/library.js')+'\n'+ts.transpile(read('src/Library.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}))
  w.persistLibrary=async next=>Object.assign(w.s,next)
  w.ReactDOM.render(w.React.createElement(w.Library),doc.querySelector('main'))
  const wait=()=>new Promise(r=>setTimeout(r,35))
  doc.querySelector('.intakeRow').click();await wait()
  doc.querySelector('.imSuggest button').click();await wait()
  assert.equal(prompt.includes('body evidence'),full)
  assert.match(doc.body.textContent,/Network method/)
  assert.equal(w.s.papers.length,0)
  assert.equal(w.s.intake[0].draft.paths.length,0)
  doc.querySelectorAll('.imSuggest button')[1].click();await wait()
  assert.equal(w.s.intake[0].draft.paths[0][1],'Network')
  assert.equal(w.s.papers.length,0)
 }finally{w.ReactDOM.unmountComponentAtNode(doc.querySelector('main'));w.close()}
})
test('branch panel defaults to subtree, lets user move across branches and keeps drafts separate',()=>{
 const w=setup(),doc=w.document
 try{
  const root=['R'],a=['R','A'],b=['R','B']
  w.s={path:a,topics:[a,b],papers:[{title:'Demo',_id:'p',uid:'p',rank:'相关',paths:[a],authors:[]}]}
  const before=JSON.stringify(w.s)
  w.under=(x,y)=>y.every((v,i)=>x[i]===v)
  w.structuredClone=structuredClone
  w.eval(read('src/detail.js')+'\n'+read('src/library.js')+'\n'+ts.transpile(read('src/MapEditor.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}))
  const dialog=doc.querySelector('main')
  w.ReactDOM.render(w.React.createElement(w.MapEditor,{g:{},path:a,dialog}),dialog)
  const click=t=>[...dialog.querySelectorAll('button')].find(b=>b.textContent.includes(t)).click()
  click('研究地图整理')
  const select=(k,v)=>{const el=doc.querySelector('[aria-label="'+k+'"]');el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}))}
  assert.equal(doc.querySelector('[aria-label="整理范围"]').value,'branch')
  select('分支论文','0');select('全图目标方向',JSON.stringify(b));click('加入草稿')
  assert.match(dialog.textContent,/已加入草稿/)
  select('整理范围','all')
  assert.equal(doc.querySelector('[aria-label="分支论文"]'),null)
  select('整理范围','branch')
  assert.match(dialog.textContent,/手动调整/)
  assert.equal(JSON.stringify(w.s),before)
 }finally{w.close()}
})
test('map organizer opens from map management and previews without saving',()=>{
 const w=setup()
 try{
  const root=['R'],path=['R','自动分类/边缘计算']
  w.s={path:root,topics:[path],papers:[{title:'Demo',uid:'p',paths:[path]}]}
  const before=JSON.stringify(w.s)
  w.under=(a,b)=>b.every((x,i)=>a[i]===x)
  w.structuredClone=structuredClone
  w.eval(read('src/detail.js')+'\n'+read('src/library.js')+'\n'+ts.transpile(read('src/MapEditor.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}))
  const dialog=w.document.querySelector('main')
  w.ReactDOM.render(w.React.createElement(w.MapEditor,{g:{},path:root,dialog}),dialog)
  const click=text=>[...dialog.querySelectorAll('button')].find(b=>b.textContent.includes(text)).click()
  click('研究地图整理')
  assert.match(dialog.textContent,/多层路径/)
  const entry=dialog.querySelector('.mapAuditItem input[type=checkbox]')
  assert.equal(entry.checked,false)
  entry.click()
  click('预览')
  assert.match(dialog.textContent,/备份并应用所选调整/)
  assert.equal(JSON.stringify(w.s),before)
 }finally{w.close()}
})
test('batch intake persists drafts but only a confirmed paper reaches the map',async()=>{
 const w=setup(),doc=w.document
 try{
  const root=['Root'],target=['Root','Network']
  Object.assign(w,{s:{path:root,folders:[target],topics:[],papers:[],blocked:[],enabled:false},under:()=>true,structuredClone,send:async()=>{throw Error('unexpected network')}})
  w.eval(read('src/detail.js')+'\n'+read('src/library.js')+'\n'+ts.transpile(read('src/Library.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}))
  let saves=0
  w.persistLibrary=async next=>{saves++;Object.assign(w.s,next)}
  w.ReactDOM.render(w.React.createElement(w.Library),doc.querySelector('main'))
  const click=label=>{
   const b=[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()===label)
   assert.ok(b&&!b.disabled,label)
   b.click()
  }
  const fill=(el,text)=>{
   Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,text)
   el.dispatchEvent(new w.Event('input',{bubbles:true}))
  }
  fill(doc.querySelector('textarea'),JSON.stringify([{title:'Alpha',author:'Alice'},{title:'Beta',author:'Bob'}]))
  const wait=()=>new Promise(r=>setTimeout(r,15))
  const action=async label=>{click(label);await wait()}
  await action('添加到待处理')
  assert.equal(w.s.papers.length,0)
  assert.equal(w.s.intake.length,2,doc.querySelector('output').textContent)
  await action('前往待处理文献 →')
  doc.querySelector('.intakeRow').click();await wait()
  assert.ok([...doc.querySelectorAll('button')].find(b=>b.textContent==='确认收录并下一篇').disabled)
  await action('Network')
  click('研究问题')
  fill(doc.querySelector('.imAdd input'),'如何降低时延？')
  await action('添加')
  await action('下一篇')
  await action('上一篇')
  assert.equal(w.s.intake[0].draft.problem[0],'如何降低时延？')
  assert.equal(w.s.papers.length,0)
  await action('确认收录并下一篇')
  assert.equal(w.s.papers.length,1,doc.querySelector('output').textContent)
  assert.equal(w.s.intake.length,1)
  assert.deepEqual(JSON.parse(JSON.stringify(w.s.papers[0].paths)),[target])
  assert.equal(w.s.papers[0].concepts.problem[0],'如何降低时延？')
  await action('上一篇')
  assert.match(doc.body.textContent,/已收录/)
  await action('下一篇')
  await action('暂缓')
  assert.equal(w.s.intake[0].hold,true)
  assert.equal(w.s.papers.length,1)
 }finally{w.ReactDOM.unmountComponentAtNode(doc.querySelector('main'));w.close()}
})
test('matrix counts unique papers within scope and refreshes on detail edits',async()=>{
 const w=setup(),doc=w.document
 try{
  const root=['R','FL']
  const paper=(title,problem,method)=>({title,authors:[],year:2024,paths:[root],rank:'相关',concepts:{problem,method}})
  w.s={path:root,topics:[],labelCatalog:[{kind:'problem',name:'Drift',groups:['Data']}],papers:[
   paper('A',['Drift','drift'],['Sampling']),paper('B',['Bias'],['Mixing']),
   {...paper('C',['Drift'],['Sampling']),paths:[['R','Other']]},
   {...paper('D',['Drift'],['Sampling']),year:2022}]}
  Object.assign(w,{tab:'导入',structuredClone})
  w.eval(['library','detail','lenses','scholars','concepts'].map(f=>read('src/'+f+'.js')).join('\n')+'\n'+ts.transpile(read('src/Notebook.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020})+';window.Matrix=LabelMatrix')
  w.persistLibrary=async next=>Object.assign(w.s,next)
  w.ReactDOM.render(w.React.createElement(w.Matrix,{root,g:{clock:'pub',since:2023,until:0}}),doc.querySelector('main'))
  const cell=()=>doc.querySelector('[aria-label^="Drift × Sampling"]')
  assert.equal(doc.querySelectorAll('.axisPicker').length,2)
  const input=doc.querySelector('[aria-label="筛选问题"]')
  input.click()
  const option=name=>[...doc.querySelectorAll('.axisMenu button')].find(b=>b.textContent.includes(name))
  option('Bias').click()
  assert.equal(cell(),null)
  option('Drift').click()
  assert.equal(doc.querySelectorAll('.axisMenu [aria-pressed=true]').length,2)
  doc.querySelector('[aria-label="清除问题"]').click()
  assert.equal(cell().textContent,'1')
  cell().click()
  assert.equal(doc.querySelector('.labelMatrix .reference').textContent,'A ↗')
  assert.equal(doc.querySelector('[aria-label^="Bias × Sampling"]').textContent,'0')
  let context
  w.openAssistant=x=>{context=x}
  doc.querySelector('.labelMatrix article button').click()
  assert.equal(context.papers.length,1)
  assert.equal(context.papers[0].title,'A')
  doc.querySelector('[aria-label^="Bias × Sampling"]').click()
  doc.querySelector('.labelMatrix article button').click()
  assert.match(context.prompt,/联网检索/)
  assert.equal(context.papers.length,2)
  assert.equal(doc.querySelectorAll('.labelMatrix article details').length,2)
  const editor=w.paperLabelEditor(w.s.papers[1])
  doc.body.append(editor)
  const fields=editor.querySelectorAll('textarea')
  const lookup=(i,query)=>{
   const input=editor.querySelectorAll('.labelLookup input')[i]
   input.value=query
   input.dispatchEvent(new w.Event('input',{bubbles:true}))
   return input.nextElementSibling
  }
  fields[0].value=''
  lookup(0,'DRIFT').querySelector('button').click()
  assert.equal(fields[0].value,'Drift')
  assert.equal(lookup(0,'drift').querySelector('button'),null)
  lookup(1,'sampling').querySelector('button').click()
  lookup(1,'新路线').querySelector('button').click()
  assert.equal(fields[1].value,'Mixing\nSampling\n新路线')
  editor.querySelector(':scope > button').click()
  await new Promise(r=>setTimeout(r,20))
  assert.equal(cell().textContent,'2')
 }finally{w.ReactDOM.unmountComponentAtNode(doc.querySelector('main'));w.close()}
})

test('cross analysis separates shared labels from shared papers and respects dates',()=>{
 const w=setup()
 try{
  const a=['R','A'],b=['R','B','Child']
  const paper=(title,paths,method,year=2025)=>({title,paths,year,authors:[],rank:'相关',concepts:{problem:['Drift'],method:[method]}})
  w.s={path:a,topics:[],papers:[paper('One',[a],'X'),paper('Two',[b],'Y'),paper('Both',[a,b],'Z'),paper('Old',[a],'W',2020)]}
  w.eval(['library','detail','lenses','scholars','concepts','personal'].map(f=>read('src/'+f+'.js')).join('\n'))
  const idx=w.mapIndex(w.s,true,'pub',0,2024)
  const rows=w.compareBranches(idx,idx.get(a),idx.get(b))
  assert.deepEqual(Array.from(rows[0].groups,x=>x.length),[1,1,1])
  assert.equal(rows[2].groups[1][0].papers.length,3)
  assert.equal(rows[3].groups[1][0].label,'Z')
  const concepts=w.conceptIndex(idx.items,[],['R'],false)
  const id=[...concepts.nodes.values()].find(n=>n.name==='Y').id
  const ctx=w.exploreContext({index:idx,concepts,lens:'method',pinned:[id]})
  assert.deepEqual(Array.from(ctx.papers,p=>p.title),['Two'])
 }finally{w.close()}
})

test('intake enriches known papers without moving them and keeps one unresolved copy',()=>{
 const w=setup()
 try{
  w.eval(read('src/detail.js')+'\n'+read('src/library.js'))
  w.structuredClone=structuredClone
  const state={papers:[{title:'Known',doi:'10.1234/a',paths:[['R','Original']],authors:[],rank:'核心'}],blocked:[]}
  const raw=[{title:'Known',doi:'10.1234/a',abstract:'Missing text'},{title:'New',year:2025},{title:'New',year:2025}]
  const rows=w.parseLibrary(JSON.stringify(raw)).rows
  const a=w.intakePlan(state,rows,'Zotero')
  const b=w.intakePlan(JSON.parse(JSON.stringify(a.next)),rows,'CSV')
  assert.equal(b.next.intake.length,1)
  assert.equal(b.next.papers.length,1)
  assert.equal(b.next.papers[0].abstract,'Missing text')
  assert.equal(b.next.papers[0].paths[0][1],'Original')
  assert.equal(b.next.papers[0].rank,'核心')
  assert.equal(state.papers[0].abstract,undefined)
 }finally{w.close()}
})
test('intake requires an explicit destination and a failed write leaves the queue intact',async()=>{
 const w=setup()
 try{
  Object.assign(w,{structuredClone,under:()=>true,s:{path:['R'],papers:[],topics:[],blocked:[],intake:[{id:'p',paper:{title:'Sample',authors:[],tags:[]},source:'CSV'}]}})
  w.eval(read('src/detail.js')+'\n'+read('src/library.js'))
  w.persistLibrary=async()=>{throw Error('disk full')}
  await assert.rejects(w.confirmIntake('p',{paths:[]}),/领域/)
  await assert.rejects(w.confirmIntake('p',{paths:[['R','A']],problem:[],method:[]}),/disk full/)
  assert.equal(w.s.intake.length,1)
  assert.equal(w.s.papers.length,0)
 }finally{w.close()}
})

test('paged intake and processed papers support adding a branch without removing labels',async()=>{
 const w=setup(),doc=w.document
 try{
  const path=['Root'],other=['Root','B']
  const papers=Array.from({length:21},(_,i)=>({title:'Paper '+i,authors:[],paths:[path],rank:'相关',concepts:{problem:['Latency'],method:['Sampling']}}))
  const intake=papers.map((paper,i)=>({id:String(i),paper,draft:{paths:[]}}))
  Object.assign(w,{s:{path,topics:[other],papers,intake,blocked:[]},structuredClone,under:()=>true})
  w.eval(read('src/detail.js')+'\n'+read('src/library.js')+'\n'+ts.transpile(read('src/Library.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}))
  w.persistLibrary=async next=>Object.assign(w.s,next)
  w.ReactDOM.render(w.React.createElement(w.Library),doc.querySelector('main'))
  const click=label=>[...doc.querySelectorAll('button')].find(b=>b.textContent===label).click()
  const count=()=>doc.querySelectorAll('.intakeRow').length
  assert.equal(count(),20)
  click('下一页');assert.equal(count(),1)
  click('已处理');assert.equal(count(),20)
  click('下一页');assert.equal(count(),1)
  assert.match(doc.querySelector('.intakeTags').textContent,/Latency.*Sampling/)
  doc.querySelector('.intakeRow').click()
  click('B');click('保存新增分支')
  await new Promise(r=>setTimeout(r,20))
  assert.equal(w.s.papers.length,21)
  assert.deepEqual(JSON.parse(JSON.stringify(w.s.papers[0].paths)),[path,other])
  assert.equal(w.s.papers[0].concepts.method[0],'Sampling')
  assert.equal(w.s.intake.length,21)
 }finally{w.ReactDOM.unmountComponentAtNode(doc.querySelector('main'));w.close()}
})
