const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {JSDOM}=require('jsdom')
const ts=require('typescript')
test('scope search supports paths, IME, keyboard and mouse',async t=>{
 const dom=new JSDOM('<main></main>',{runScripts:'outside-only'})
 const w=dom.window,d=w.document
 t.after(()=>w.close())
 for(const name of ['react','react-dom']){
  const dir=path.dirname(require.resolve(name))
  w.eval(fs.readFileSync(path.join(dir,'umd',name+'.production.min.js'),'utf8'))
 }
 const src=fs.readFileSync(path.join(__dirname,'../src/Assistant.tsx'),'utf8')
 w.eval(ts.transpileModule(src.slice(src.indexOf('function ScopePicker('),src.indexOf('function ConversationPicker(')),{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}}).outputText)

 const options=['当前方向','FL › 通信','FL › 通信优化','其他 › 通信'].map((title,id)=>({title,id,count:2}))
 const chosen=[]
 w.ReactDOM.render(w.React.createElement(w.ScopePicker,{options,value:0,choose:id=>chosen.push(id)}),d.querySelector('main'))
 const input=d.querySelector('input')
 const key=(key,isComposing=false)=>input.dispatchEvent(new w.KeyboardEvent('keydown',{key,isComposing,bubbles:true}))
 function type(q){
  input.focus()
  Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(input,q)
  input.dispatchEvent(new w.Event('input',{bubbles:true}))
 }
 type('fl 通信')
 assert.equal(d.querySelectorAll('[role=option]').length,2)
 key('Enter',true)
 assert.deepEqual(chosen,[])
 key('ArrowDown');key('Enter')
 assert.deepEqual(chosen,[2])
 type('未知');key('Enter');key('Escape')
 assert.equal(input.value,'当前方向')
 type('其他')
 d.querySelector('[role=option]').click()
 assert.deepEqual(chosen,[2,3])
})
