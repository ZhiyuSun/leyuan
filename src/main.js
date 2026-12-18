import * as THREE from 'three';
import {Motion,clamp,ease,HEIGHTS} from './motion.js';
import {makeRoute} from './coaster-route.js';
import {CoasterMotion,makeCoaster} from './coaster.js';
import {makeCity} from './city.js';
import {makeTower} from './tower.js';
import {makeAir} from './air.js';
import {bay} from './bay.js';
import {makeWeather} from './weather.js';
import {park} from './park.js';
import {makeRider} from './rider.js';
import {RideAudio} from './audio.js';
import {makeGuests} from './guests.js';
import {wetness} from './finishes.js';
import {lens} from './optics.js';

const $=selector=>document.querySelector(selector);
const canvas=$('#world'), app=$('#app'),panel=$('#panel');
const audio=new RideAudio();
const DEG=Math.PI/180;
const read=(key,fallback)=>{
  try{return JSON.parse(localStorage.getItem('littleGhost.'+key))??fallback}catch{return fallback}
};
const save=(key,value)=>{try{localStorage.setItem('littleGhost.'+key,JSON.stringify(value))}catch{}};
let record=read('best',0),muted=read('silent',false);
let comfort=read('comfort',matchMedia('(prefers-reduced-motion: reduce)').matches);
let route,updateCoaster,sim,towerChoice=new Motion();
let circuits=read('circuits',0);
const onRail=()=>sim instanceof CoasterMotion;
let scene,camera,renderer,rider,updatePark,updateGuests,updateCity,updateTower,updateAir,updateBay;
const seatAxis=new THREE.Vector3(1,0,0);
const lean=new THREE.Quaternion();
let autoOverride=null,updateWeather,weatherLevel=0;
let stormOverride=read('storm',null);
const storm=()=>!onRail()&&(stormOverride??sim.high);
let time=0,previous=0,view=null,moving=null,lastText='',yaw=0,pitch=0,targetYaw=0,targetPitch=null;
let renderView,locked=false,menuTime=0,touched=false;
const keys=new Set();
const menu=()=>sim.phase==='menu';
const ended=()=>sim.phase==='finish';
const helpOpen=()=>panel.open;
function selectRide(ride){
  const coaster=ride==='coaster';
  if(sim&&!onRail())towerChoice=new Motion(sim.top,sim.automatic);
  sim=coaster?new CoasterMotion(route):towerChoice;
  app.dataset.ride=ride;
  for(const button of document.querySelectorAll('[data-select]')){
    button.setAttribute('aria-pressed',button.dataset.select===ride);
  }
  $('.ride-title').textContent=coaster?'海啸过山车':'高空跳楼机';
  $('h1 small').textContent=coaster?'TIDAL COASTER':'DROP TOWER';
  $('.coaster-summary').hidden=$('#railGuide').hidden=!coaster;
  $('.selector').hidden=$('.modes').hidden=$('#towerGuide').hidden=coaster;
  $('#altLabel').textContent=coaster?'最高点':'挑战高度';
  $('#feat').textContent=coaster?'完整绕行 '+Math.round(route.length)+' 米':'双重坠落';
  $('#startLabel').textContent=coaster?'登车出发':'开始挑战';
  $('#rideLength').textContent=Math.round(route.length);
  if(coaster)$('#rideTime').textContent=Math.round(sim.duration);
  $('#rideHeight').textContent=Math.round(route.top);
  $('#rideSpeed').textContent=Math.round(route.maxV*3.6);
  resetView();menuTime=0;
  pitch=coaster?0:4.5*DEG;
  heightButtons();
}
function heightButtons(){
  const selected=onRail()?towerChoice:sim;
  document.querySelectorAll('[data-height]').forEach(b=>{
    b.setAttribute('aria-pressed',+b.dataset.height===selected.top);
  });
  $('#storm').setAttribute('aria-checked',stormOverride??selected.high);
  $('#auto').setAttribute('aria-checked',selected.automatic);
  $('#best').textContent=onRail()?'已乘坐　'+circuits+' 次':'最高纪录　'+(record?record+' m':'—');
}
function icon(id,svg,title){
  const btn=$(id);
  btn.querySelector('use').setAttribute('href','#'+svg);
  btn.title=title;btn.setAttribute('aria-label',title);
}
function setSound(){
  audio.setEnabled(!muted);
  icon('#sound',muted?'sound-off':'sound-on',muted?'开启声音':'关闭声音');
}
function notice(msg){
  const el=$('#notice');
  el.hidden=false;el.textContent=msg;
  clearTimeout(notice.timer); notice.timer=setTimeout(()=>el.hidden=true,2600);
}
function showPanel(name){
  keys.clear();moving=null;
  for(const k of ['guide','paused','results'])$('#'+k).hidden=k!==name;
  $('#summary').textContent=onRail()?'已行驶 '+Math.round(sim.distance)+' / '+Math.round(route.length)+' m':'当前高度 '+Math.round(sim.height)+' m　·　目标 '+sim.top+' m';
  $('#continue').hidden=name==='results';
  $('.setting').hidden=name==='results';
  $('#home').hidden=name==='guide';
  $('#continue').textContent=name==='guide'?'知道了':'继续挑战';
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
  $(name==='results'?'#again':'#continue').focus({preventScroll:true});
  soundFrame(0,!ended());
}
function closePanel(){
  if(ended()){goHome();return}
  panel.close();
  previous=performance.now();
  if(!muted)audio.unlock();
}
function resetView(){
  pitch=0;yaw=0;targetYaw=0;targetPitch=null;moving=null;keys.clear();touched=false;
}
function goHome(){
  if(panel.open)panel.close();
  selectRide(app.dataset.ride);refresh();
}
function start(){
  if(panel.open)panel.close();
  if(!muted)audio.unlock();
  audio.cue('tap');
  resetView();
  sim=onRail()?new CoasterMotion(route):new Motion(sim.top,sim.automatic);sim.start();
  if(onRail())pitch=12*DEG;
  previous=performance.now();locked=false;
  refresh();
}
function lookAt(x,y){
  if(menu()||helpOpen())return;
  touched=true;
  targetYaw=clamp(targetYaw+x,-1.79,1.79);
  targetPitch=clamp((targetPitch??pitch)+y,-.83,1.26);
}
function release(random){
  if(sim.phase!=='hold'||sim.auto||helpOpen())return;
  sim.release(random);
  if(random)audio.cue('tap');
  refresh();
}
function updateText(){
  const {phase,t,top,auto}=sim;
  let text='';
  if(phase==='lock')text=t<1.18?'正在放下安全压杆':'安全压杆已锁定';
  if(phase==='dispatch'&&t<3)text='列车出站';
  if(phase==='chain'&&t<3.8)text='链条提升';
  if(phase==='lift')text='上升中  ·  '+top+' m';
  if(phase==='tilt')text='座椅前倾';
  if(phase==='hold')text=auto?'等待随机释放…':'已到达 '+top+' 米塔顶';
  if(phase==='drop')text=sim.lap?'二次坠落':'自由落体';
  if(phase==='brake')text='制动中';
  if(phase==='bounce')text='回弹';
  if(phase==='dock')text='正在停靠';
  if(phase==='return')text='正在平稳返回';
  if(text!==lastText){$('#phase').textContent=text;lastText=text}
  $('#looktip').hidden=!['lift','dispatch'].includes(phase)||t>6.6||touched;
  $('#actions').hidden=phase!=='hold'||auto;
  $('#cancelAuto').hidden=phase!=='hold'||!auto;
  $('#alt').textContent=Math.round(sim.height);
  $('#kph').textContent=Math.round(Math.abs(sim.speed)*3.6);
  $('.track i').style.width=(100*sim.height/top)+'%';
}
function refresh(){
  const current=sim.phase;
  if(view!==current){
    view=current;
    app.dataset.phase=current;
    document.body.classList.toggle('riding',!menu());
    $('#menu').hidden=!menu();$('#game').hidden=menu()||ended();
    $('#help').hidden=!menu();$('#pause').hidden=menu()||ended();
    if(current==='menu'){resetView();menuTime=0;audio.clearShots()}
    document.body.classList.toggle('fast',['drop','slip','hang','brake','rebound','dive','loop','turn','airtime','run'].includes(current));
    if(current==='tilt'){audio.cue('top');audio.cue('tilt')}
    if(current==='slip')audio.cue('slip');
    if(current==='hang')audio.cue('catch');
    if(current==='rebound')audio.cue('rebound');
    if(current==='drop')audio.cue('release');
    if(!onRail()&&current==='brake')audio.cue('land');
    if(current==='finish'){
      if(onRail())save('circuits',++circuits);
      else{record=Math.max(sim.top,record);save('best',record)}
      audio.cue('finish');
      $('#feat').hidden=!onRail()&&!sim.high;
      $('#finalAlt').textContent=Math.round(sim.top);
      $('#finalSpeed').textContent=Math.round(sim.peak*3.6);
      showPanel('results');
    }
  }
  if(!menu()&&!ended())updateText();
}
function onInput(){
  for(const button of document.querySelectorAll('[data-select]')){
    button.onclick=()=>{selectRide(button.dataset.select);audio.cue('tap')};
  }
  setSound();heightButtons();$('#comfort').checked=comfort;
  $('#comfort').onchange=e=>{comfort=e.target.checked;save('comfort',comfort)};
  document.querySelectorAll('[data-height]').forEach(b=>{
    b.onclick=()=>{sim=new Motion(+b.dataset.height,autoOverride??undefined);heightButtons();audio.cue('tap')};
  });
  document.addEventListener('pointerdown',()=>{if(!muted)audio.unlock()},{passive:true});
  $('#sound').onclick=()=>{
    muted=!muted;save('silent',muted);
    if(!muted)audio.unlock();setSound();audio.cue('tap');
  };
  const requestFull=app.requestFullscreen||app.webkitRequestFullscreen;
  if(!requestFull)$('#screen').hidden=true;
  const isFull=()=>document.fullscreenElement||document.webkitFullscreenElement;
  $('#screen').onclick=async()=>{
    try{
      if(isFull()) await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
      else await requestFull.call(document.documentElement);
    }catch{notice('当前浏览器无法开启全屏')}
  };
  for(const e of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(e,()=>{
    icon('#screen',isFull()?'shrink':'expand',isFull()?'退出全屏':'全屏');
  });
  $('#start').onclick=start;$('#again').onclick=start;
  $('#storm').onclick=()=>{
    stormOverride=!storm();save('storm',stormOverride);audio.cue('tap');heightButtons();
  };
  $('#auto').onclick=()=>{
    autoOverride=sim.automatic=!sim.automatic;audio.cue('tap');heightButtons();
  };
  $('#cancelAuto').onclick=()=>{
    if(sim.phase!=='hold')return;
    sim.auto=false;sim.delay=Infinity;sim.jolt=0;audio.cue('tap');refresh();
  };
  $('#drop').onclick=()=>release(false);$('#random').onclick=()=>release(true);
  $('#return').onclick=()=>{sim.lower();refresh()};
  $('#help').onclick=()=>showPanel('guide');
  $('#pause').onclick=()=>showPanel('paused');
  $('#closePanel').onclick=$('#continue').onclick=closePanel;
  $('#home').onclick=goHome;
  $('#center').onclick=()=>{targetPitch=null;targetYaw=0};
  panel.oncancel=e=>{e.preventDefault();closePanel()};
  document.addEventListener('visibilitychange',()=>{
    keys.clear();moving=null;
    if(document.hidden&&!menu()&&!ended()&&!helpOpen())showPanel('paused');
    if(document.hidden)soundFrame(0,true);
    previous=performance.now();
  });
  window.addEventListener('blur',()=>{keys.clear();moving=null});
  canvas.onpointerdown=e=>{
    if(e.button!==0||helpOpen()||moving)return;
    canvas.setPointerCapture(e.pointerId);
    moving={id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  canvas.onpointermove=e=>{
    if(!moving||moving.id!==e.pointerId)return;
    const dx=e.clientX-moving.x,dy=e.clientY-moving.y;
    const scale=1.7/Math.min(innerWidth,innerHeight);
    if(!menu())lookAt(dx*scale,-dy*scale);
    else {targetYaw=clamp(targetYaw+dx*scale,-.48,.48);targetPitch=clamp((targetPitch??pitch)-dy*scale,-.07,.4)}
    moving.x=e.clientX;moving.y=e.clientY;
  };
  canvas.onlostpointercapture=()=>{moving=null;if(menu()){targetYaw=0;targetPitch=null}};
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;
    const k=e.code;
    if(helpOpen()){
      if(k==='KeyP'&&!menu()&&!ended()&&!e.repeat)closePanel();
      return;
    }
    if(k.startsWith('Arrow')){
      e.preventDefault();keys.add(k);
      if(menu()&&!e.repeat){
        if(k==='ArrowLeft'||k==='ArrowRight'){
          selectRide(onRail()?'tower':'coaster');
          return;
        }
        if(onRail())return;
        const h=HEIGHTS,dir=k==='ArrowRight'||k==='ArrowUp'?1:-1;
        const v=h[(h.indexOf(sim.top)+dir+h.length)%h.length];sim=new Motion(v,autoOverride??undefined);heightButtons();
      }
      return;
    }
    if(k==='Space')e.preventDefault();
    if(e.repeat)return;
    if(k==='Space'){if(menu())start();else release(false)}
    if(k==='KeyR')$('#center').click();
    if(k==='KeyM')$('#sound').click();
    if((k==='KeyP'||k==='Escape')&&!menu())showPanel('paused');
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
}
let resolution=1, slowTime=0, quickTime=0;
function resize(){
  const w=innerWidth,h=innerHeight;
  camera.aspect=w/h;
  const full=Math.min(devicePixelRatio||1,2,Math.sqrt(3145728/(w*h)));
  const floor=Math.min(full,Math.sqrt(470000/(w*h)));
  renderer.setPixelRatio(Math.max(floor,full*resolution));
  renderer.setSize(w,h,false);camera.updateProjectionMatrix();
}
// Use hysteresis so isolated shader compilation, resizing or an occasional
// slow frame never toggles quality. Keep text and controls at native DPI.
function tuneResolution(dt){
  slowTime=clamp(slowTime+(dt>1/27?dt:-dt*2),0,2);
  quickTime=dt<1/51?quickTime+dt:0;
  if(slowTime>1.8&&resolution>.61){
    resolution-=.2;
  }else if(quickTime>6&&resolution<.99){
    resolution+=.2;
  }else return;
  quickTime=slowTime=0;
  resize();
}
function drawTower(dt){
  const {phase,t,height,top,speed}=sim;
  const wind=clamp(Math.abs(speed)/64),fall=clamp(-speed/(sim.high?91:41));
  const fast=phase==='drop'||phase==='brake';
  const leanAngle=sim.tilt*DEG*(comfort?Math.min(12,sim.tiltAngle):sim.tiltAngle);
  let elevation=height+2.08,angle=6+ease(height/39)*18+ease(height/top)*3;
  let fov=67,lock=1,roll=0,weight=0,heave=0;
  const narrow=clamp((1.32-camera.aspect)/.8);
  if(menu()){
    elevation=36+Math.sin(menuTime*.44)*.31;
    angle=4.5+Math.sin(menuTime*.31)*.46;
    fov=68+narrow*23;
  }else{
    if(phase==='lock')lock=ease((t-.15)/1.04);
    if(phase==='dock')lock=1-ease((t-1.55)/.96);
    if(ended())lock=0;
    if(phase==='lift'&&sim.high){
      // A final moment facing the skyline before the chair rolls over.
      angle+=10*ease(height/190)*(1-ease((height/top-.68)/.28));
      angle-=13*ease((height/top-.88)/.12);
    }
    if(phase==='tilt'&&sim.high)angle=14+13*ease(t/sim.tiltTime);
    if(phase==='drop')weight=ease(t/.44);
    if(phase==='brake')weight=1-ease(t/.55);
    if(phase==='slip')weight=.66*Math.sin(t*Math.PI/sim.slipTime);
    if(phase==='rebound')weight=.52*ease((t-sim.powered)/2.6);
    if(!comfort){
      fov+=narrow*10+sim.tilt*4;
      if(fast)fov+=fall*15;
      if(phase==='rebound')fov+=wind*11;
      const shake=phase==='lift'?.075:wind*.29;
      angle+=shake*Math.sin(time*29);
      roll=shake*1.25*Math.sin(time*18)+sim.tilt*.31*Math.sin(time*1.51);
      const shudder=(span,strength)=>Math.sin(t*span)*strength*Math.exp(-t*5);
      if(phase==='hang'){angle+=shudder(19,5);heave=shudder(16,-.049)}
      if(phase==='hold')angle+=shudder(13,1.65);
      if(phase==='drop'){
        angle+=shudder(12,-4);heave=shudder(9,.065);
        if(!sim.high)angle+=7*fall;
      }
      if(phase==='brake'){angle+=shudder(13,4.8);heave=shudder(11,-.071)}
      if(phase==='rebound'){angle+=shudder(14,-3.7);heave=shudder(12,-.072)}
      if(phase==='lock')angle+=4*Math.sin(t/2.25*Math.PI);
    }else{angle=11+ease(height/24)*10;fov+=narrow*10}
  }
  look(dt,angle*DEG);
  // Pivot the seat around the hip, then turn the head in the local frame.
  // This lets the rider see between the rails without looking into their lap.
  lean.setFromAxisAngle(seatAxis,-leanAngle);
  camera.rotation.set(-pitch,yaw,roll*DEG,'YXZ');
  camera.quaternion.premultiply(lean);
  const eyeY=elevation+.68*(Math.cos(leanAngle)-1),eyeZ=-.68*Math.sin(leanAngle);
  camera.position.set(0,eyeY+heave,eyeZ);
  camera.fov=fov;camera.updateProjectionMatrix();
  rider.group.position.set(0,eyeY+(menu()?.05:0),eyeZ);
  rider.group.quaternion.copy(lean);
  rider.update({time,lock,weight,wind});
}
function look(dt,defaultPitch){
  if(keys.size&&!menu()){
    const dx=Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight'));
    const dy=Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'));
    if(dx||dy)lookAt(dx*1.42*dt,dy*1.22*dt);
  }
  const alpha=1-Math.exp(-dt*((targetPitch===null&&!menu())?5.1:12.8));
  yaw+=(targetYaw-yaw)*alpha;
  pitch+=((targetPitch??defaultPitch)-pitch)*alpha;
  return {pitch,yaw};
}
function draw(dt){
  rider.group.visible=!onRail();
  updateCoaster(time,sim,camera,comfort,angle=>look(dt,angle),menuTime);
  if(onRail())camera.updateProjectionMatrix();
  else drawTower(dt);
  const weather=updateWeather(sim,storm(),comfort,audio);
  weatherLevel=weather.level;
  wetness(weather.level);
  updateGuests(time,camera);
  updateCity(time,camera);updateTower(time,camera,sim,menu()&&!onRail());
  updateBay(time);updateAir(time,camera,sim,comfort,weather);
  updatePark(time,camera,weather);
  renderView(scene,camera,weather,comfort?0:sim.speed,sim.pose?.tangent);
}
function soundFrame(dt,paused){
  const {phase,t,height,speed,top,distance,load,lateral,lap,auto}=sim;
  audio.update({ride:app.dataset.ride,phase,t,height,speed,top,distance,load,lateral,lap,auto,
    weather:weatherLevel,look:yaw,paused,dt});
}
function frame(now){
  const dt=Math.min(.12,Math.max(0,(now-previous)*.001));previous=now;
  const paused=helpOpen()&&!ended();
  if(!helpOpen()&&!document.hidden){
    if(dt>0)tuneResolution(dt);
    time+=dt;
    if(menu())menuTime+=dt;
    if(!menu()&&!ended()){
      sim.step(dt);
      if(!onRail()&&!locked&&sim.phase==='lock'&&sim.t>=1.15){audio.cue('lock');locked=true}
      refresh();
    }
    draw(dt);
  }
  soundFrame(dt,paused||document.hidden);
  requestAnimationFrame(frame);
}
function boot(){
  renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  renderView=lens(renderer);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(66,1,.055,5000);
  updatePark=park(scene,renderer);
  route=makeRoute();
  updateCoaster=makeCoaster(scene,route);
  updateCity=makeCity(scene);
  updateWeather=makeWeather(scene);
  updateTower=makeTower(scene);
  updateBay=bay(scene);
  updateAir=makeAir(scene);
  updateGuests=makeGuests(scene,scene.getObjectByName('Tidal • loading platform'));
  rider=makeRider();scene.add(rider.group);
  resize();window.addEventListener('resize',()=>{resize();draw(0)});
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();if(!menu()&&!ended())showPanel('paused');
    notice('图形设备正尝试恢复，请稍候');
  });
  canvas.addEventListener('webglcontextrestored',()=>{renderer.shadowMap.needsUpdate=true;draw(0)});
  selectRide('coaster');onInput();refresh();
  draw(0);previous=performance.now();
  $('#loading').classList.add('ready');
  requestAnimationFrame(frame);
}
try{boot()}catch(error){
  console.error(error);$('#loading').classList.add('error');
  $('#loading span').textContent='未能启动乐园。请用支持 WebGL 2 的 Chrome、Edge 或 Safari 打开，并检查浏览器是否已开启硬件加速。';
}
