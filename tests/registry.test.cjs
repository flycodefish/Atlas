const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const db=new DatabaseSync(':memory:')
db.exec('PRAGMA foreign_keys=ON;'+fs.readFileSync(require('node:path').join(__dirname,'..','database','schema.sql'),'utf8'))
const s={step:5,path:['R'],topics:[],papers:[],blocked:[]}
const save=db.prepare('insert into incoming values(?,?,0)')
let revision=0
const c={structuredClone,crypto,s,refreshBadge(){},send:async(op,data)=>{assert.equal(op,'save');save.run(revision,data);revision++}}
for(const file of ['workspace','library','scholars','teams','detail'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',file+'.js'),'utf8'),c)
const plan=rows=>c.planLibrary(c.parseLibrary(JSON.stringify(rows)).rows,s).result
const commit=rows=>c.commitImport(rows,['R','AI'],[],'local')
const id=(kind,key)=>s.entityIndex.find(x=>x.kind===kind&&x.key===key)?.id
const count=k=>db.prepare('select count(*) n from entity_links where kind=?').get(k).n
async function test(){
 const a={title:'One',year:2025,author:['Lee'],doi:'10.1/pre',relation:{'is-preprint-of':[{id:'10.1/V'}]}}
 const b={...a,doi:'10.1/v',relation:{}}
 const papers=[a,b,{title:'Two',year:2025,author:['Yu']},{title:'Two',year:2025,author:['Wu']}]
 const preview=plan(papers)
 await commit(preview)
 await assert.rejects(commit(preview))
 await commit(plan([...papers].reverse()))
 assert.equal(s.papers.length,4)
 assert.equal(s.batches.length,1)
 assert.equal(c.scholars(s.papers).people.size,4)
 assert.equal(count('authored'),4)
 assert.equal(count('versionOf'),1)
 const old=id('direction','["R","AI"]')
 assert.ok(old)
 await c.commitMap({kind:'rename',from:['R','AI'],to:['R','ML']})
 assert.equal(id('direction','["R","ML"]'),old)
 await c.commitMap({kind:'undo'})
 assert.equal(id('direction','["R","AI"]'),old)
 await c.commitMap({kind:'redo'})
 assert.equal(id('direction','["R","ML"]'),old)
 const qs=['AI','ML'].map((name,i)=>({id:String(i),kind:'problem',name:'Why?',path:['R',name],ids:[s.papers[i].doi],model:'M',why:'Test',status:'已采纳'}))
 const team=c.newTeam(c.scholars(s.papers),['A1','A2'])
 await c.persistLibrary({...s,teams:[team],suggestions:qs})
 assert.equal(count('asks'),2)
 assert.equal(count('evidence'),2)
 assert.equal(s.entityIndex.filter(v=>v.kind==='question').length,1)
 const teamId=id('team',team.key)
 const next=structuredClone(s)
 c.migrateIdentity(next,'A1','A3','L')
 await c.persistLibrary(next)
 assert.equal(id('team',s.teams[0].key),teamId)
 const raw=c.snapshotData(c.unpack(c.portable(s)))
 const saved=JSON.parse(raw)
 assert.deepEqual(saved.entityIndex,JSON.parse(JSON.stringify(s.entityIndex)))
 assert.equal(db.prepare('pragma foreign_key_check').all().length,0)
 const first=saved.entityEdges[0]
 for(const edge of [[first[0],'missing','filed'],[first[0],first[1],'invalid'],first]){
  assert.throws(()=>save.run(revision,JSON.stringify({...saved,entityEdges:[...saved.entityEdges,edge]})))
  assert.equal(db.prepare('select revision from workspace').get().revision,revision)
  assert.equal(count('evidence'),2)
 }
 console.log('PASS entity graph and SQL rollback')
}
test().catch(e=>{console.error(e);process.exitCode=1})
