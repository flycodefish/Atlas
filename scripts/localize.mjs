// Translate presentation literals only. Identifiers, callbacks and data expressions stay untouched.
export function localize(ts,code,dict,missing=new Set()){
 const file=ts.createSourceFile('view.js',code,ts.ScriptTarget.Latest,true)
 const edits=new Map()
 const set=(n,str)=>edits.set(n.getStart(file),[n.end,str])
 function lookup(s){
  const key=s.trim()
  if(!/[\u3400-\u9fff]/.test(key))return s
  if(!Object.hasOwn(dict,key)){missing.add(key);return s}
  return s.replace(key,()=>dict[key])
 }
 function label(n){
  if(!n)return
  if(ts.isStringLiteral(n)){
   if(lookup(n.text)!==n.text)set(n,'atlasLocale.t('+JSON.stringify(n.text)+')')
  }else if(ts.isConditionalExpression(n)){label(n.whenTrue);label(n.whenFalse)}
  else if(ts.isParenthesizedExpression(n))label(n.expression)
  else if(ts.isBinaryExpression(n)){
   if(n.operatorToken.kind===ts.SyntaxKind.PlusToken){label(n.left);label(n.right)}
   else if([ts.SyntaxKind.AmpersandAmpersandToken,ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken].includes(n.operatorToken.kind))label(n.right)
  }
 }
 function visit(n){
  if(ts.isCallExpression(n)){
   const name=n.expression.getText(file)
   const args=n.arguments
   if(name==='React.createElement'){
    if(args[0]?.text!=='option'||args[1]?.properties?.some(p=>p.name?.text==='value'))args.slice(2).forEach(label)
    for(const p of args[1]?.properties||[])if(['title','aria-label','alt','placeholder','label','allLabel'].includes(p.name?.text))label(p.initializer)
   }else if(['btn','notify','confirm','alert','prompt','window.confirm','setMessage','setStatus','setError','Error'].includes(name))label(args[0])
   else if(name==='field'){label(args[1]);label(args[2])}
   else if(/\.toLocale(DateString|TimeString|String)$/.test(name)){
    if(!args.length)edits.set(n.end-1,[n.end-1,'atlasLocale.locale()'])
    else if(args[0].text==='zh-CN')set(args[0],'atlasLocale.locale()')
   }
  }
  if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.EqualsToken&&['textContent','title','placeholder'].includes(n.left.name?.text))label(n.right)
  // Static HTML segments only, never interpolated titles or notes.
  if(ts.isStringLiteral(n)&&/<\/?[a-z][^>]*>|placeholder="/.test(n.text)&&/[一-龥]/.test(n.text)){
   const en=n.text.replace(/(^|>)([^<>]+)(?=<|$)/g,(_,a,b)=>a+lookup(b)).replace(/((?:placeholder|title|aria-label)=")([^"]+)"/g,(_,a,b)=>a+lookup(b)+'"')
   if(en!==n.text)set(n,"(atlasLocale.locale()==='en'?"+JSON.stringify(en)+":"+JSON.stringify(n.text)+")")
  }
  ts.forEachChild(n,visit)
 }
 visit(file)
 let result='',i=0
 for(const [at,[end,str]] of [...edits].sort(([a],[b])=>a-b)){
  result+=code.slice(i,at)+str
  i=end
 }
 return result+code.slice(i)
}
