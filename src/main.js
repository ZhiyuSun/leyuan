import * as THREE from 'three';
import {Motion,clamp,ease,HEIGHTS} from './motion.js';
import {makeRoute} from './coaster-route.js';
import {CoasterMotion,makeCoaster} from './coaster.js';
import {PendulumMotion} from './pendulum-motion.js';
import {makePendulum} from './pendulum.js';
import {WheelMotion,makeWheelRide} from './wheel.js';
import {HauntMotion} from './haunt-motion.js';
import {makeHotel} from './haunt.js';
import {makeMap} from './park-map.js';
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
import {connectToy,toyEntry} from './toy.js';
import {connectToySound} from './toy-sound.js';

// build.mjs replaces __BILI_TOY__ at compile time so offline bundles omit the SDK adapter.
let toyClosed=false,toySound;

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
let mild=read('mild',null);
let route,updateCoaster,sim,towerChoice=new Motion();
let circuits=read('circuits',0),swings=read('swings',0);
let voyages=read('voyages',0),visits=read('visits',0);
let updatePendulum,updateWheel,hotel,updateMap,overview=false,fly=null;
const rides={
  pendulum:['深空大摆锤','ORBIT','落座出发'],
  coaster:['海啸过山车','TIDAL COASTER','登车出发'],
  tower:['高空跳楼机','DROP TOWER','开始挑战'],
  haunted:['雾港鬼屋','ROOM 307','推门进入'],
  wheel:['星愿摩天轮','WISH WHEEL','进入座舱']
};
const onTower=()=>sim instanceof Motion;
const swinging=()=>sim instanceof PendulumMotion;
const onRail=()=>sim instanceof CoasterMotion;
const onWheel=()=>sim instanceof WheelMotion;
const inHotel=()=>sim instanceof HauntMotion;
const reduced=()=>inHotel()&&!overview?(mild??comfort):comfort;
function syncComfort(){
  $('#comfort').checked=reduced();
  $('#mild').checked=mild??comfort;
  $('#hotelHint').textContent=$('#mild').checked?'机关减速 · 保持距离':'近身机关 · 暗场';
}
let scene,camera,renderer,rider,updatePark,updateGuests,updateCity,updateTower,updateAir,updateBay;
const seatAxis=new THREE.Vector3(1,0,0);
const lean=new THREE.Quaternion();
let autoOverride=null,updateWeather,weatherLevel=0;
let stormOverride=read('storm',null);
const storm=()=>onTower()&&(stormOverride??sim.high);
let time=0,previous=0,view=null,moving=null,lastText='',yaw=0,pitch=0,targetYaw=0,targetPitch=null;
let renderView,locked=false,menuTime=0,touched=false,lastTurn=0;
const keys=new Set();
const menu=()=>sim.phase==='menu';
const ended=()=>sim.phase==='finish';
const helpOpen=()=>panel.open;
function newRide(ride){
  if(ride==='coaster')return new CoasterMotion(route);
  if(ride==='pendulum')return new PendulumMotion();
  if(ride==='wheel')return new WheelMotion();
  if(ride==='haunted')return new HauntMotion();
  return new Motion(towerChoice.top,towerChoice.automatic);
}
function mapMode(active){
  overview=active;
  app.dataset.map=active;
  $('#parkMap').hidden=$('#mapGuide').hidden=!active;
  $('#mapToggle').setAttribute('aria-pressed',active);
  for(const button of document.querySelectorAll('[data-select]')){
    button.setAttribute('aria-pressed',!active&&button.dataset.select===app.dataset.ride);
  }
  $('#railGuide').hidden=active||!onRail();
  $('#towerGuide').hidden=active||!onTower();
  $('#swingGuide').hidden=active||!swinging();
  $('#hauntedGuide').hidden=active||!inHotel();
  $('#wheelGuide').hidden=active||!onWheel();
  $('.setting span').textContent=!active&&inHotel()?'减轻惊吓和晃动，提亮暗处':'减少镜头晃动和视角变化';
  syncComfort();
  resetView();menuTime=0;
  pitch=!active&&onTower()?4.5*DEG:0;
  if(active)updateMap(camera,0,0);
}
function selectRide(ride){
  if(onTower())towerChoice=new Motion(sim.top,sim.automatic);
  sim=newRide(ride);
  app.dataset.ride=ride;
  mapMode(false);
  const [name,subtitle,startLabel]=rides[ride];
  $('.ride-title').textContent=name;
  $('h1 small').textContent=subtitle;
  $('.ride-summary').hidden=onTower();
  $('#rideStats').hidden=inHotel();
  $('.route-note').hidden=inHotel();
  $('#hotelNote').hidden=!inHotel();
  $('#meter').hidden=inHotel();
  $('#looktip span').textContent=inHotel()?'自动前进，拖动环顾四周':onWheel()?'左右拖动，环顾整座海湾':'拖动环顾四周，向上滑动看脚下';
  $('#results h2').textContent=inHotel()?'平安离开旅馆':onWheel()?'一圈观景结束':'挑战成功！';
  $('#again span').textContent=inHotel()?'再探一次':'再坐一次';
  $('.stats').hidden=inHotel();
  $('.selector').hidden=$('.modes').hidden=!onTower();
  $('#altLabel').textContent=onTower()?'挑战高度':'最高点';
  $('#feat').textContent=swinging()?'最大摆角 170°　·　自转三圈':onRail()?'完整绕行 '+Math.round(route.length)+' 米':'双重坠落';
  $('#startLabel').textContent=startLabel;
  if(!inHotel()&&!onTower()){
    const [length,unit,measure,features]=onWheel()?[sim.cabins,' 座','观景舱','海上日落　·　星灯升空']:
      swinging()?[Math.round(sim.maxAngle),'°','最大摆角','近乎倒挂　·　加速回摆']:
      [Math.round(route.length),' m','轨道全长','104° 俯冲　·　跨桥翻滚'];
    $('#rideLength').textContent=length;
    $('#unit').textContent=unit;
    $('#measure').textContent=measure;
    $('#speedUnit').textContent=onWheel()?' 秒':' km/h';
    $('#speedTitle').textContent=onWheel()?'观景停留':'最高时速';
    $('#rideTime').textContent=Math.round(sim.duration);
    $('#rideHeight').textContent=Math.round(sim.top);
    $('#rideSpeed').textContent=onWheel()?sim.dwell:Math.round(sim.maxV*3.6);
    $('#features').textContent=features;
    if(onWheel())$('#feat').textContent='云端观景　·　完整一圈';
  }
  heightButtons();
}
function choose(ride){
  if(!menu())return;
  fly=overview&&!comfort&&ride!=='tower'&&ride!=='haunted'?{
    origin:camera.position.clone(),orientation:camera.quaternion.clone(),fov:camera.fov
  }:null;
  selectRide(ride);audio.cue('tap');
}
function heightButtons(){
  const selected=onTower()?sim:towerChoice;
  document.querySelectorAll('[data-height]').forEach(b=>{
    b.setAttribute('aria-pressed',+b.dataset.height===selected.top);
  });
  $('#storm').setAttribute('aria-checked',stormOverride??selected.high);
  $('#auto').setAttribute('aria-checked',selected.automatic);
  $('#best').textContent=inHotel()?'已探访　'+visits+' 次':onTower()?'最高纪录　'+(record?record+' m':'—'):
    '已乘坐　'+(onRail()?circuits:onWheel()?voyages:swings)+' 次';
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
  $('#summary').textContent=inHotel()?sim.title+'　·　已走过 '+Math.round(sim.distance)+' m':
    onWheel()?'当前高度 '+Math.round(sim.height)+' m　·　已转过 '+Math.round(sim.angle/DEG)+'°':
    swinging()?'当前摆角 '+Math.round(Math.abs(sim.angle)/DEG)+'°　·　高度 '+Math.round(sim.height)+' m':onRail()?'已行驶 '+Math.round(sim.distance)+' / '+Math.round(route.length)+' m':'当前高度 '+Math.round(sim.height)+' m　·　目标 '+sim.top+' m';
  $('#continue').hidden=name==='results';
  $('.setting').hidden=name==='results';
  $('#home').hidden=name==='guide';
  $('#continue').textContent=name==='guide'?'知道了':inHotel()?'继续探索':onWheel()?'继续观景':'继续挑战';
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
  $(name==='results'?'#again':'#continue').focus({preventScroll:true});
  soundFrame(0,!ended());
}
function closePanel(){
  if(ended()){goHome();return}
  panel.close();
  previous=performance.now();
  unlockSound();
}
function unlockSound(){
  if(__BILI_TOY__)toySound.unlock();
  else if(!muted)audio.unlock();
}
function resetView(){
  pitch=0;yaw=0;targetYaw=0;targetPitch=null;moving=null;keys.clear();touched=false;
}
function goHome(){
  if(panel.open)panel.close();
  $('#notice').hidden=true;
  selectRide(app.dataset.ride);refresh();
  if(__BILI_TOY__)toySound.unlock();
}
function start(){
  if(overview)return;
  fly=null;
  if(panel.open)panel.close();
  resetView();
  if(onTower())towerChoice=new Motion(sim.top,sim.automatic);
  sim=newRide(app.dataset.ride);sim.start();
  unlockSound();audio.cue('tap');
  if(onRail())pitch=12*DEG;
  if(swinging())pitch=19*DEG;
  previous=performance.now();locked=false;
  refresh();
}
function lookAt(x,y){
  if(menu()||helpOpen())return;
  touched=true;lastTurn=time;
  targetYaw=onWheel()||inHotel()?targetYaw+x:clamp(targetYaw+x,-1.79,1.79);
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
  if(swinging()&&phase==='lock'&&t>1.6)text=t<3.24?'登车平台下降':'准备起摆';
  if(phase==='launch')text='开始起摆';
  if(phase==='dispatch'&&t<3)text='列车出站';
  if(phase==='chain'&&t<3.8)text='链条提升';
  if(phase==='lift')text='上升中  ·  '+top+' m';
  if(phase==='tilt')text='座椅前倾';
  if(phase==='hold')text=auto?'等待随机释放…':'已到达 '+top+' 米塔顶';
  if(phase==='drop')text=sim.lap?'二次坠落':'自由落体';
  if(phase==='brake')text='制动中';
  if(phase==='bounce')text='回弹';
  if(phase==='dock')text=swinging()?(t<1.6?'登车平台上升':'安全压杆解锁'):'正在停靠';
  if(phase==='return')text='正在平稳返回';
  if(phase==='boarding')text=t<2.75?'舱门关闭':'准备出发';
  if(phase==='panorama'&&t<2.4)text='到达最高点';
  if(phase==='arrival')text='返回站台';
  if(text!==lastText){$('#phase').textContent=text;lastText=text}
  $('#looktip').hidden=!['lift','dispatch','launch','ascent','lobby'].includes(phase)||t>6.6||touched;
  $('#actions').hidden=phase!=='hold'||auto;
  $('#cancelAuto').hidden=phase!=='hold'||!auto;
  if(inHotel())return;
  $('#alt').textContent=Math.round(sim.height);
  $('#angle').hidden=!swinging();
  if(swinging())$('#angle').textContent='摆角 '+Math.round(Math.abs(sim.angle)/DEG)+'°';
  $('#kph').textContent=Math.round(Math.abs(sim.speed)*3.6);
  $('.track i').style.width=(100*sim.height/top)+'%';
}
function refresh(){
  const current=sim.phase;
  if(view!==current){
    view=current;
    app.dataset.phase=current;
    $('#stay').hidden=current!=='panorama';
    if(current==='panorama'){
      $('#stay').setAttribute('aria-pressed','false');
      $('#stay span').textContent='多看一会儿';
    }
    document.body.classList.toggle('riding',!menu());
    $('#menu').hidden=!menu();$('#game').hidden=menu()||ended();
    $('#help').hidden=!menu();$('#pause').hidden=menu()||ended();
    if(current==='menu'){resetView();menuTime=0;audio.clearShots()}
    document.body.classList.toggle('fast',['drop','slip','hang','brake','rebound','dive','loop','turn','airtime','run','swing','apex'].includes(current));
    if(current==='tilt'){audio.cue('top');audio.cue('tilt')}
    if(current==='slip')audio.cue('slip');
    if(current==='hang')audio.cue('catch');
    if(current==='rebound')audio.cue('rebound');
    if(current==='drop')audio.cue('release');
    if(onTower()&&current==='brake')audio.cue('land');
    if(current==='finish'){
      if(onRail())save('circuits',++circuits);
      else if(swinging())save('swings',++swings);
      else if(onWheel())save('voyages',++voyages);
      else if(inHotel()){
        save('visits',++visits);
        $('#feat').textContent='雾港旅馆　·　平安通过';
      }
      else{record=Math.max(sim.top,record);save('best',record)}
      audio.cue('finish');
      $('#feat').hidden=onTower()&&!sim.high;
      if(!inHotel()){
        $('#finalAlt').textContent=Math.round(sim.top);
        $('#finalSpeed').textContent=Math.round(sim.peak*3.6);
      }
      showPanel('results');
    }
  }
  if(!menu()&&!ended())updateText();
}
function onInput(){
  for(const button of document.querySelectorAll('[data-select],[data-pin]')){
    button.onclick=()=>choose(button.dataset.select||button.dataset.pin);
  }
  $('#mapToggle').onclick=()=>{fly=null;mapMode(!overview);audio.cue('tap')};
  heightButtons();
  $('#mild').onchange=$('#comfort').onchange=e=>{
    if(inHotel()&&!overview){mild=e.target.checked;save('mild',mild)}
    else{comfort=e.target.checked;save('comfort',comfort)}
    syncComfort();
  };
  document.querySelectorAll('[data-height]').forEach(b=>{
    b.onclick=()=>{sim=new Motion(+b.dataset.height,autoOverride??undefined);heightButtons();audio.cue('tap')};
  });
  if(__BILI_TOY__){
    toySound=connectToySound(audio,{read,save,icon,notice,frame:()=>audioState(0,false)});
  }else{
    setSound();
    document.addEventListener('pointerdown',()=>{if(!muted)audio.unlock()},{passive:true});
    $('#sound').onclick=()=>{
      muted=!muted;save('silent',muted);
      if(!muted)audio.unlock();setSound();audio.cue('tap');
    };
  }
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
  $('#stay').onclick=()=>{
    if(helpOpen()||sim.phase!=='panorama')return;
    sim.toggleStay();
    $('#stay').setAttribute('aria-pressed',String(sim.linger));
    $('#stay span').textContent=sim.linger?'继续转动':'多看一会儿';
    refresh();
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
  $('#center').onclick=()=>{
    yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
    targetPitch=null;targetYaw=0;
  };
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
    if(k==='Space'&&e.target===$('#mild'))return;
    if(helpOpen()){
      if(k==='KeyP'&&!menu()&&!ended()&&!e.repeat)closePanel();
      return;
    }
    if(k.startsWith('Arrow')){
      e.preventDefault();keys.add(k);
      if(menu()&&!e.repeat){
        if(k==='ArrowLeft'||k==='ArrowRight'){
          const names=Object.keys(rides);
          choose(names[(names.indexOf(app.dataset.ride)+(k==='ArrowLeft'?-1:1)+names.length)%names.length]);
          return;
        }
        if(!onTower()||overview)return;
        const h=HEIGHTS,dir=k==='ArrowRight'||k==='ArrowUp'?1:-1;
        const v=h[(h.indexOf(sim.top)+dir+h.length)%h.length];sim=new Motion(v,autoOverride??undefined);heightButtons();
      }
      return;
    }
    if(k==='Escape'&&overview){mapMode(false);return}
    if(k==='Space'&&overview)return;
    if(k==='Space')e.preventDefault();
    if(e.repeat)return;
    if(k==='Space'){
      if(menu())start();
      else if(sim.phase==='panorama')$('#stay').click();
      else release(false);
    }
    if(k==='KeyR')$('#center').click();
    if(k==='KeyM')$('#sound').click();
    if((k==='KeyP'||k==='Escape')&&!menu())showPanel('paused');
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
}
let resolution=1, slowTime=0, quickTime=0;
function resize(){
  const w=__BILI_TOY__?canvas.clientWidth||innerWidth:innerWidth;
  const h=__BILI_TOY__?canvas.clientHeight||innerHeight:innerHeight;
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
  // Once the visitor stops looking around, ease back to the walking path.
  if(inHotel()&&!overview&&!menu()&&!moving&&time-lastTurn>1.7){
    const weight=Math.exp(-dt*2.12);
    targetYaw=Math.atan2(Math.sin(targetYaw),Math.cos(targetYaw))*weight;
    yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
    if(targetPitch!==null)targetPitch=defaultPitch+(targetPitch-defaultPitch)*weight;
  }
  const alpha=1-Math.exp(-dt*((targetPitch===null&&!menu())?5.1:12.8));
  yaw+=(targetYaw-yaw)*alpha;
  pitch+=((targetPitch??defaultPitch)-pitch)*alpha;
  return {pitch,yaw};
}
const parkOnly={phase:'menu',t:0};
function draw(dt){
  const selected=overview?parkOnly:sim;
  rider.group.visible=onTower()&&!overview;
  const gaze=angle=>look(dt,angle);
  if(!overview&&inHotel()){
    hotel??=makeHotel();
    hotel.update(time,sim,camera,reduced(),gaze);
    weatherLevel=0;
    renderView(hotel.scene,camera,{level:0},0);
    return;
  }
  updateWheel(time,selected,camera,comfort,gaze,menuTime);
  updateCoaster(time,selected,camera,comfort,gaze,menuTime);
  updatePendulum(time,selected,camera,comfort,gaze,menuTime);
  if(overview){
    look(dt,0);
    updateMap(camera,yaw,pitch);
  }else if(onTower())drawTower(dt);
  else{
    if(fly){
      const f=ease(menuTime/.9);
      camera.position.lerp(fly.origin,1-f);
      camera.quaternion.slerp(fly.orientation,1-f);
      camera.fov+=(fly.fov-camera.fov)*(1-f);
      if(f===1)fly=null;
    }
    camera.updateProjectionMatrix();
  }
  const weather=updateWeather(sim,storm(),comfort,audio);
  weatherLevel=weather.level;
  wetness(weather.level);
  updateGuests(time,camera);
  updateCity(time,camera);updateTower(time,camera,sim,menu()&&onTower()&&!overview);
  updateBay(time);updateAir(time,camera,sim,comfort,weather);
  updatePark(time,camera,weather);
  renderView(scene,camera,weather,comfort?0:sim.speed,sim.pose?.tangent);
}
function audioState(dt,paused){
  const {phase,t,height,speed,top,distance,load,lateral,lap,auto}=sim;
  return {ride:overview?'tower':app.dataset.ride,phase,t,height,speed,top,distance,load,lateral,lap,auto,comfort:reduced(),
    elapsed:sim.elapsed,linger:sim.linger,angle:sim.angle,omega:sim.omega,spin:sim.spin,weather:weatherLevel,look:yaw,paused,dt};
}
function soundFrame(dt,paused){
  const state=audioState(dt,paused);
  if(__BILI_TOY__)toySound.update(state);
  else audio.update(state);
}
function frame(now){
  if(__BILI_TOY__&&toyClosed)return;
  const dt=Math.min(.12,Math.max(0,(now-previous)*.001));previous=now;
  const paused=helpOpen()&&!ended();
  if(!helpOpen()&&!document.hidden){
    if(dt>0)tuneResolution(dt);
    time+=dt;
    if(menu())menuTime+=dt;
    if(!menu()&&!ended()){
      sim.step(dt);
      if(onTower()&&!locked&&sim.phase==='lock'&&sim.t>=1.15){audio.cue('lock');locked=true}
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
  updateWheel=makeWheelRide(scene);
  route=makeRoute();
  updateCoaster=makeCoaster(scene,route);
  updatePendulum=makePendulum(scene);
  updateMap=makeMap();
  updateCity=makeCity(scene);
  updateWeather=makeWeather(scene);
  updateTower=makeTower(scene);
  updateBay=bay(scene);
  updateAir=makeAir(scene);
  updateGuests=makeGuests(scene,scene.getObjectByName('Tidal • loading platform'),scene.getObjectByName('Orbit'));
  rider=makeRider();scene.add(rider.group);
  resize();window.addEventListener('resize',()=>{resize();draw(0)});
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();if(!menu()&&!ended())showPanel('paused');
    notice('图形设备正尝试恢复，请稍候');
  });
  canvas.addEventListener('webglcontextrestored',()=>{renderer.shadowMap.needsUpdate=true;draw(0)});
  const entry=__BILI_TOY__?toyEntry(Object.keys(rides)):null;
  if(entry?.height)towerChoice=new Motion(entry.height);
  selectRide(entry?.ride||'pendulum');onInput();refresh();
  if(__BILI_TOY__)connectToy({
    icon,notice,
    layout(){resize();draw(0)},
    path:()=> 'index.html?ride='+app.dataset.ride+(onTower()?'&height='+sim.top:''),
    pause(){
      if(!menu()&&!ended()&&!helpOpen())showPanel('paused');
      soundFrame(0,true);
    },
    close(){
      toyClosed=true;
      soundFrame(0,true);
      toySound.close();
      audio.ctx?.close().catch(()=>{});
    }
  });
  draw(0);previous=performance.now();
  $('#loading').classList.add('ready');
  requestAnimationFrame(frame);
}
try{boot()}catch(error){
  console.error(error);$('#loading').classList.add('error');
  $('#loading span').textContent='未能启动乐园。请用支持 WebGL 2 的 Chrome、Edge 或 Safari 打开，并检查浏览器是否已开启硬件加速。';
}
