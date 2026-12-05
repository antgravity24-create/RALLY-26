import { terrainTexture } from '../src/game/textures';
import zlib from 'zlib'; import fs from 'fs';
const kinds = ['mud','gravel','forest','rock','grass','dirt'] as const;
const S = 384, W = S*3, H = S*2;
const buf = Buffer.alloc(H*(W*3+1));
kinds.forEach((k,idx)=>{ const d=(terrainTexture(k as any).image as any).data; const ox=(idx%3)*S, oy=Math.floor(idx/3)*S;
 for(let y=0;y<S;y++){ for(let x=0;x<S;x++){ const i=(y*S+x)*4; const o=(oy+y)*(W*3+1)+1+(ox+x)*3; buf[o]=d[i];buf[o+1]=d[i+1];buf[o+2]=d[i+2]; } } });
for(let y=0;y<H;y++) buf[y*(W*3+1)]=0;
function crc(b:Buffer){let c,t=[];for(let n=0;n<256;n++){c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}let r=0xffffffff;for(const x of b)r=t[(r^x)&255]^(r>>>8);return (r^0xffffffff)>>>0}
function chunk(t:string,d:Buffer){const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])}
const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(W,0);ihdr.writeUInt32BE(H,4);ihdr[8]=8;ihdr[9]=2;
fs.writeFileSync('/tmp/tex.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(buf)),chunk('IEND',Buffer.alloc(0))]));
