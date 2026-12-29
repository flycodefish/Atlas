function trialResults(reply){
 if(!Array.isArray(reply?.results))throw Error('搜索返回格式异常')
 const seen=new Set()
 return reply.results.slice(0,5).flatMap(row=>{
  const url=newsLink(row?.url)
  if(!url||!row.title||typeof row.title!=='string')return []
  const key=newsIdentity({url})
  if(seen.has(key))return []
  seen.add(key)
  const date=Date.parse(row.date)
  return [{url,title:row.title.slice(0,300),date:Number.isFinite(date)?date:0,
   summary:String(row.snippet||row.summary||'').slice(0,500),score:Number.isFinite(row.rerank_score)?row.rerank_score:null}]
 })
}
async function trialRequest(op,value,token=''){
 const raw=await send('ds-'+op,JSON.stringify([value,token]))
 if(!raw)throw Error('请重启新版 Atlas 桌面端')
 const {status,body}=JSON.parse(raw)
 if(status!==200){
  const hint={400:'检查搜索词或网址',401:'官方密钥未通过验证',402:'请检查余额',403:'无访问权限',429:'请求过于频繁'}
  throw Error('HTTP '+status+' · '+(hint[status]||'服务暂时不可用'))
 }
 return JSON.parse(body)
}
function SearchTrial(){
 const key=React.useRef<HTMLInputElement>(null)
 const [stored,status]=React.useState('')
 const [busy,lock]=React.useState('')
 const [msg,report]=React.useState('')
 const [rows,show]=React.useState<any[]>([])
 const [query,edit]=React.useState(()=> 'AI 新模型 发布 after:'+new Date(Date.now()-3*86400000).toISOString().slice(0,10))
 React.useEffect(()=>{send('ds-status').then(status).catch(()=>status(''))},[])
 async function run(op,row=null){
  if(busy)return
  const token=key.current.value.trim().replace(/^Bearer\s+/i,'')
  lock(op);report('')
  const start=performance.now()
  const elapsed=()=>((performance.now()-start)/1000).toFixed(1)+' 秒'
  try{
   if(op==='clear'){
    if(await send('ds-clear')!=='cleared')throw Error('清除失败')
    status('empty');show([]);report('已清除独立搜索密钥')
   }else if(op==='search'){
    show([])
    if(!token&&stored!=='saved')throw Error('请输入 DeepSeek 官方 API Key')
    if(token&&!/^[!-~]+$/.test(token))throw Error('密钥格式有误')
    const result=await trialRequest('search',query.trim(),token)
    const hits=trialResults(result)
    show(hits);status('saved')
    report('搜索耗时 '+elapsed()+' · 返回 '+result.results.length+' 条 · 链接去重后可查看 '+hits.length+' 条')
   }else{
    const result=await trialRequest('fetch',row.url)
    if(typeof result.content!=='string'||!result.content.trim())throw Error('该站点未返回正文')
    show(rows.map(r=>r===row?{...r,excerpt:result.content.slice(0,1800)}:r))
    report('读取耗时 '+elapsed()+' · 正文 '+result.content.length+' 字符，最多预览 1800 字符')
   }
   if(key.current&&op!=='fetch')key.current.value=''
  }catch(e){report(String(e.message||e).slice(0,160))}
  finally{lock('')}
 }
 return <details className="trial"><summary>今日搜索配置 · DeepSeek · {stored==='saved'?'已保存独立密钥':'独立配置'}</summary>
 <small>仅手动测试，保留各篇报道。正式新闻列表会按事件合并。搜索发送关键词，读取发送所选网址。每次成功且有结果约 0.005 元。密钥验证成功后由 Windows 加密保存在本机，与聊天模型分开。</small>
 <label>DeepSeek 官方 API Key<input type="password" autoComplete="off" ref={key} disabled={!!busy} placeholder={stored==='saved'?'留空使用已保存密钥':'请勿填写中转站密钥'}/></label>
 <label>搜索词<input maxLength={500} value={query} disabled={!!busy} onChange={e=>edit(e.target.value)}/></label>
 <div className="row"><button disabled={!!busy||!query.trim()} onClick={()=>run('search')}>测试搜索并保存</button>
 {stored==='saved'&&<button className="flat" disabled={!!busy} onClick={()=>run('clear')}>清除搜索密钥</button>}</div>
 {busy&&<div className="newsPulse"/>}<output role="status">{busy?'正在请求 DeepSeek…':msg}</output>
 {rows.map(r=><article key={r.url}><b>{r.title}</b>
 <small>{new URL(r.url).hostname} · {newsDate(r.date)}{r.score!==null?' · 搜索评分 '+r.score.toFixed(2)+'/3':''}</small>
 <p>{r.summary}</p>
 <button disabled={!!busy} onClick={()=>send('news-open',r.url).catch(()=>{})}>打开原文 ↗</button>
 {r.excerpt?<p className="trialExcerpt">{r.excerpt}</p>:<button disabled={!!busy} onClick={()=>run('fetch',r)}>测试读取正文</button>}
 </article>)}</details>
}
