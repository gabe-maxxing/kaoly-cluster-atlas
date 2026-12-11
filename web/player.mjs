export async function playAtlas(resources) {
  const [{analyse},{makeScene,duration}] = await Promise.all([import(resources.engine),import(resources.scene)]);
  async function get(name,format) {
    const response=await fetch(resources[name]);
    if (!response.ok) throw Error('Could not load '+name);
    return response[format]();
  }
  const [wasm,packet,projection,labels]=await Promise.all([
    get('wasm','arrayBuffer'),get('signals','arrayBuffer'),get('projection','json'),get('labels','json')]);
  const model=await analyse(wasm,new Uint8Array(packet));
  const {backgrounds,foreground}=makeScene(model,projection,labels,resources);
  const el=id=>document.getElementById(id);
  const base=el('static'),overlay=el('moving'),slider=el('seek'),button=el('play'),time=el('time');
  const nav=[...document.querySelectorAll('button[data-chapter]')];
  const frames=new Map(); // At most 240 quantized slots, shared by replay and scrubbing.
  const svgNodes=new Map();
  let activeChapter=-1,lastState='',lastTick=-1,position=0,origin=0,request=0,playing=false;
  function paint(seconds) {
    const tick=Math.min(duration*12-1,Math.floor(seconds*12));
    if (tick===lastTick) return;
    lastTick=tick;
    if (!frames.has(tick)) {
      const frame=foreground(tick/12);
      const key=frame.chapter+'/'+frame.step;
      if (!svgNodes.has(key)) svgNodes.set(key,frame.scene);
      frames.set(tick,{chapter:frame.chapter,key});
    }
    const {chapter,key}=frames.get(tick);
    if (chapter!==activeChapter) {
      base.innerHTML=backgrounds[chapter];
      nav.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===chapter)));
      activeChapter=chapter;
    }
    if (key!==lastState) {
      overlay.innerHTML=svgNodes.get(key);
      lastState=key;
    }
    slider.value=String(tick);
    time.textContent=String(Math.floor(seconds)).padStart(2,'0')+' / 20 s';
  }
  function advance(now) {
    position=((now-origin)/1000)%duration;
    paint(position);
    request=requestAnimationFrame(advance);
  }
  function toggle(on) {
    playing=on;
    cancelAnimationFrame(request);
    button.textContent=on?'Pause':'Play';
    if (on) {
      origin=performance.now()-position*1000;
      request=requestAnimationFrame(advance);
    }
  }
  function seek(t) {
    position=t;
    origin=performance.now()-t*1000;
    paint(t);
  }
  button.addEventListener('click',()=>toggle(!playing));
  slider.addEventListener('input',()=>seek(Number(slider.value)/12));
  nav.forEach((b,i)=>b.addEventListener('click',()=>seek(i*5)));
  document.addEventListener('visibilitychange',()=>{if(document.hidden) toggle(false);});
  paint(0);
  el('status').hidden=true;
  button.disabled=slider.disabled=false;
  nav.forEach(b=>b.disabled=false);
  toggle(!matchMedia('(prefers-reduced-motion: reduce)').matches && !document.hidden);
}
