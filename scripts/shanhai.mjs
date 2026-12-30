import fs from 'node:fs'
import {deflateSync,crc32} from 'node:zlib'
// Deterministic, offline 16:9 mountain lake. Coordinates in units of image height.
const W=2560,H=1440,raw=Buffer.alloc((W*3+1)*H)
let seed=812
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const grid=Float32Array.from({length:65536},rand)
function noise(x,y){
 const a=Math.floor(x),b=Math.floor(y),i=a+256*b
 let u=x-a,v=y-b;u*=u*(3-2*u);v*=v*(3-2*v)
 return (grid[i&65535]*(1-u)+grid[i+1&65535]*u)*(1-v)+(grid[i+256&65535]*(1-u)+grid[i+257&65535]*u)*v
}
function cloud(x,y){
 let s=0
 for(let a=.51;a>.002;a*=.53){s+=noise(x,y)*a;const n=x*1.68-y*1.19+13;y=y*1.68+x*1.19;x=n}
 return s-.52
}

const mix=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*Math.max(0,Math.min(1,u)))
const shore=.70
const mist=[240,246,231],sea=[118,177,167]
const layers=Array.from({length:7},(_,k)=>Array.from({length:W},(_,i)=>{
 const x=i/W
 const side=Math.pow(Math.abs(x-.49)*2,1.7)
 const rough=cloud(4*x+13*k,k+3)
 const height=.37+k*.069-.33*side*(.37+.1*k)-rough*.42
 return height+(k>3?.09*Math.cos(6*x-3):0)
}))
for(let j=0;j<H;j++)for(let i=0;i<W;i++){
 const x=i/W,y=j/H,p=(W*3+1)*j+1+3*i
 const water=y>shore,depth=y-shore
 const ripple=water?cloud(x*22,y*360):0
 const s=water?shore-depth*.8+ripple*.09: y
 const u=water?Math.max(0,Math.min(W-1,Math.round(i+35*ripple))):i
 const d=Math.hypot((x-.685)*W/H,s-.258)
 const haze=cloud(x*4,s*12)
 let color=mix([147,196,195],mist,s*2.6+haze*.23)
 color=mix(color,[255,228,186],Math.exp(-d*5)*.94)
 if(d<.055)color=mix(color,[255,157,93],.87)
 for(let k=0;k<layers.length;k++){
  const h=layers[k][u]
  if(s<h)continue
  const ink=mix([170,201,192],[13,78,83],k/6)
  const texture=noise(x*160+s*13,s*23)*.07+noise(x*490,s*95)*.04
  color=mix(ink,mist,Math.max(0,s-h)*2.5+texture+haze*.42)
 }
 color=mix(color,mist,Math.exp(-Math.abs(shore-s)*19)*.86)
 if(water){
  color=mix(color,sea,.22+depth+ripple*.27)
  color=mix(color,[255,244,204],Math.exp(-Math.abs(x-.685+ripple*.04)*28)*(.54+ripple*2.4))
 }
 const grain=(rand()-.5)*8
 for(let k=0;k<3;k++)raw[p+k]=Math.max(0,Math.min(255,color[k]+grain))
}
// Distant swifts
for(const [cx,cy,size] of [[.32,.207,22],[.35,.19,13],[.37,.226,16],[.39,.18,9],[.29,.246,11]]){
 for(let x=-size;x<=size;x++){
  const t=Math.abs(x)/size
  const y=cy*H-size*(.32*Math.sin(t*2.4)+x/size*.14)
  for(let a=0;a<(1-t)*size*.13;a++)raw.set([55,96,97],Math.round(y+a)*(W*3+1)+1+3*Math.round(cx*W+x))
 }
}
function int(n){const buf=Buffer.alloc(4);buf.writeUInt32BE(n);return buf}
function chunk(name,b){const body=Buffer.concat([Buffer.from(name),b]);return Buffer.concat([int(b.length),body,int(crc32(body))])}
fs.writeFileSync('themes/shanhai.png',Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([int(W),int(H),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]))
