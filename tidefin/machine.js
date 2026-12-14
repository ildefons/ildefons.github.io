// Tidefin 0.5 cartridge host. Only the BIOS calls and SCREEN 2 features used by this ROM.
class Tidefin {
 constructor(rom){
  this.rom=rom;
  this.v=new Uint8Array(16384);
  this.mem=new Uint8Array(65536);
  this.frame=new Uint8ClampedArray(256*192*4);
  this.pixel=new Uint32Array(this.frame.buffer);
  this.colors=Uint32Array.from("000000 080d22 21c842 5edc78 354eb0 6476ee d4524d 42ebf5 fc5554 ff8978 e6a629 ffe26c 21b03b d660c3 cccccc ffffff".split(' '),hex=>new Uint32Array(new Uint8Array([...hex.match(/../g).map(s=>parseInt(s,16)),255]).buffer)[0]);
  this.reset();
 }
 reset(){
  const m=this.mem;
  m.fill(0);m.set(this.rom,16384);this.v.fill(0);
  this.base=6144;this.latch=null;
  this.cpu=new Z80({read8:a=>m[a&65535],write8:(a,x)=>m[a&65535]=x},
   {read:()=>0,write:(port,x)=>{
    if((port&255)===152)this.v[this.ptr++]=x;
    if((port&255)!==153)return;
    if(this.latch===null){this.latch=x;return}
    if(x===130)this.base=this.latch*1024;
    else this.ptr=((x&63)<<8)+this.latch;
    this.latch=null;
   }});
  // z80js 0.9.4 swaps the operands of DD 77, breaking both enemy slots.
  this.cpu.ld__ix_d__a=function(){
   this.tStates+=5;
   const offset=(this.read8(this.pc++)<<24)>>24;
   this.write8((this.r1.ix+offset)&65535,this.r1.a)
  };
  this.bursts=[];
  this.cpu.pc=m[16386]+256*m[16387];
  this.step();this.step();
 }
 step(key=0,fire=false){
  const c=this.cpu,r=c.r1,m=this.mem;
  this.bursts=this.bursts.filter(b=>++b.age<12);
  for(let n=0;n<100000;n++){
   const pc=c.pc;
   // v0.5 confirmed shot hit, before the cartridge reuses the slot.
   if(pc===0x41a3){
    this.bursts.push({x:m[r.ix]*8,y:m[r.ix+1]*8+4,age:0})
   }
   if(pc===0x433d){c.pc++;continue} // HALT at vertical blank
   if(pc===0x4363){c.pc=c.doPop();return m[0xc000]} // completed flip
   if(pc<256){
    switch(pc){
     case 71:case 95:break;
     case 92:this.v.set(m.subarray(r.hl,r.hl+r.bc),r.de);break;
     case 213:r.a=key;break;
     case 216:r.a=fire?255:0;break;
     default:throw Error('Unknown BIOS call '+pc)
    }
    c.pc=c.doPop()
   }else c.execute()
  }
  throw Error('Frame timed out')
 }
 draw(ctx){
  const v=this.v,p=this.pixel,c=this.colors;
  for(let y=0;y<192;y++)for(let x=0;x<256;x+=8){
   let i=((y>>6)<<11)+8*v[this.base+32*(y>>3)+(x>>3)]+(y&7);
   let ink=c[v[8192+i]>>4],paper=c[v[8192+i]&15],bits=v[i];
   for(let j=0;j<8;j++)p[y*256+x+j]=(bits&(128>>j))?ink:paper
  }
  for(let n=7;n>=0&&v[6912]!==208;n--){
   const o=6912+n*4,y=v[o]+1,x=v[o+1],base=14336+8*v[o+2],color=c[v[o+3]&15];
   for(let j=0;j<16;j++)for(let i=0;i<16;i++)
    if(v[base+(i>=8?16:0)+j]&(128>>(i&7)))p[(y+j)*256+x+i]=color
  }
  ctx.putImageData(new ImageData(this.frame,256,192),0,0);
  for(const {x,y,age} of this.bursts){
   const radius=4+age*1.6,size=age<4?4:age<8?3:2;
   ctx.fillStyle=age<3?'#fff':age<8?'#ffe26c':'#ff8978';
   for(let i=0;i<8;i++){
    const angle=i*Math.PI/4;
    ctx.fillRect(Math.round(x+radius*Math.cos(angle))-1,Math.round(y+radius*Math.sin(angle))-1,size,size)
   }
  }
 }
}
globalThis.Tidefin=Tidefin;
