const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {JSDOM}=require('jsdom')
const ts=require('typescript')
test('profile overflow executes actions, returns focus on Escape and dismisses on outside clicks',async t=>{
 const dom=new JSDOM('<main></main>',{runScripts:'outside-only'})
 const w=dom.window,d=w.document
 t.after(()=>w.close())
 for(const name of ['react','react-dom']){
  const dir=path.dirname(require.resolve(name))
  w.eval(fs.readFileSync(path.join(dir,'umd',name+'.production.min.js'),'utf8'))
 }
 const src=fs.readFileSync(path.join(__dirname,'../src/Shell.tsx'),'utf8')
 const code=src.slice(src.indexOf('function ActionGlyph('))+`
 function Example(){
  const [edit,set]=React.useState(false)
  return <><ActionMore label="更多团队操作"><button onClick={()=>set(true)}>编辑资料</button></ActionMore>{edit&&<form/>}</>
 }
 ReactDOM.render(<Example/>,document.querySelector('main'))`
 w.eval(ts.transpileModule(code,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}}).outputText)
 const trigger=d.querySelector('button'),item=()=>d.querySelector('.actionPopup button')
 trigger.click()
 item().focus()
 item().dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
 assert.equal(d.activeElement,trigger)
 assert.equal(item(),null)
 trigger.click()
 d.body.dispatchEvent(new w.Event('pointerdown',{bubbles:true}))
 assert.equal(trigger.getAttribute('aria-expanded'),'false')
 trigger.click()
 item().click()
 assert.ok(d.querySelector('form'))
 assert.equal(item(),null)
})
