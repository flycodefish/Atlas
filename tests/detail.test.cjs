const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c={}
for(const n of ['library','detail'])vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','src',n+'.js'),'utf8'),c)
assert.equal(c.abstractText('<jats:title>Abstract</jats:title><jats:p>test &amp; case</jats:p>'),'test & case')
assert.equal(c.abstractOA({abstract_inverted_index:{paper:[1],A:[0]}}),'A paper')
for(const input of ['Title,Abstract Note\nExample,Body','@article{a,title={Example},abstract={Body}}','TY  - JOUR\nTI  - Example\nAB  - Body\nER  - ','[{"title":"Example","abstract":"Body"}]']){
 assert.equal(c.parseLibrary(input).rows[0].abstract,'Body')
}
;(async()=>{
 c.academic=async url=>url.includes('crossref')?{message:{DOI:'10.1/wrong',abstract:'wrong'}}:{doi:'10.1/a',abstract_inverted_index:{match:[0]}}
 assert.equal((await c.fetchAbstract({doi:'10.1/a'})).abstract,'match')
 await assert.rejects(c.fetchAbstract({doi:'10.1/b'}))
 console.log('PASS abstracts and DOI verification')
})()
