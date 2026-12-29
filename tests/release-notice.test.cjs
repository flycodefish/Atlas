const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')

test('automatic release notice enables both actions on its first render',async()=>{
 const buttons=[],requests=[]
 let later,removed=false
 const target={remove(){removed=true}}
 const context={
  window:{atlasVersion:'0.3.0',dispatchEvent(){}},Event,
  localStorage:{getItem(){},setItem(key,value){later=value}},
  navigator:{language:"zh-CN"},document:{documentElement:{},getElementById:()=>target},
  pendingWrite:null,gitSyncRunning:false,
  async send(op,version){requests.push([op,version]);return '{"version":"0.3.1"}'},
  React:{useReducer:()=>[0,()=>{}],useLayoutEffect(){},useEffect(){},
   createElement(tag,props){if(typeof tag==='function')return tag(props);if(tag==='button')buttons.push(props)}},
  ReactDOM:{render(){},unmountComponentAtNode(){}}
 }
 const code=fs.readFileSync('dist/shell.js','utf8').split('const gitSyncKey')[0]
 await vm.runInNewContext(code+'\ncheckRelease()',context)
 assert.equal(buttons.length,2)
 assert.ok(buttons.every(b=>b.disabled===false))
 await buttons[0].onClick()
 assert.deepEqual(requests[1],['release','0.3.1'])
 buttons[1].onClick()
 assert.equal(later,'0.3.1')
 assert.ok(removed)
})
