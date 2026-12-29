const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const ts=require('typescript')
const atlasEnglish=require('../src/en.json')
function boot(language,prefs=new Map()){
 const doc={documentElement:{}}
 const ctx={atlasEnglish,document:doc,navigator:{language},window:{},
  localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)}}
 return vm.runInNewContext(fs.readFileSync('src/i18n.js','utf8')+'\natlasLocale',ctx)
}
test('language overrides survive startup independently of answer language',()=>{
 const prefs=new Map()
 const zh=boot('zh-TW',prefs)
 assert.equal(zh.locale(),'zh-CN')
 zh.set(0,'en')
 zh.set(1,'zh-CN')
 const en=boot('zh-CN',prefs)
 assert.equal(en.t('今日'),'Today')
 assert.match(en.prompt('用中文直接回答'),/^默认用简体中文/)
 en.set(1,'auto')
 assert.match(en.prompt('用中文回答'),/^Default response language: English/)
 assert.equal(en.status('查阅 4 篇，其中含摘要 2 篇，AI 摘要 0 篇'),'Reviewed 4 papers · 2 abstracts · 0 AI summaries')
 en.set(0,'system')
 assert.equal(en.t('今日'),'今日')
})
test('translate labels only, keeping stored values, titles and routing identical',async()=>{
 const {localize}=await import('../scripts/localize.mjs')
 const missing=new Set()
 const source="React.createElement('button', {value:'今日',title:'设置',onClick:()=>pick('今日')},active?'今日':'探索',paper.title)"
 const code=localize(ts,source,atlasEnglish,missing)
 let picked
 const [props,label,title]=vm.runInNewContext(code,{atlasLocale:boot('en-US'),active:true,
  React:{createElement:(_, ...args)=>args},pick:x=>picked=x,paper:{title:'今日'}})
 props.onClick()
 assert.equal(picked,'今日')
 assert.equal(props.value,'今日')
 assert.equal(title,'今日')
 assert.equal(props.title,'Settings')
 assert.equal(label,'Today')
 assert.equal(missing.size,0)
})
