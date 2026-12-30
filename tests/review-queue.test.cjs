const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs')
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


test('review migration keeps local search, abstracts and explicit importance, and isolates removals',async()=>{
 const w=setup(),doc=w.document
 try{
  const papers=['Alpha','Beta'].map((title,i)=>({title,rank:'候选',authors:['Author'],paths:[['R','Group']],year:2025,doi:'10.1234/'+i,abstract:i?'':'Summary'}))
  Object.assign(w,{s:{papers,topics:[],path:['R'],blocked:[]},structuredClone,under:()=>true})
  w.eval(read('src/detail.js')+'\n'+read('src/library.js')+'\n'+ts.transpile(read('src/Library.tsx'),{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}))
  w.migrateReview(w.s)
  w.persistLibrary=async next=>Object.assign(w.s,next)
  w.ReactDOM.render(w.React.createElement(w.Library),doc.querySelector('main'))
  assert.equal(doc.querySelectorAll('.pendingAbstract').length,1)
  assert.doesNotMatch(doc.body.textContent,/永久排除/)
  const el=doc.querySelector('input[type=search]')
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,'GROUP beta')
  el.dispatchEvent(new w.Event('input',{bubbles:true}))
  assert.equal(doc.querySelectorAll('.intakeRow').length,1)
  assert.match(doc.querySelector('.intakeRow').textContent,/Beta/)
  const wait=()=>new Promise(resolve=>setTimeout(resolve,30))
  doc.querySelector('.intakeRow').click();await wait()
  assert.match(doc.querySelector('.intakeDecision').textContent,/永久排除/)
  assert.equal(doc.querySelector('.intakeDecision [aria-pressed=true]').textContent,'相关')
  doc.querySelector('.intakeDecision button').click();await wait()
  assert.equal(w.s.intake[1].importance,'核心')
  assert.equal(w.s.papers[1].rank,'候选')
 }finally{w.close()}
})
