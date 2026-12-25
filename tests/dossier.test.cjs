const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={structuredClone,crypto,window:{}}
for(const n of ['detail','workspace','library','scholars','teams'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
async function run(){
 const sig={raw:'Li Wu',paper:{doi:'10.1/a',title:'Test'}}
 const oa={doi:'https://doi.org/10.1/a',authorships:[{author:{id:'https://openalex.org/A1',display_name:'Li Wu',orcid:'https://orcid.org/0000-0000-0000-0001'}}]}
 const cr={message:{DOI:'10.1/a',author:[{given:'Li',family:'Wu',ORCID:'0000-0000-0000-0002'}]}}
 c.academic=async url=>url.includes('openalex')?oa:cr
 const check=()=>c.verifySignature({id:'A1'},sig)
 assert.ok((await check()).every(v=>v.status==='跨源 ORCID 冲突'))
 delete cr.message.author[0].ORCID
 assert.equal((await check())[1].status,'仅姓名匹配')
 c.academic=async url=>{if(url.includes('openalex'))return oa;throw Error()}
 const rows=await check()
 assert.equal(rows[0].status,'标识符一致')
 assert.equal(rows[1].status,'来源不可用')
 const state={teams:[],dossiers:['a','b'].map(id=>({...c.dossierFor({},id),notes:id}))}
 c.migrateIdentity(state,'a','b','Li')
 assert.equal(state.dossiers.length,1)
 assert.equal(state.dossiers[0].notes,'b\n\na')
 const sources=[1,2].map(id=>({key:String(id),title:'Paper',abstract:'Some findings '+id,year:2020+id,notes:'secret'}))
 assert.ok(!c.teamPrompt(sources).includes('secret'))
 const evidence=sources.map((p,i)=>({id:i+1,quote:p.abstract}))
 const parse=()=>c.parseTeamReport(JSON.stringify({items:[{kind:'方向变化',text:'test',evidence}]}),sources)
 assert.equal(parse()[0].status,'待审')
 sources[1].year=2021
 assert.throws(parse)
 sources[1].year=2022
 evidence[1].quote='Unknown evidence'
 assert.throws(parse)
 evidence[1]=evidence[0]
 assert.throws(parse)
}
run().catch(e=>{console.error(e);process.exitCode=1})
