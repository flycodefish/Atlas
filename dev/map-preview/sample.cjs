function demoWorkspace(){
 const root='联邦学习',base=[root,'去中心化联邦学习']
 const problems=[
  ['数据异构','如何减轻标签偏斜导致的梯度偏差？','标签偏斜'],
  ['数据异构','如何提高少数类别的识别率？','少数类识别'],
  ['数据异构','如何降低多步更新引起的客户端漂移？','客户端漂移'],
  ['通信效率','如何减少重复传输？','冗余传输'],
  ['通信效率','如何应对间歇通信造成的模型陈旧？','模型陈旧'],
  ['鲁棒性','如何限制异常更新在邻居间传播？','异常传播'],
  ['鲁棒性','如何在节点掉线时保持模型一致性？','掉线容错'],
  ['资源异构','如何平衡不同设备的训练负载？','负载均衡']
 ]
 const methods=[
  ['协作组织','互补节点分组'],['协作组织','动态选邻'],['数据调度','类别配额采样'],
  ['数据调度','难例重采样'],['本地优化','控制变量'],['本地优化','近端约束'],
  ['通信优化','稀疏传输'],['通信优化','模型缓存'],['鲁棒聚合','邻居可信度加权'],['鲁棒聚合','异常隔离']
 ]
 const labelCatalog=[...problems.map(([group,name])=>({kind:'problem',name,groups:[group]})),
  ...methods.map(([group,name],i)=>({kind:'method',name,groups:i===1?[group,'通信优化']:[group]}))]
 const pairs=[[0,0,2],[0,2],[0,1,4],[0,4],[0,0],[0,0,1],[1,2],[1,3],[1,2,3],[1,0,2],[2,4],[2,5],[2,4,5],[2,0],[3,6],[3,6,1],[3,7],[3,6,7],[4,7],[4,7,1],[4,8],[4,1],[5,8,9],[5,9],[5,8],[5,1,9],[6,1],[6,7],[6,0,1],[6,8],[7,1],[7,0],[7,2],[7,6],[7,1,2],[7,0,6]]
 const names=['林澄','江宁','周亦然','沈青','方禾','许知远','罗辰','吴松','苏晴','赵言','白岚','陈越'].map(n=>'模拟·'+n)
 const papers=pairs.map(([q,...routes],i)=>{
  const [field,problem,topic]=problems[q],method=routes.map(m=>methods[m][1])
  const uid='demo-'+String(i+1).padStart(2,'0')
  const authors=[...new Set([names[q],names[(q+1+i%3)%12],names[8+i%4]])]
  const year=2020+(i*5+q)%7
  const paths=[[...base,field,topic]]
  if(i%4===0)paths.push([root,'边缘智能',i%8?'资源调度':'端侧训练'])
  const other=({0:1,2:2,7:0,12:0,15:7,19:6,22:6,28:4,34:1})[i]
  return {uid,title:'【模拟 '+uid.slice(-2)+'】面向'+topic+'的'+method.join('与')+'研究',authors,year,paths,
   rank:i%6?'相关':'核心',date:year+'-06-12',doi:'',tags:[],venue:'模拟研究集',source:'地图演示',
   abstract:'虚构文献，仅用于展示地图。研究问题：'+problem+' 本例使用'+method.join('和')+'，在固定训练预算下比较不同节点配置与协作策略。无真实实验结果。',
   concepts:{problem:[problem,...(other===undefined?[]:[problems[other][1]])],method},
   lineage:i&&pairs[i-1][0]===q?[{target:'demo-'+String(i).padStart(2,'0'),kind:'改进',note:'演示关联'}]:[]}
 })
 return {step:5,appearance:{theme:'paper',intro:false},path:base,topics:[base],papers,labelCatalog,name:'模拟工作区',enabled:false,blocked:[],people:[],suggestions:[]}
}
if(typeof module!=='undefined')module.exports=demoWorkspace
