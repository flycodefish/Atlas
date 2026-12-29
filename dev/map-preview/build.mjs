import fs from 'node:fs'
import sample from './sample.cjs'
export function buildDemo(){
 const main=fs.readFileSync('dist/index.html','utf8')
 const app=fs.readFileSync('dist/app.js','utf8')
 if(!app.includes('const $=s=>')||!main.includes('src=\"app.js\"'))throw Error('Demo loader incompatible with current build')
 const data=JSON.stringify(sample())
 const offline=`const host=null
 async function send(op){
  if(op==='load')return JSON.stringify(${data})
  if(['save','fullscreen','activity'].includes(op))return ''
  throw Error('模拟工作区未连接桌面服务')
 }
 `
 fs.writeFileSync('dist/demo-app.js',offline+app.slice(app.indexOf('const $=s=>')).replace('migrateActivity(loaded);','').replace('render()}).catch(e=>{shell();',`render();document.querySelector('[data-view="problem"]').click()}).catch(e=>{shell();`))
 fs.writeFileSync('dist/demo.html',main.replace('src="app.js"','src="demo-app.js"').replace('src="activity.js"','src="demo-banner.js"').replace(/connect-src [^"]+/, "connect-src 'none'").replace('Atlas · 知域','Atlas · 模拟地图'))
 fs.writeFileSync('dist/demo-banner.js',`
 function activityPanel(){return ''}
 function bindActivity(){}
 const css=document.createElement('style')
 css.textContent='#chrome .sys,#chrome .askAtlas,#chrome .drag>*{display:none!important}#chrome .drag:before{content:"模拟地图 · 36 篇虚构文献";color:var(--accent);font-weight:700;padding-left:14px}#chrome{padding-right:112px}#chrome .pages button:nth-child(1),#chrome .pages button:nth-child(4),#chrome .pages button:nth-child(6){display:none}'
 document.head.append(css)
 `)
 fs.copyFileSync('dev/map-preview/launch.js','dist/demo-launch.js')
 fs.writeFileSync('dist/index.html',main.replace('</body>','<script src="demo-launch.js"></script></body>'))
}
