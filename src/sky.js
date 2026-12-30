const ctx=sky.getContext('2d'), reduced=matchMedia('(prefers-reduced-motion: reduce)')
let phase=0, dest=2, pointer=0, pan=0, last=0
function fit(){
 const d=Math.min(devicePixelRatio,2)
 sky.width=innerWidth*d;sky.height=innerHeight*d;ctx.setTransform(d,0,0,d,0,0)
 wakeSky()
}
function draw(ms,force=false){
 if(!force&&ms>=last&&ms-last<15)return
 last=ms
 pan=motionEnabled()?pan+(pointer-pan)*.055:0
 phase+=(dest-phase)*(motionEnabled() ? .085 : 1)
 const c=ctx,w=innerWidth,h=innerHeight,t=ms*.00024,r=Math.min(w*.207,h*.338)
 c.clearRect(0,0,w,h)
 c.save();c.translate(w*(.725+.09*phase)+pan*13,h*.49);c.scale(r,r)
 c.globalAlpha=1-phase*.8
 const glow=c.createRadialGradient(0,0,.01,0,0,1.75)
 glow.addColorStop(0,palette.colors.halo);glow.addColorStop(.55,palette.colors.halo+'77');glow.addColorStop(1,palette.colors.base+'00')
 c.fillStyle=glow;c.fillRect(-2,-2,4,4)
 const tau=Math.PI*2
 function dot(x,y,s,color){c.beginPath();c.arc(x,y,s,0,tau);c.fillStyle=color;c.fill()}
 for(let j=0;j<86;j++){
  c.beginPath()
  for(let k=0;k<=180;k++){
   let a=k*tau/180,b=j/86,rad=.26+b*.68+.095*Math.sin(3*a+4*b+t)+.066*Math.cos(5*a-4*b-t*.5)
   c.lineTo(rad*Math.cos(a)+.09*Math.cos(5*b+t),rad*Math.sin(a)*.94+.11*Math.sin(6*b))
  }
  c.strokeStyle='rgba(49,196,177,'+(.16+.27*Math.sin(j/85*Math.PI))+')';c.lineWidth=.7/r;c.stroke()
 }
 for(let i=0;i<3;i++){
  c.beginPath();c.ellipse(0,0,1.13,.42+i*.22,-.55+i*.93,0,tau);c.strokeStyle='#29857766';c.stroke()
 }
 for(let i=0;i<170;i++){
  let a=i*2.4+t*.14,b=.13+Math.sqrt(i/170)*1.06
  dot(Math.cos(a)*b,Math.sin(a)*b,(i%4+1)*.45/r,'#0e766885')
 }
 for(let [x,y,label] of [[-.54,-.69,'研究问题'],[.64,-.27,'技术路线'],[-.72,.42,'科研团队'],[.27,.8,'前沿动态']]){
  y+=Math.sin(t*2+x*5)*.03
  dot(x,y,.058,'#fff');dot(x,y,.035,'#007969')
  c.save();c.translate(x,y);c.scale(1/r,1/r);c.fillStyle=palette.colors.ink;c.font='600 13px Microsoft YaHei';if(w>640)c.fillText(label,r*.06+6,-9);c.restore()
 }
 dot(0,0,.105,'#ffffffaa');dot(0,0,.065,'#006c5b');dot(0,0,.022,'white')
 c.restore()
}
let elapsed=0,previous=0
const space=cosmos.getContext('2d')
let skyFrame=0,skyDirty=true
function motionEnabled(){return prefsUI.motion&&!reduced.matches&&!(landscape(palette.id)&&starOptions.eco)}
function wakeSky(){
 skyDirty=true
 if(started&&!skyFrame&&!document.hidden)skyFrame=requestAnimationFrame(frame)
}
function frame(ms){
 skyFrame=0
 if(document.hidden)return
 const delta=Math.min(50,ms-previous);previous=ms
 if(motionEnabled())elapsed+=delta*prefsUI.speed
 if(dest<2)draw(elapsed,skyDirty)
 skyDirty=false
 const w=innerWidth,h=innerHeight
 if(cosmos.width!==w||cosmos.height!==h){cosmos.width=w;cosmos.height=h}
 space.clearRect(0,0,w,h)
 const gulls=palette.id==='voyage'&&starOptions.gulls
 if((prefsUI.stars||gulls)&&oceanTheme(palette.id)){
  seaMotion(space,w,h,elapsed*.001,palette.id==='bubble')
 }else if(prefsUI.stars&&palette.id==='shanhai'){
  space.fillStyle='#fffbcc'
  for(let i=1;i<55*prefsUI.density;i++){
   space.globalAlpha=.36+.28*Math.sin(i+elapsed*.0008)
   space.beginPath();space.ellipse((i*643+elapsed*.006)%w,h*(.68+.29*((i*7)%53)/53)+Math.sin(i+elapsed*.0006)*6,2+i%5,.9,0,0,Math.PI*2);space.fill()
  }
 }else if(prefsUI.stars){
  space.fillStyle=palette.id==='cosmos'?'#e2ebff':palette.id==='deep'?'#a3d9ff':'#15526a'
  for(let i=1;i<420*prefsUI.density;i++){
   space.globalAlpha=.23+.18*Math.cos(i+elapsed*.001)
   space.beginPath();space.arc((i*879.347+Math.sin(elapsed*.00019+i)*7+w)%w,(i*i*68.87+Math.cos(elapsed*.00013+i)*5+h)%h,i%9===0?1.35:.7,0,6.29);space.fill()
  }
 }
 if(motionEnabled()&&(dest<2||prefsUI.stars||gulls))skyFrame=requestAnimationFrame(frame)
}
function backdrop(mode){
 dest=mode;sky.hidden=mode===2
 wakeSky()
}
onresize=fit
onpointermove=e=>{
 pointer=e.clientX/innerWidth-.5
 if(landscape(palette.id)&&starOptions.parallax&&motionEnabled()&&document.body.classList.contains('immersive'))document.documentElement.style.setProperty('--space-x',(-pointer*18)+'px')
}
function refreshMotion(){
 previous=performance.now()
 wakeSky()
 if(typeof scene!=='undefined'&&scene)wakeTree(scene)
}
reduced.addEventListener('change',refreshMotion)
document.addEventListener('visibilitychange',refreshMotion)
fit()

