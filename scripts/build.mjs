import {localize} from './localize.mjs'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const ts=require(process.env.ATLAS_TS || 'typescript')
fs.mkdirSync('dist',{recursive:true})
for(const file of ['katex.min.js','katex.min.css','fonts']) {
 fs.cpSync('node_modules/katex/dist/'+file,'dist/'+file,{recursive:true})
}
for(const [from,to] of Object.entries({'marked/marked.min.js':'marked.js','marked/LICENSE.md':'marked-license.md','dompurify/dist/purify.min.js':'purify.js','dompurify/LICENSE':'purify-license.txt','dompurify/LICENSE-MPL':'purify-mpl.txt'}))fs.copyFileSync('node_modules/'+from,'dist/'+to)
fs.copyFileSync('node_modules/katex/LICENSE','dist/katex-LICENSE.txt')
for(const name of ['react','react-dom']){
 const file=name+'.production.min.js'
 const dir=process.env.ATLAS_REACT
 fs.copyFileSync(dir?dir+'/'+name+'@17/umd/'+file:'node_modules/'+name+'/umd/'+file,'dist/'+name+'.js')
}
for(const file of ['tracking.js','discovery.js','briefing.js','updates.js','news.js','research.js','assistant.js','memory.js','agent.js','openPaper.js','personal.js','concepts.js','lenses.js','detail.js','teams.js','scholars.js','workspace.js','library.js','activity.js','app.js','tree.js','tree.css','style.css','sky.js','shell.css'])fs.copyFileSync((file.endsWith('.css')?'src/styles/':'src/')+file,'dist/'+file)

for(const name of ['cosmos','shanhai','bubble','voyage'])fs.copyFileSync('themes/'+name+'.png','dist/'+name+'.png')
fs.appendFileSync('dist/shell.css',fs.readFileSync('themes/cosmos.css'))
fs.appendFileSync('dist/shell.css',fs.readFileSync('themes/shanhai.css'))
fs.appendFileSync('dist/shell.css',fs.readFileSync('themes/ocean.css'))
for(const file of ['jelly.svg','sail.svg'])fs.copyFileSync('themes/'+file,'dist/'+file)
const themes=fs.readdirSync('themes').filter(n=>n.endsWith('.json')).map(n=>JSON.parse(fs.readFileSync('themes/'+n)))
for(const t of themes.filter(t=>['bubble','voyage'].includes(t.id))){
 const wallpaper=t.id+'-default.webp'
 if(process.argv.includes('--dev')&&fs.existsSync('dev/'+wallpaper)){
  fs.copyFileSync('dev/'+wallpaper,'dist/'+wallpaper)
  t.wallpaper=wallpaper
 }else fs.rmSync('dist/'+wallpaper,{force:true})
 const file=t.id+'-story.png'
 if(process.argv.includes('--dev')&&fs.existsSync('dev/'+file)){
  fs.copyFileSync('dev/'+file,'dist/'+file)
  t.story=true
 }else fs.rmSync('dist/'+file,{force:true})
}
for(const t of themes)if(!t.id||t.nodes.length!==6||!Object.values(t.colors).concat(t.nodes).every(c=>/^#[\da-f]{6}$/i.test(c)))throw Error('Invalid palette')
const config={jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}
// Optional development extension. A missing folder is a normal production build.
fs.appendFileSync('dist/scholars.js','\n'+fs.readFileSync('src/maintenance.js','utf8'))
const tools='dev/import-quality/'
const includeTools=process.argv.includes('--dev')&&['benchmark.js','panel.tsx'].every(f=>fs.existsSync(tools+f))
const extension=includeTools?'\n;(()=>{\n'+['benchmark.js','panel.tsx'].map(f=>fs.readFileSync(tools+f,'utf8')).join('\n')+'\nwindow.AtlasImportTools=ImportBenchmark\n})();\n':''
const out=ts.transpileModule(['Release','GithubSync','Shell','Library','Scholars','Teams','Notebook','MapEditor','Memory','Assistant','Research','Evolution','Opportunities','PeopleNetwork','Dossier','Watch','FrontPage','Briefing','StoryChat','SearchTrial','News','Portrait','Literature'].map(n=>fs.readFileSync('src/'+n+'.tsx','utf8')).join('\n').replace('{/* optional import tools */}',includeTools?
 '{window.AtlasImportTools&&React.createElement(window.AtlasImportTools,{run,mounted,notify:setMessage})}':'')+extension,{compilerOptions:config,reportDiagnostics:true})
if(out.diagnostics.length)throw Error(out.diagnostics.map(d=>d.messageText).join())
const english=JSON.parse(fs.readFileSync('src/en.json','utf8'))
const missing=new Set()
const runtime='const atlasEnglish='+JSON.stringify(english)+';\n'+fs.readFileSync('src/i18n.js','utf8')+'\n'
fs.writeFileSync('dist/shell.js',runtime+'const palettes='+JSON.stringify(themes)+';\n'+localize(ts,out.outputText,english,missing))
for(const file of ['app','tree','lenses','personal','activity','research','workspace','concepts','library','scholars','news','teams','briefing','updates','discovery','tracking','openPaper']){
 const path='dist/'+file+'.js'
 fs.writeFileSync(path,localize(ts,fs.readFileSync(path,'utf8'),english,missing))
}
if(process.argv.includes('--check-i18n')&&missing.size){
 console.error([...missing].join('|'))
 process.exitCode=1
}

const html=fs.readFileSync('index.html','utf8').replace('<base href="./dist/">','')
fs.writeFileSync('dist/index.html',html.replace(/(src|href)="(shell\.(?:js|css))"/g,(_,attr,file)=>{
 const version=createHash('sha256').update(fs.readFileSync('dist/'+file)).digest('hex').slice(0,12)
 return attr+'="'+file+'?v='+version+'"'
}))

if(process.argv.includes('--dev')&&fs.existsSync('dev/map-preview/build.mjs')){
 const {buildDemo}=await import('../dev/map-preview/build.mjs')
 buildDemo()
}else{
 for(const name of ['demo.html','demo-app.js','demo-launch.js','demo-banner.js'])fs.rmSync('dist/'+name,{force:true})
}
