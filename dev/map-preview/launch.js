const launch=document.createElement('button')
launch.textContent='查看模拟地图'
launch.style.cssText='position:fixed;right:18px;bottom:62px;z-index:9000;background:var(--accent);color:var(--solid);border-radius:18px;padding:7px 15px'
launch.onclick=()=>{
 const box=document.createElement('div')
 box.style.cssText='position:fixed;inset:0;z-index:10000;background:#fff'
 const frame=document.createElement('iframe')
 frame.src='demo.html'
 frame.title='Atlas 模拟工作区'
 frame.style.cssText='width:100%;height:100%;border:0'
 const close=document.createElement('button')
 close.textContent='退出模拟'
 close.style.cssText='position:absolute;right:12px;top:7px;padding:7px 14px;border-radius:16px;background:#006e62;color:white'
 close.onclick=()=>{box.remove();launch.focus()}
 box.append(frame,close)
 document.body.append(box)
}
document.body.append(launch)
