function Cover({item,full=false}:any){
 const seed=Array.from(item.title as string).reduce((a,t)=>a+t.charCodeAt(0),0)
 const color=palette.nodes[seed%palette.nodes.length],src=coverLink(item.cover)
 const [loaded,ready]=React.useState('')
 return <span aria-hidden="true" className="pressArt" style={{background:'radial-gradient(ellipse at 75% 23%,'+color+'94, transparent 55%),linear-gradient(135deg,#081023,#173654)'}}>
 <svg viewBox="0 0 740 420" preserveAspectRatio="xMidYMid slice">
 <g transform={'translate(490 180) rotate('+(seed%80-40)+')'} fill="none" stroke={color}>
 {Array.from({length:full?48:22},(_,j)=>{
 const a=j/(full?48:22)
 return seed%3===1?<path key={j} strokeOpacity={.35+a*.5} d={'M-580 '+(a*280)+' Q-170 '+(-500+a*970)+' 0 0 T490 '+(280-a*540)}/>:
 <ellipse key={j} rx={180+a*52} ry={30+a*116} cx={seed%3?0:60*Math.sin(a*6.28)} transform={'rotate('+(a*(seed%3?180:75))+')'} opacity={.28+.53*a}/>
 })}
 </g>
 {Array.from({length:full?80:12},(_,n)=><circle key={n} cx={(n*137+seed)%740} cy={(n*n*71+seed)%420} fill="#ffffff" opacity={.18+(n%5)*.12} r={n%8===0?2:1}/>)}
 </svg>
 {src&&<img src={src} referrerPolicy="no-referrer" loading={full?'eager':'lazy'} onLoad={()=>ready(src)} onError={()=>ready('')} style={{opacity:loaded===src?1:0}} alt=""/>}
 </span>
}
function TopStories({slides}:any){
 const [index,set]=React.useState(0)
 const [pause,stop]=React.useState(false)
 const total=slides.length,current=index%total
 const move=step=>set((current+step+total)%total)
 return <section className={'pressHero'+(pause?' paused':'')} aria-label="头条轮播" onKeyDown={e=>{if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1)}}>
 {slides.map(({item},j)=>{
 return <button key={item.url+j} className={'coverSlide'+(j===current?' live':'')} aria-hidden={j!==current} tabIndex={j===current?0:-1} onClick={()=>newsDetail(item)}>
 <Cover item={item} full/>
 <div className="coverWords"><small>{reportLabel(item)}　 /　{newsDate(item.date)}</small>
 <strong title={item.title}>{newsHeadline(newsData,item)}</strong><span>{storyPreview(newsData,item)}</span></div>
 </button>
 })}
 <div className="coverControls">
 <button onClick={()=>newsDetail(slides[current].item)}>查看详情 ↗</button>
 {total>1&&<><div className="pressTracks">{slides.map((r,j)=><button aria-label={'第 '+(j+1)+' 条头条'} aria-current={j===current} key={j} onClick={()=>set(j)}>{j===current&&<i onAnimationEnd={()=>move(1)}/>}</button>)}</div>
 <button aria-label="上一条" onClick={()=>move(-1)}>‹</button>
 <button aria-label={pause?'继续轮播':'暂停轮播'} onClick={()=>stop(!pause)}>{pause?'▶':'Ⅱ'}</button>
 <button aria-label="下一条" onClick={()=>move(1)}>›</button></>}
 </div></section>
}
function HotList({items}:any){
 const now=Date.now()
 const hot=hotNews(items,now)
 return <aside className="pressHot"><h2>AI 热榜 <small title="依据本机采集的报道时效、近期来源组与技术内容排序，不代表全网讨论量">本机订阅</small></h2>
 {!hot.length&&<p>暂无 AI 资讯。可在订阅设置中选择模型发布、开源项目或技术媒体。</p>}
 {hot.map((i,n)=><button key={n} title={newsSignals(i,now).reason+' · '+newsDate(i.date)+' · '+i.title} onClick={()=>newsDetail(i)}><b>{String(n+1).padStart(2,'0')}</b><span>{newsHeadline(newsData,i)}</span></button>)}
 </aside>
}