function seaMotion(c,w,h,t,reef){
 c.save()
 c.strokeStyle='#fff';c.lineWidth=1.4
 if(prefsUI.stars)for(let i=1;i<=36*prefsUI.density;i++){
  const x=(i*373)%w+Math.sin(t*.7+i)*11
  c.globalAlpha=.38+.23*Math.sin(i+t)
  c.beginPath()
  if(reef){
   const y=h+14-(i*149+t*(10+i%12))%(h+28),r=2+i%7
   c.arc(x,y,r,0,Math.PI*2);c.stroke();c.beginPath();c.arc(x,y,r*.68,3.5,4.6)
  }else{
   const y=h*(.81+.18*(i%19)/19)+Math.cos(i+t)*3
   c.ellipse(x,y,4+i%8,1,0,0,Math.PI*2)
  }
  c.stroke()
 }
 if(reef||starOptions.gulls)for(let i=0;i<4;i++){
  c.save();c.globalAlpha=.68
  c.translate((t*24+i*37)%(w+260)-155,h*(reef?.59:.24)+Math.sin(t*.7+i)*9+14*(i%2))
  if(reef){
   c.fillStyle=i%2?'#ee8351':'#258ea9'
   c.beginPath();c.ellipse(0,0,10,5,0,0,6.29);c.fill()
   c.beginPath();c.moveTo(-7,0);c.lineTo(-15,-5);c.lineTo(-15,5);c.fill()
   c.fillStyle='white';c.beginPath();c.arc(5,-1,1.6,0,6.29);c.fill()
  }else{
   c.strokeStyle='#416281';const wing=5*Math.sin(3*t+i)
   c.beginPath();c.moveTo(-10,wing);c.quadraticCurveTo(-5,-4,0,2);c.quadraticCurveTo(5,-4,10,wing);c.stroke()
  }
  c.restore()
 }
 c.restore()
}
