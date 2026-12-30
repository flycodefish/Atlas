import fs from 'node:fs'
import {deflateSync,crc32} from 'node:zlib'
// Deterministic, offline 16:9 sky. Coordinates in units of image height.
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
for(let j=0;j<H;j++)for(let i=0;i<W;i++){
 const x=i/H,y=j/H,p=(W*3+1)*j+1+3*i
 const f=cloud(x*3,y*3),g=cloud(x*7+5,y*7+f)
 const d=y-.93+.44*x+.46*f+.2*g+.07*Math.sin(5*x)
 const band=Math.exp(-Math.abs(d)*6),veil=band*(.25+Math.abs(g)*3+Math.max(0,f))*Math.exp(-Math.abs(g-.06)*3)
 const hot=band*Math.exp(-Math.abs(d)*22)*Math.max(.1,g*3+.45)
 const a=x-1.53,b=y-.62,r=Math.hypot(a,b),l=(-a*.75-b*.66)/.323
 const edge=Math.exp(-Math.abs(r-.323)*32)*Math.max(0,l),sun=Math.exp(-Math.hypot(a+.25,b+.205)*13)
 const star=rand()<.0017?rand()**3*195:0
 const air=r<.323?Math.pow(.323-r, .5):0
 const light=Math.max(0,l-air*2.35)*(1+g*.26)
 const v=r<.323?[6+light*36,10+light*72,27+light*112]:[7+veil*69+hot*175+star,12+veil*59+hot*91+star,32+veil*172+hot*101+star]
 for(let k=0;k<3;k++)raw[p+k]=Math.min(255,v[k]+edge*[38,67,92][k]+sun*[147,109,76][k]+rand()*2)
}
function int(n){const buf=Buffer.alloc(4);buf.writeUInt32BE(n);return buf}
function chunk(name,b){const body=Buffer.concat([Buffer.from(name),b]);return Buffer.concat([int(b.length),body,int(crc32(body))])}
fs.writeFileSync('themes/cosmos.png',Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([int(W),int(H),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]))
