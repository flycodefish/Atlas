function StoryChat({item,open,hide,selection,setSelection,busy,wait}:any){
 const [turns,update]=React.useState<any[]>([])
 const [draft,edit]=React.useState('')
 const [pending,setPending]=React.useState('')
 const [error,fail]=React.useState('')
 const input=React.useRef<HTMLTextAreaElement>(null)
 const log=React.useRef<HTMLDivElement>(null)
 const alive=React.useRef(true)
 React.useEffect(()=>()=>{alive.current=false},[])
 React.useEffect(()=>{if(open)input.current?.focus({preventScroll:true})},[open,selection])
 React.useLayoutEffect(()=>{
  if(open&&log.current)log.current.scrollTop=log.current.scrollHeight
 },[open,busy,turns,error])
 async function ask(){
  const question=draft.trim()
  if(!question||busy)return
  wait(true);fail('');setPending(question);edit('');input.current?.focus({preventScroll:true})
  try{
   if(!newsModelID()||endpoint()!==s.bound)throw Error('请先在设置中连接并保存 AI 模型。')
   const messages=storyMessages(item,turns,question,selection)
   messages[0].content=atlasLocale.prompt(messages[0].content)
   const response=await modelResponse(s.bound,'chat',JSON.stringify({model:s.model.trim(),stream:false,messages}),true)
   const reply=parseStoryReply(response.choices?.[0]?.message?.content,item)
   if(!alive.current)return
   update([...turns,{question,selection,reply}].slice(-12))
   setPending('');setSelection('')
  }catch(e){if(alive.current)fail(String(e.message||e).slice(0,180))}
  finally{if(alive.current)wait(false)}
 }
 return <aside className="storyChat" aria-label="本篇问答" aria-hidden={!open} ref={el=>{if(el)el.inert=!open}}>
 <div className="chatBar"><b>✦ 本篇问答</b><span className="space"/>
 <button className="flat" disabled={busy} onClick={()=>{update([]);setPending('');edit('');fail('');setSelection('')}}>清空</button>
 <button className="flat" aria-label="收起问答" onClick={hide}>收起 →</button></div>
 <div className="storyLog" ref={log} role="log">
 {!turns.length&&!busy&&<><h3>想了解哪部分？</h3>
 {['用一个例子解释核心思想','和常见方法相比，改变了什么？','哪些结论还需要进一步验证？'].map(q=><button key={q} onClick={()=>{edit(atlasLocale.t(q));input.current?.focus()}}>{atlasLocale.t(q)}</button>)}</>}
 {turns.map(({question,selection,reply},i)=><div key={i} className="storyTurn">
 {selection&&<blockquote>{selection}</blockquote>}<p className="storyQuestion">{question}</p>
 {reply.answer&&<><b>据本篇材料</b><p>{reply.answer}</p><details><summary>核对原文</summary><blockquote>{reply.quote}</blockquote></details></>}
 {reply.background&&<><b>补充解释 · AI</b><p>{reply.background}</p></>}
 </div>)}
 {pending&&<p className="storyQuestion">{pending}</p>}
 {busy&&<div role="status">正在阅读本篇材料…<div className="newsPulse"/></div>}
 {error&&<p role="alert">{error}</p>}
 </div>
 <div className="chatCompose">
 {selection&&<div className="storySelection"><span title={selection}>{selection}</span><button disabled={busy} aria-label="移除选文" onClick={()=>setSelection('')}>×</button></div>}
 <textarea ref={input} aria-label="向本篇新闻提问" maxLength={2000} value={draft} rows={2} placeholder={selection?'想了解这段话的什么内容？':'输入问题或继续追问…'} onChange={e=>edit(e.target.value)}
 onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.nativeEvent.isComposing){e.preventDefault();if(!busy)ask()}}}/>
 <div className="chatBar"><small>Ctrl + Enter</small><span className="space"/><button className="primary" onClick={ask} disabled={busy||!draft.trim()}>{busy?'回答中…':'发送'}</button></div>
 <small>发送本篇标题、来源与节选、选文、问题及近 3 轮对话至已配置的模型。关闭新闻后清除对话。</small>
 </div></aside>
}
