const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={structuredClone,crypto,window:{}}
for(const n of ['detail','teams','workspace','library','scholars'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
const now=Date.parse('2026-12-21T10:00:00Z')
const people=['Lee','Wu'].map((name,i)=>({name,id:'A'+i,orgs:[]}))
const original={title:'Existing',year:2026,doi:'10.1/base',rank:'核心',authors:['Lee','Wu'],paths:[['FL']],scholarMeta:{id:'W1',at:'today',source:'OpenAlex',authors:people}}
const team=c.newTeam(c.scholars([original]),['A0','A1'])
team.follow=true
const s=c.teamData({step:5,topics:[],path:['FL'],papers:[original],blocked:['10.1/blocked'],teams:[team],dossiers:['A0','name:unknown'].map(id=>({...c.dossierFor({},id),follow:true}))})
assert.equal(c.watchDue(s,now),false)
s.watchHours=24
assert.ok(c.watchDue(s,now))
const work=(name,number=2,date='2026-12-10')=>({doi:'https://doi.org/10.1/'+name,title:name,publication_date:date,authorships:people.slice(0,number).map(a=>({author:{id:a.id,display_name:a.name}}))})
const works=[work('A'),work('B',1),work('blocked'),work('base'),work('old',2,'2026-01-01'),work('future',2,'2027-01-01'),{...work('alt'),title:'Existing'},work('A')]
const hits=new Map(c.watchList(s).filter(t=>t.ready).map(t=>[JSON.stringify(t.ids),{works}]))
const next=c.teamData(c.watchMerge(s,hits,now))
assert.equal(next.papers.length,4)
assert.ok(next.papers.some(p=>p.doi==='10.1/alt'&&p.title==='Existing'))
assert.equal(s.papers.length,1)
assert.equal(next.radar.items[0].from.length,2)
assert.equal(next.radar.items[1].from.length,1)
assert.equal(next.radar.runs[0].skipped.length,1)
assert.equal(next.papers[0].rank,'候选')
assert.equal(c.teamUnread(next),1)
assert.equal(c.watchDue(next,now+86399999),false)
assert.ok(c.watchDue(next,now+86400000))
assert.equal(c.watchMerge(next,hits,now).radar.runs[0].count,0)
for(const item of next.radar.items)if(item.from.length>1)item.unread=false
assert.equal(c.watchBrief(next)[0].p.title,'B')
const copy=c.unpack(c.portable(next))
assert.equal(copy.radar.items.length,3)
assert.equal(copy.watchHours,undefined)
copy.radar.items[0].from=null
assert.throws(()=>c.unpack(c.portable(copy)))
hits.set('["A0"]',{error:'429'})
const partial=c.watchMerge(s,hits,now)
assert.equal(partial.radar.runs[0].failed.length,1)
assert.equal(partial.papers.length,3)
c.academic=async url=>{assert.match(url,/from_publication_date:2026-09-22/);assert.ok(!url.includes('Lee'));return {results:[works[0]]}}
c.watchFetch({ids:people.map(a=>a.id)},now).then(rows=>assert.equal(rows.length,1)).catch(e=>{console.error(e);process.exitCode=1})

{
 const a={doi:'10.1/base',at:1,from:['Lee'],unread:true}
 const b={...a,at:2,from:['Lee','Team'],unread:false}
 const entries=c.watchRows({papers:[original],radar:{items:[a,b,{...a,doi:'10.1/removed'}]}})
 assert.equal(entries.length,1)
 assert.equal(entries[0].x.unread,true)
 assert.equal(entries[0].x.at,2)
 assert.deepEqual([...entries[0].x.from],['Lee','Team'])
 assert.equal(b.unread,false)
}

{
 const pending={...original,rank:'候选'}
 const state={papers:[pending],radar:{items:[{doi:original.doi,unread:true},{doi:'10.1/other',unread:true}]}}
 const copy=structuredClone(state)
 c.acceptPaper(copy,copy.papers[0],'核心')
 assert.equal(copy.papers[0].rank,'核心')
 assert.deepEqual(copy.radar.items.map(x=>x.unread),[false,true])
 assert.equal(state.radar.items[0].unread,true)
}
