(()=>{
 const $=s=>document.querySelector(s), bonus=$('#pearlBonus'), dialog=$('#pearlGame');
 if(!dialog.showModal)return;
 const start=$('#startGame'),prize=$('.prize'),pad=$('#pearlGame .pad'),msg=$('#gameMsg'),pause=$('#pauseGame');
 const canvas=$('#pearlGame canvas'),ctx=canvas.getContext('2d');
 const links=[...document.querySelectorAll('a[data-goatcounter-click="profile/google-scholar"]')];
 const scholar=links[0].href, key='tidefin-moon-pearl-1';
 const gates=links.map((a,i)=>{
  const gate=document.createElement('a');
  gate.href='#pearlGame';gate.textContent=i?'Google Scholar (unlock with Tidefin)':'Full list · Play Tidefin';
  gate.addEventListener('click',e=>{e.preventDefault();openGame()});
  a.replaceWith(gate);return gate
 });
 let won=false,game,loading,active=false,paused=false,frame=0,last,elapsed,stage;
 const held=new Set();
 const track=name=>{try{window.goatcounter?.count({path:'tidefin/'+name,title:'Tidefin '+name,event:true})}catch{}};
 function unlock(){
  won=true;prize.href=scholar;prize.hidden=false;
  gates.forEach((g,i)=>g.replaceWith(links[i]));
  bonus.title='Moon Pearl earned · Open publications or replay';bonus.setAttribute('aria-label',bonus.title);
 }
 try{if(localStorage.getItem(key)==='won')unlock()}catch{}
 function script(name){
  return new Promise((ok,fail)=>{
   const el=document.createElement('script');el.src='tidefin/'+name+'.js?v=051';
   el.onload=ok;el.onerror=fail;document.head.append(el)
  })
 }
 async function load(){
  const res=await fetch('tidefin/Tidefin-v05.rom');
  if(!res.ok)throw Error('Missing ROM');
  const bytes=new Uint8Array(await res.arrayBuffer());
  if(bytes.length!==16384||bytes[0]!==65||bytes[1]!==66)throw Error('Invalid cartridge');
  if(!window.Z80)await script('z80');
  if(!window.Tidefin)await script('machine');
  game=new Tidefin(bytes)
 }
 function stop(){
  cancelAnimationFrame(frame);held.clear();active=paused=false;pad.hidden=true;
  start.hidden=false;start.disabled=false;prize.hidden=!won;pause.textContent='Pause'
 }
 function fail(){
  stop();loading=null;game=null;canvas.hidden=true;start.hidden=true;
  msg.textContent='Game unavailable. You can still browse the publications.';
  prize.href=scholar;prize.hidden=false
 }
 async function openGame(){
  dialog.showModal();stop();canvas.hidden=false;
  msg.textContent='Loading the MSX cartridge…';start.disabled=true;
  try{
   await (loading??=load());
   if(!dialog.open)return;
   game.reset();game.draw(ctx);
   msg.textContent=won?'You brought the Moon Pearl home. The full publication list is unlocked.':'Beat the Reef King and bring the Moon Pearl home to unlock my full publication list. Use ↑ and ↓ to swim. Hold Space to fire, or use the touch controls.';
   start.textContent=won?'Play again':'Play Tidefin';start.disabled=false;
   (won?prize:start).focus()
  }catch{fail()}
 }
 bonus.onclick=openGame;bonus.hidden=false;
 $('#closeGame').onclick=()=>dialog.close();
 dialog.onclose=stop;
 const hints=['Swim with ↑ ↓ and hold Space or Fire to shoot.','Reef King says “So, you think he is qualified?”','You found the Moon Pearl!','Head home! Your shots now travel left.','Almost home…'];
 function loop(now){
  if(!active||paused)return;
  elapsed+=Math.min(now-last,80);last=now;
  try{
   while(elapsed>=20){
    elapsed-=20;
    const phase=game.step(held.has('ArrowUp')?1:held.has('ArrowDown')?5:0,held.has('Space'));
    if(phase!==stage){
     stage=phase;
     if(phase===7||phase===5){
      if(phase===7){
       unlock();try{localStorage.setItem(key,'won')}catch{}
       track('win');msg.textContent='“Very well. You may review his credentials.” The complete publication list is yours.'
      }else msg.textContent='Lost at sea. Try again and hold Fire to keep shooting.';
      stop();start.textContent='Play again';(phase===7?prize:start).focus();break
     }
     msg.textContent=hints[stage]||''
    }
   }
   game.draw(ctx);if(active)frame=requestAnimationFrame(loop)
  }catch{fail()}
 }
 start.onclick=()=>{
  held.clear();game.reset();stage=game.step(0,true);
  msg.textContent=hints[stage];active=true;paused=false;pad.hidden=false;
  start.hidden=prize.hidden=true;last=performance.now();elapsed=0;
  pause.focus({preventScroll:true});track('start');frame=requestAnimationFrame(loop)
 };
 function toggle(){
  if(!active)return;
  held.clear();paused=!paused;pause.textContent=paused?'Resume':'Pause';
  msg.textContent=paused?'Paused. Press P or Resume to continue.':hints[stage];
  if(paused)cancelAnimationFrame(frame);
  else{last=performance.now();frame=requestAnimationFrame(loop)}
 }
 pause.onclick=toggle;
 window.addEventListener('blur',()=>{if(active&&!paused)toggle()});
 dialog.onkeydown=e=>{
  if(!active)return;
  if(e.code==='KeyP'){e.preventDefault();if(!e.repeat)toggle();return}
  if(!paused&&['ArrowUp','ArrowDown','Space'].includes(e.code)){
   e.preventDefault();held.add(e.code)
  }
 };
 dialog.onkeyup=e=>held.delete(e.code);
 pad.querySelectorAll('[data-key]').forEach(el=>{
  const k=el.dataset.key;
  el.onpointerdown=e=>{if(paused)return;e.preventDefault();el.setPointerCapture(e.pointerId);held.add(k)};
  el.onpointerup=el.onlostpointercapture=el.onpointercancel=()=>held.delete(k);
  el.oncontextmenu=e=>e.preventDefault()
 });
})();
