class Sky {
 constructor(rom){
 const m=this.mem=new Uint8Array(65536),v=this.v=new Uint8Array(16384),p=this.psg=new Uint8Array(16);
 // Flat 48K cartridge. The web player already maps all three ROM pages.
 m.set(rom);m[0xc9d0]=128; // 50 Hz BIOS flag saved by cartridge startup
 let latch=null,ptr=0,row=0,reg=0;
 const cpu=this.cpu=new Z80({read8:a=>m[a&65535],write8:(a,x)=>m[a&65535]=x},{
 read:q=>{switch(q&255){case 153:latch=null;return 128;case 170:return row;case 169:return 255^(row===8?this.keys:row===4?this.special:0);default:return 255}},
 write:(q,x)=>{switch(q&255){
 case 170:row=x&15;break;
 case 160:reg=x&15;break;
 case 161:p[reg]=x;break;
 case 152:v[ptr++&16383]=x;break;
 case 153:if(latch===null){latch=x;break}
 if(x===130)this.base=(latch&15)*1024;
 if(x===128)this.ending=!!(latch&2);
 if(x<128)ptr=((x&63)<<8)+latch;latch=null;
 }}});
 // Correct indexed store operands in the site's z80js build.
 for(const idx of ['ix','iy'])for(const r of 'abcdehln'){
 cpu['ld__'+idx+'_d__'+r]=function(){
 const off=(this.read8(this.pc++)<<24)>>24;
 this.write8(this.r1[idx]+off,r==='n'?this.read8(this.pc++):this.r1[r]);
 }}
 cpu.read8=a=>m[a&65535];cpu.write8=(a,x)=>m[a&65535]=x;
 cpu.pc=0x8144;
 this.image=new ImageData(256,192);
 this.pix=new Uint32Array(this.image.data.buffer);
 this.pal=Uint32Array.from('000000 060913 21c842 5edc78 555bea 7d86fc d4524d 42ebf5 fc5554 ff8978 d4c154 ffe379 21b03b d660c3 cccccc ffffff'.split(' '),hex=>new Uint32Array(new Uint8Array([...hex.match(/../g).map(s=>parseInt(s,16)),255]).buffer)[0]);
 }
 step(keys=0,special=0){
 const previous=this.cpu.pc;
 this.keys=keys;this.special=special;
 if(previous===0x4258||previous===0x5671||previous===0x9401)this.cpu.execute();
 const c=this.cpu;
 for(let n=0;n<200000;n++){
 // The SCREEN 2 finale has its own vertical blank wait and frame loop.
 // The sector transition has a separate vertical blank wait (IN, EI, HALT).
 if(c.pc===0x0885){c.pc=0x0889;c.r1.a=128;return}
 if(c.pc===0x4355||c.pc===0x565c||c.pc===0x93fd){c.pc++;c.r1.a=128}
 if(c.pc===0x4258||c.pc===0x5671||c.pc===0x9401)return;
 c.execute();
 }
 throw Error('Frame stalled '+c.pc.toString(16))
 }
 draw(ctx){
 const p=this.pix,c=this.pal,v=this.v;
 for(let y=0;y<192;y++)for(let x=0;x<256;x+=8){
 const t=v[this.base+32*(y>>3)+(x>>3)];
 // SCREEN 2 divides the display into three 64-line pattern banks.
 const addr=(this.ending?(y>>6)*2048:0)+t*8+(y&7);
 const color=v[8192+(this.ending?addr:t>>3)],bits=v[addr];
 for(let j=0;j<8;j++)p[y*256+x+j]=c[bits&(128>>j)?color>>4:color&15]
 }
 let end=0x3b00;
 while(end<0x3b80&&v[end]!==208)end+=4;
 for(let i=end-4;i>=0x3b00;i-=4){
 const y=v[i]+1,x=v[i+1],b=14336+8*v[i+2],color=c[v[i+3]&15];
 for(let j=0;j<16&&y+j<192;j++)for(let k=0;k<16&&x+k<256;k++)
 if(v[b+j+(k>=8?16:0)]&(128>>(k&7)))p[(y+j)*256+x+k]=color
 }
 ctx.putImageData(this.image,0,0)
 }
}
const el=id=>document.getElementById(id),screenCanvas=document.querySelector('canvas'),ctx=screenCanvas.getContext('2d');
const play=el('play'),shade=el('shade');
let game,rom,paused=false,muted=false,audio,voices=[],last=0,elapsed=0,fire=0,bomb=0,rage=0,stick=0,touchFire=false;
const held=new Set();
function unlock(){
 if(muted||!window.AudioContext)return;
 if(!audio){
  audio=new AudioContext();
  for(let i=0;i<3;i++){
   const tone=audio.createOscillator(),gain=audio.createGain();
   tone.type='square';gain.gain.value=0;tone.connect(gain);gain.connect(audio.destination);tone.start();voices.push({tone,gain})
  }
 }
 if(audio.state==='suspended')audio.resume().catch(()=>{});
}
function mix(){
 if(!game)return;
 const r=game.psg;
 voices.forEach(({tone,gain},i)=>{
  let f=111861/Math.max(1,r[i*2]+256*(r[i*2+1]&15)),v=r[8+i]&15;
  tone.frequency.value=Math.min(16000,f);
  gain.gain.setTargetAtTime(muted||paused||!v||f>16000||(r[7]&(1<<i))?0:.044*Math.pow(.73,15-v),audio.currentTime,.003)
 });
}
function clearKeys(){held.clear();touchFire=false;fire=bomb=rage=stick=0}
function ready(){return game.ending && game.mem[0xc0e3]===1}
function status(){
 play.textContent=paused?'▶ RESUME':ready()?'▶ TITLE SCREEN':game.mem[0xc003]===3?'▶ SKIP INTRO':game.mem[0xc003]===1?'Ⅱ PAUSE':game.mem[0xc003]===2?'▶ PLAY AGAIN':'▶ START';
 shade.hidden=!paused;
}
function reset(){
 if(!rom)return;
 clearKeys();paused=false;game=new Sky(rom);
 for(let i=0;i<18;i++)game.step();
 game.draw(ctx);status();mix()
}
function pause(){
 if(!game||game.mem[0xc003]!==1)return;
 paused=!paused;clearKeys();status();mix()
}
function launch(){
 if(!game)return;
 unlock();if(paused||(!ready()&&game.mem[0xc003]===1))pause();else fire=4
}
play.onclick=launch;
el('reset').onclick=reset;
el('sound').onclick=()=>{muted=!muted;if(!muted)unlock();el('sound').textContent=muted?'SOUND OFF':'SOUND ON';mix()};
screenCanvas.onclick=()=>{if(paused||game?.mem[0xc003]!==1||ready())launch()};
const map={ArrowLeft:16,ArrowRight:128,ArrowUp:32,ArrowDown:64,Space:1,KeyR:0,KeyM:0,KeyP:0};
addEventListener('keydown',e=>{
 if(!(e.code in map)||!game)return;
 e.preventDefault();if(e.repeat)return;
 unlock();if(e.code==='KeyP'){pause();return}
 if(paused&&e.code==='Space')pause();
 held.add(e.code);if(e.code==='Space')fire=3;if(e.code==='KeyM')bomb=3;if(e.code==='KeyR')rage=3
});
addEventListener('keyup',e=>held.delete(e.code));
function unfocus(){clearKeys();if(!paused)pause()}
addEventListener('blur',unfocus);
document.addEventListener('visibilitychange',()=>{if(document.hidden)unfocus()});
for(const id of ['stick','fire','bomb','rage']){
 const b=el(id);
 function move(e){
  if(id!=='stick'||!b.hasPointerCapture(e.pointerId))return;
  const r=b.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
  stick=(x<-14?16:x>14?128:0)|(y<-14?32:y>14?64:0)
 }
 b.onpointerdown=e=>{
  e.preventDefault();unlock();b.setPointerCapture(e.pointerId);b.classList.add('on');
  if(id==='fire'){if(paused)pause();touchFire=true;fire=4}
  if(id==='bomb')bomb=4;if(id==="rage")rage=4;move(e)
 };
 b.onpointermove=move;
 b.onlostpointercapture=()=>{b.classList.remove('on');if(id==='stick')stick=0;if(id==='fire')touchFire=false};
 b.oncontextmenu=e=>e.preventDefault()
}
function gameEvent(name){
 try { window.goatcounter?.count?.({path:'skyrift/'+name,title:'SkyRift '+name,event:true}) }
 catch {} // Analytics failures must never stop the game loop.
}
function frame(now){
 elapsed+=Math.min(80,now-last);last=now;
 if(!paused&&elapsed>=20){
  let keys=stick|(touchFire?1:0);for(const k of held)keys|=map[k];
  const old=game.mem[0xc003],wasReady=ready();
  while(elapsed>=20){
   const closing=game.ending,playing=game.mem[0xc003]===1,finished=ready();
   game.step(keys|(fire>0?1:0),(bomb>0?4:0)|(rage>0?128:0));
   if(!playing&&game.mem[0xc003]===1)gameEvent('start');
   if(!finished&&ready())gameEvent('complete');
   if(closing&&!game.ending){clearKeys();keys=0}
   if(fire)fire--;if(bomb)bomb--;if(rage)rage--;elapsed-=20
  }
  game.draw(ctx);mix();if(old!==game.mem[0xc003]||wasReady!==ready())status()
 }
 if(paused)elapsed=0;
 requestAnimationFrame(frame)
}
fetch('SkyRift-v099a.rom').then(r=>r.arrayBuffer()).then(buf=>{
 if(buf.byteLength!==49152||!window.Z80)throw Error();
 rom=new Uint8Array(buf);reset();play.disabled=false;requestAnimationFrame(frame)
}).catch(()=>{play.textContent='RELOAD TO RETRY';play.disabled=false;play.onclick=()=>location.reload()});
