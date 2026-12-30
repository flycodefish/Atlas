// Validate historical research changes in backups only.
const changeTypes=['新增证据','新增方案','可能冲突','问题进展','新增问题','关联不足']
function validUpdateAI(ai){
 return !!ai&&changeTypes.includes(ai.kind)&&typeof ai.text==='string'&&!!ai.text.trim()&&ai.text.length<=500&&typeof ai.quote==='string'&&ai.quote.trim().length>=12&&ai.quote.length<=240
}
