const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const ctx={structuredClone,crypto,window:{}}
for(const n of ['detail','workspace','library','scholars'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),ctx)
function paper(id,year,names,rank='相关'){return {doi:'10.1/'+id,title:id,year,authors:names.split(' '),rank,paths:[['DFL']]}}
const papers=[paper('one',2020,'A B C'),paper('two',2021,'A B C'),paper('three',2024,'A B D'),paper('four',2024,'A D'),paper('five',2025,'A C','候选'),paper('one',2020,'A B C'),paper('six','','B E')]
const g=ctx.scholars(papers),result=ctx.recurringGroups(g)
assert.equal(g.works.length,5)
const trio=result.groups.find(x=>x.ids.length===3)
assert.equal(trio.records.length,2)
assert(!result.groups.some(x=>x.ids.includes('name:c')&&x.ids.includes('name:d')))
const h=ctx.teamHistory(g,trio.ids)
assert.equal(h.members.filter(m=>m.stable).length,2)
assert(!h.members.find(m=>m.name==='D').stable)
assert.equal(ctx.circle(g,'name:a').links[0].years.size,3)
const split=[paper('a',2001,'Smith'),paper('b',2002,'Smith')]
split.forEach((p,i)=>p.scholarMeta={authors:[{name:'Smith',id:'A'+(i+1),orgs:[]}]})
assert.equal(ctx.scholars(split).people.size,2)
assert.equal(ctx.normalName('Zhang, Wei'),'Wei Zhang')
ctx.s={papers:[papers[0]],blocked:['10.1/no']}
ctx.persistLibrary=async next=>Object.assign(ctx.s,next)
ctx.send=async (op,url)=>{
 assert(url.includes('filter=cites:W7'))
 return JSON.stringify({status:200,body:JSON.stringify({results:['new','no'].map(t=>({title:t,doi:'https://doi.org/10.1/'+t,authorships:[]}))})})
}
;(async()=>{
 const seed={...papers[0],scholarMeta:{id:'W7'}}
 await ctx.expandWorks(seed,'引用它')
 await ctx.expandWorks(seed,'引用它')
 assert.equal(ctx.s.papers.length,2)
 assert.equal(ctx.s.papers[0].rank,'候选')
 assert.equal(ctx.s.papers[0].citationLinks.length,1)
 console.log('PASS shared authors, group timeline, distinct IDs, excluded records, citation expansion')
})()



