const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const read=name=>fs.readFileSync(require('node:path').join(__dirname,'../src',name+'.js'),'utf8')
test('back closes drawer, clears match filter, restores group and returns to its parent before changing scope',()=>{
 let open=false,changed=false
 const c={closeDrawer(){open=false},$:()=>({classList:{contains:()=>open}}),stopClock(){},focusTree(){},go(){changed=true},s:{path:['root','field']}}
 for(const [file,start,end] of [['tree','backInExplorer','mountTree'],['personal','toggleDirectionMatch','personalTools']]){
  const src=read(file)
  vm.runInNewContext(src.slice(src.indexOf('function '+start+'('),src.indexOf('function '+end+'(')),c)
 }
 const g={lens:'method',labelGroup:'group',global:false,pinned:['p'],offset:3,reset(){}}
 c.toggleDirectionMatch(g)
 g.matchFilter='topic'
 open=true
 c.backInExplorer(g)
 assert.equal(open,false)
 assert.equal(g.matchFilter,'topic')
 c.backInExplorer(g)
 assert.equal(g.lens,'match')
 assert.equal(g.matchFilter,'')
 c.backInExplorer(g)
 assert.equal(g.lens,'method')
 assert.equal(g.offset,3)
 assert.equal(g.global,false)
 assert.equal(g.labelGroup,'group')
 c.backInExplorer(g)
 assert.equal(g.labelGroup,'')
 assert.equal(changed,false)
 c.backInExplorer(g)
 assert.equal(changed,true)
})
