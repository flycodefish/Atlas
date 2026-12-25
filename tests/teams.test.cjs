const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const ctx={structuredClone,crypto,window:{}}
for(const n of ['detail','teams','workspace','library','scholars'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),ctx)
function paper(i){return {title:'Study '+i,doi:'10.1/'+i,year:2020+i,authors:['A','B'],rank:'核心',paths:[['FL']],scholarMeta:{id:'W'+i,source:'OpenAlex',at:'today',authors:['A','B'].map((name,j)=>({name,id:'A'+j,orgs:[]}))}}}
const s=ctx.teamData({step:5,topics:[],path:['FL'],papers:[paper(1),paper(2)],blocked:[]})
const team=ctx.newTeam(ctx.scholars(s.papers),['A0','A1'])
s.teams=[team];team.follow=true
ctx.teamData(s);assert.equal(team.history.length,0)
s.papers.push(paper(3));ctx.teamData(s);ctx.teamData(s)
assert.equal(ctx.teamUnread(s),1)
assert.equal(ctx.unpack(ctx.portable(s)).teams[0].history.length,1)
s.papers.pop();ctx.teamData(s);assert.equal(ctx.teamUnread(s),2)
ctx.persistLibrary=async next=>Object.assign(s,ctx.teamData(next))
ctx.academic=async()=>({results:[{title:'New',doi:'10.1/4',authorships:['A','B'].map((display_name,i)=>({author:{id:'A'+i,display_name}}))}]})
;(async()=>{
 assert.equal(await ctx.checkTeam(s,team.key),1)
 assert.equal(await ctx.checkTeam(s,team.key),0)
 assert.equal(ctx.teamUnread(s),3)
 assert.equal(s.papers[0].rank,'候选')
 console.log('PASS journal, unread, backup, check and duplicate suppression')
})()



;(async()=>{
 const ctx={structuredClone,crypto,window:{}}
 for(const n of ['detail','teams','workspace','library','scholars'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),ctx)
 ctx.recordActivity=(category,text)=>{ctx.latest=text}
 const state=ctx.teamData({step:5,path:['R','FL'],topics:[['R','FL']],blocked:[],papers:[paper(1),paper(2)].map(p=>({...p,paths:[['R','FL']]}))})
 const followed=ctx.newTeam(ctx.scholars(state.papers),['A0','A1'])
 followed.follow=true
 state.teams=[followed]
 ctx.teamData(state)
 ctx.s=state
 ctx.send=async()=>{};ctx.refreshBadge=()=>{}
 assert.throws(()=>ctx.editMap(state,{kind:'rename',from:['R'],to:['Other','bad']}))
 for(const kind of ['rename','undo','redo']){
  await ctx.commitMap({kind,from:['R'],to:['New']})
  const expected=kind==='undo'?'R':'New'
  assert.equal(state.path[0],expected)
  assert.equal(state.topics[0][0],expected)
  assert.ok(state.papers.every(p=>p.paths[0][0]===expected))
  assert.equal(state.teams[0].history.length,0)
  assert.ok(ctx.latest.endsWith('→ '+expected))
 }
 state.papers[0].title='Updated'
 ctx.teamData(state)
 assert.ok(state.teams[0].history[0].unread)
 console.log('PASS silent root rename, undo, redo and real team changes')
})()
