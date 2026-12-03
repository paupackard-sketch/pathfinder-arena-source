const zlib=require('zlib'),fs=require('fs');
function crc32(b){let c,t=crc32.t;if(!t){t=crc32.t=[];for(let n=0;n<256;n++){c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}}c=0xffffffff;for(const x of b)c=t[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function decode(file){const b=fs.readFileSync(file);let p=8,w,h,ct,bd,pal=null,trns=null,idat=[];
while(p<b.length){const l=b.readUInt32BE(p),t=b.toString('latin1',p+4,p+8),d=b.subarray(p+8,p+8+l);
if(t==='IHDR'){w=d.readUInt32BE(0);h=d.readUInt32BE(4);bd=d[8];ct=d[9]}else if(t==='PLTE')pal=d;else if(t==='tRNS')trns=d;else if(t==='IDAT')idat.push(d);p+=12+l}
if(bd!==8)throw new Error('bd '+bd);const ch={0:1,2:3,3:1,4:2,6:4}[ct];const raw=zlib.inflateSync(Buffer.concat(idat));
const st=w*ch,out=Buffer.alloc(h*st);let q=0;
for(let y=0;y<h;y++){const f=raw[q++];for(let x=0;x<st;x++){const a=x>=ch?out[y*st+x-ch]:0,u=y?out[(y-1)*st+x]:0,c=(x>=ch&&y)?out[(y-1)*st+x-ch]:0;let v=raw[q++];
if(f===1)v+=a;else if(f===2)v+=u;else if(f===3)v+=(a+u)>>1;else if(f===4){const pp=a+u-c,pa=Math.abs(pp-a),pb=Math.abs(pp-u),pc=Math.abs(pp-c);v+=(pa<=pb&&pa<=pc)?a:(pb<=pc?u:c)}out[y*st+x]=v&255}}
const rgba=Buffer.alloc(w*h*4);
for(let i=0;i<w*h;i++){let r,g,bl,a=255;if(ct===6){[r,g,bl,a]=[out[i*4],out[i*4+1],out[i*4+2],out[i*4+3]]}else if(ct===2){[r,g,bl]=[out[i*3],out[i*3+1],out[i*3+2]]}else if(ct===3){const k=out[i];r=pal[k*3];g=pal[k*3+1];bl=pal[k*3+2];a=trns&&k<trns.length?trns[k]:255}else if(ct===4){r=g=bl=out[i*2];a=out[i*2+1]}else{r=g=bl=out[i]}
rgba[i*4]=r;rgba[i*4+1]=g;rgba[i*4+2]=bl;rgba[i*4+3]=a}
return {w,h,data:rgba}}
function encode(img,file){const {w,h,data}=img;const raw=Buffer.alloc((w*4+1)*h);for(let y=0;y<h;y++){raw[y*(w*4+1)]=0;data.copy(raw,y*(w*4+1)+1,y*w*4,(y+1)*w*4)}
const ch=(t,d)=>{const b=Buffer.alloc(12+d.length);b.writeUInt32BE(d.length,0);b.write(t,4,'latin1');d.copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,8+d.length)),8+d.length);return b};
const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=6;
fs.writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',ih),ch('IDAT',zlib.deflateSync(raw)),ch('IEND',Buffer.alloc(0))]))}
module.exports={decode,encode};
