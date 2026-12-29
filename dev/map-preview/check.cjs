const {JSDOM}=require('jsdom'),fs=require('fs')
const assert=require("node:assert/strict")
const w=new JSDOM(fs.readFileSync('dist/demo.html','utf8'),{url:'https://atlas.test/',runScripts:'outside-only',pretendToBeVisual:true}).window
Object.assign(w,{structuredClone,matchMedia:()=>({matches:false,addEventListener(){}}),scrollTo(){},ResizeObserver:class{observe(){}},requestAnimationFrame:()=>1})
w.HTMLCanvasElement.prototype.getContext=function(){return new Proxy({canvas:this},{get:(t,k)=>t[k]||(()=>{})})}
w.HTMLElement.prototype.scrollIntoView=()=>{}
w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
const doc=w.document
let source=[...doc.scripts].map(x=>fs.readFileSync('dist/'+new URL(x.src).pathname.slice(1),'utf8')).join('\n;\n')
w.eval(source)
setTimeout(()=>{
 assert.match(doc.querySelector('#info').textContent,/36 篇/)
 for(const name of ['problem','method']){
 doc.querySelector('[data-view="'+name+'"]')?.click()
 assert.equal(doc.querySelectorAll('.concept.'+name).length,name==='problem'?4:5)
 }
 doc.querySelector('[data-matrix]')?.click()
 const cells=[...doc.querySelectorAll('.labelMatrix td button')]
 assert.equal(cells.length,80)
 const filled=cells.filter(b=>Number(b.textContent)>0)
 assert.ok(filled.length>0&&filled.length<80)
 console.log('PASS: 36 papers, 4 topics, 5 route groups, matrix',filled.length,'filled,',80-filled.length,'empty')
 w.close()
},200)
