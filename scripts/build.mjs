import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const ts=require(process.env.ATLAS_TS || 'typescript')
fs.mkdirSync('dist',{recursive:true})
for(const name of ['react','react-dom']){
 const file=name+'.production.min.js'
 const dir=process.env.ATLAS_REACT
 fs.copyFileSync(dir?dir+'/'+name+'@17/umd/'+file:'node_modules/'+name+'/umd/'+file,'dist/'+name+'.js')
}
for(const file of ['tracking.js','discovery.js','briefing.js','updates.js','news.js','research.js','assistant.js','personal.js','concepts.js','lenses.js','detail.js','teams.js','scholars.js','workspace.js','library.js','activity.js','app.js','tree.js','tree.css','style.css','sky.js','shell.css'])fs.copyFileSync((file.endsWith('.css')?'src/styles/':'src/')+file,'dist/'+file)

const themes=fs.readdirSync('themes').filter(n=>n.endsWith('.json')).map(n=>JSON.parse(fs.readFileSync('themes/'+n)))
for(const t of themes)if(!t.id||t.nodes.length!==6||!Object.values(t.colors).concat(t.nodes).every(c=>/^#[\da-f]{6}$/i.test(c)))throw Error('Invalid palette')
const config={jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}
const out=ts.transpileModule(['Release','GithubSync','Shell','Library','Scholars','Teams','Notebook','MapEditor','Assistant','Research','Evolution','Opportunities','PeopleNetwork','Dossier','Watch','FrontPage','Briefing','Updates','StoryChat','SearchTrial','News','Portrait','Literature'].map(n=>fs.readFileSync('src/'+n+'.tsx','utf8')).join('\n'),{compilerOptions:config,reportDiagnostics:true})
if(out.diagnostics.length)throw Error(out.diagnostics.map(d=>d.messageText).join())
fs.writeFileSync('dist/shell.js','const palettes='+JSON.stringify(themes)+';\n'+out.outputText)

const html=fs.readFileSync('index.html','utf8').replace('<base href="./dist/">','')
fs.writeFileSync('dist/index.html',html.replace(/(src|href)="(shell\.(?:js|css))"/g,(_,attr,file)=>{
 const version=createHash('sha256').update(fs.readFileSync('dist/'+file)).digest('hex').slice(0,12)
 return attr+'="'+file+'?v='+version+'"'
}))
