const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
function setup(){
 const c={URL,crypto,structuredClone,window:{},s:{enabled:true,model:'mock',bound:'mock'},endpoint:()=> 'mock'}
 for(const file of ['library','workspace','scholars','detail','news','discovery'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',file+'.js'),'utf8'),c)
 return c
}
const path=['研究领域','FL']
const w={title:'Federated learning under heterogeneity',doi:'https://doi.org/10.1/A',publication_year:2025,id:'W123',cited_by_count:8,
 primary_location:{source:{type:'conference',display_name:'ICML'}},authorships:[{author:{display_name:'Alice',id:'A8'}}],abstract_inverted_index:{Federated:[0],learning:[1],systems:[2]}}
const conf={sources:['OpenAlex','Crossref'],from:'2024',to:'2026'}
test('search, news and import share identity, approval and exclusion',async()=>{
 const c=setup(),state={path,topics:[path],papers:[],blocked:[]}
 const row=c.discoveryRecord('OpenAlex',w)
 assert.equal(c.stagePaper(state,row,path),'added')
 assert.equal(c.scholars(state.papers).ranking.length,0)
 assert.equal(c.stagePaper(state,{...row,doi:'10.1/a'},path),'known')
 c.s=state;c.persistLibrary=async next=>Object.assign(state,next)
 const plan=c.planLibrary([{title:w.title,doi:row.doi,authors:row.authors,year:2025,tags:[]}],state)
 await c.commitImport(plan.result,path,[],'Zotero')
 assert.equal(state.papers.length,1)
 assert.equal(c.scholars(state.papers).ranking[0].id,'A8')
 assert.equal(c.stagePaper(state,row,['other']),'known')
 assert.equal(state.papers[0].paths.length,1)
 assert.equal(c.stagePaper({...state,papers:[],blocked:[row.doi]},row,path),'blocked')
})
test('multi-source dedup, year/venue/author filters and partial outage',async()=>{
 const c=setup(),errors=[]
 c.academic=async url=>{
  if(url.includes('crossref'))return {message:{items:[{title:[w.title],DOI:'10.1/a'}]}}
  assert.match(url,/from_publication_date:2024-01-01/)
  return {results:[w]}
 }
 const rows=await c.searchRound('FL',conf,errors)
 assert.equal(rows.length,1)
 assert.equal(c.filterLiterature(rows,{...conf,venue:'icml',author:'ALICE',kind:'会议'}).length,1)
 assert.equal(c.filterLiterature(rows,{from:2026}).length,0)
 c.academic=async url=>{if(url.includes('crossref'))throw Error('429');return {results:[w]}}
 assert.equal((await c.searchRound('FL',conf,errors)).length,1)
 assert.match(errors[0],/429/)
})
test('deep investigation uses verified source IDs and quotes, follows both citation directions',async()=>{
 const c=setup(),calls=[],prompts=[]
 c.academic=async url=>{calls.push(url);return {results:[w]}}
 const ref={id:1,quote:'Federated learning'}
 c.chat=async prompt=>{
  prompts.push(prompt)
  return JSON.stringify(prompt.includes('queries')?{queries:['FL','distributed']}:prompt.includes('盲区')?{query:'topology',seed:1}:
   {papers:[{...ref,category:'直接相关',why:'测试',doi:'fake'}],sections:[{text:'ok',refs:[ref]},{text:'wrong',refs:[{...ref,id:8}]},{text:'fake',refs:[{id:1,quote:'bad reference'}]}]})
 }
 const result=await c.investigate('topology',{mode:'科研调研',sources:['OpenAlex']},['prior'],[],()=>{})
 assert.equal(result.report.length,1)
 assert.ok(prompts.every(p=>p.includes('prior')))
 assert.equal(result.rows[0].doi,'10.1/a')
 for(const filter of ['cited_by:W123','cites:W123'])assert.ok(calls.some(u=>u.includes(filter)))
 assert.equal(calls.length,5)
})
test('recommendations exclude known and blocked works and prioritize local overlap',()=>{
 const c=setup()
 c.under=()=>true
 const p=c.discoveryRecord('OpenAlex',w)
 const rows=[p,{...p,doi:'10.1/new',title:'Heterogeneity in federated learning'},{...p,doi:'10.1/excluded'}]
 const ranked=c.recommendLiterature({papers:[{...p,paths:[path],rank:'核心'}],blocked:['10.1/excluded']},rows,path,'federated')
 assert.equal(ranked.length,1)
 assert.match(ranked[0].why,/共同标题词/)
})

test('IEEE only uses prefix-filtered Crossref and IEEE DOI records from OpenAlex',async()=>{
 const c=setup(),calls=[]
 c.academic=async url=>{
  calls.push(url)
  if(url.includes('openalex'))return {results:[w,{...w,doi:'10.1109/123',primary_location:{source:{display_name:'IEEE Transactions on Mobile Computing'}}}]}
  return {message:{items:[{title:[w.title],DOI:'10.1109/123'}]}}
 }
 const f={...conf,sources:['IEEE 专项'],venue:'TMC'}
 const list=await c.searchRound('FL',f,[])
 assert.equal(list.length,1)
 assert.equal(list[0].doi,'10.1109/123')
 assert.equal(c.filterLiterature(list,f).length,1)
 assert.ok(calls.some(u=>u.includes('prefix:10.1109')&&u.includes('Mobile%20Computing')))
})
test('Scholar uses the desktop bridge, extracts citation data and prefers full abstracts',async()=>{
 const c=setup()
 c.send=async(op,raw)=>{
  assert.equal(op,'serp-search')
  assert.deepEqual(JSON.parse(raw),['FL','20','2024','2026'])
  return JSON.stringify({rows:[{title:'[PDF] '+w.title,link:'https://doi.org/10.1/a',publication_info:{authors:[{name:'Alice'}],summary:'Alice - ICML, 2025'},snippet:'fragment',inline_links:{cited_by:{total:14}}}]})
 }
 const rows=await c.searchRound('FL',{...conf,sources:['Google Scholar · SerpApi']},[],1)
 assert.equal(rows[0].citations,14)
 assert.equal(rows[0].year,2025)
 assert.match(rows[0].abstractSource,/片段/)
 const merged=c.combineResults([...rows,c.discoveryRecord('OpenAlex',w)])
 assert.equal(merged.length,1)
 assert.equal(merged[0].abstractSource,'OpenAlex')
})
