import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {HauntMotion} from './src/haunt-motion.js';
import {WheelMotion} from './src/wheel.js';

// Step the two full routes on Web Audio render quantum boundaries. A pause
// freezes ride time. A mute lets the cabin or the visitor keep moving.
const rate=48000,block=15*128,dt=block/rate,frames=[];
function rideFrames(ride,sim,stop,mute){
  frames.push({ride,phase:'menu',reset:true});
  sim.start();
  let pause=0;
  while(sim.phase!=='finish'){
    assert(frames.length<6000);
    const {t,phase,elapsed,height,top,speed,angle,distance}=sim;
    const paused=elapsed>=stop&&pause<18;
    const muted=elapsed>=mute&&elapsed<mute+.84;
    const frame={ride,t,phase,elapsed,height,top,speed,angle,distance,paused,muted};
    if(phase==='music'&&t>=7)frame.look=t<9?1.28:-1.28;
    frames.push(frame);
    if(paused)pause++;
    else sim.step(dt);
  }
  frames.push({ride,phase:'finish',cue:'finish'});
}
rideFrames('wheel',new WheelMotion(),14,71);
rideFrames('haunted',new HauntMotion(),39.3,55);

// Replay the last corridor in comfort mode then leave during a door sound.
frames.push({ride:'haunted',phase:'lobby',reset:true});
const replay=new HauntMotion();
replay.start();
replay.step(64);
while(replay.elapsed<72.55){
  const {t,phase,elapsed,speed,distance}=replay;
  frames.push({ride:'haunted',t,phase,elapsed,speed,distance,comfort:true});
  replay.step(dt);
}
frames.push({ride:'wheel',phase:'boarding',reset:true},{ride:'tower',phase:'menu',reset:true});

const bundle=await build({entryPoints:['src/audio.js'],bundle:true,format:'iife',
  globalName:'parkAudio',loader:{'.mp3':'dataurl'},write:false});
const browser=await chromium.launch();
try{
  const page=await browser.newPage();
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const result=await page.evaluate(async({frames,rate,block})=>{
    let seed=127;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    window.AudioContext=class extends OfflineAudioContext{
      constructor(){super(2,frames.length*block,rate)}
      get state(){return super.state==='suspended'?'running':super.state}
    };
    const a=new parkAudio.RideAudio();
    a.unlock();await a.voicesReady;
    const c=a.ctx;
    let render,steps=0;
    const strike=a.strike.bind(a);
    a.strike=(sound,...args)=>{
      if(sound===a.floorboard)steps++;
      strike(sound,...args);
    };
    for(const [i,frame] of frames.entries()){
      if(a.enabled===!!frame.muted)a.setEnabled(!frame.muted);
      if(frame.cue)a.cue(frame.cue);
      const old=frame.reset?[...a.shots]:[];
      const room=a.hotel;
      a.update(frame);
      if(frame.reset&&(old.some(src=>a.shots.has(src))||room&&room===a.hotel)){
        throw Error('Stale sound or reverb on replay or ride switch');
      }
      const next=i+1<frames.length?c.suspend((i+1)*block/rate):null;
      if(i===0)render=c.startRendering();
      else await c.resume();
      if(next)await next;
    }
    const buffer=await render,L=buffer.getChannelData(0),R=buffer.getChannelData(1);
    let peak=0,silence=0;
    const stats={};
    for(const [i,{phase,t,muted,paused,comfort}] of frames.entries()){
      const extra=phase==='lobby'&&t>=7.3&&t<7.8?'desk':
        phase==='hall'&&t>=4.2&&t<5?'knocks':
        phase==='music'&&t>7.2&&t<8.9?'right':
        phase==='music'&&t>9.2&&t<11.8?'left':
        phase==='music'&&t>12.6&&t<13.2?'stopped':
        phase==='room'&&t>=14.5&&t<15.5?(comfort?'reduced':'approach'):
        phase==='room'&&t>=16&&t<16.8?'dark':null;
      const groups=[muted?'muted':paused?'paused':phase];
      if(extra)groups.push(extra);
      silence=muted||paused?silence+block:0;
      let l=0,r=0,max=0;
      for(let j=i*block;j<(i+1)*block;j++){
        max=Math.max(max,Math.abs(L[j]),Math.abs(R[j]));
        l+=L[j]**2;r+=R[j]**2;
      }
      peak=Math.max(peak,max);
      if(silence>rate*.25&&max>1e-5)throw Error('Mute or pause leaked '+max);
      for(const name of groups){
        const row=stats[name]??={l:0,r:0,n:0};
        row.l+=l;row.r+=r;row.n+=block;
      }
    }
    for(const row of Object.values(stats)){
      row.l=Math.sqrt(row.l/row.n);row.r=Math.sqrt(row.r/row.n);
    }
    return {stats,peak,steps};
  },{frames,rate,block});
  const {stats,peak,steps}=result;
  console.table(stats);
  const energy=row=>row.l+row.r;
  assert(peak<1,'Clipping or invalid sample');
  assert(steps>70&&steps<90,'Unexpected stride count');
  for(const phase of ['boarding','ascent','panorama','descent','arrival','lobby','hall','music','room','exit']){
    assert(Math.min(stats[phase].l,stats[phase].r)>.0001,'Silent '+phase);
  }
  const {boarding,panorama,desk,knocks,right,left,stopped,approach,reduced,dark}=stats;
  assert(energy(boarding)>energy(panorama),'Ride failed to leave the station ambience behind');
  assert(desk.l>desk.r&&knocks.r>knocks.l,'Bell or knocks on wrong side');
  assert(right.r>right.l&&left.l>left.r,'Record did not follow head turns');
  assert(energy(left)>energy(stopped)*1.5,'Record did not stop');
  assert(energy(approach)>energy(reduced)*1.2&&energy(reduced)>energy(dark)*2,'Unbalanced scare or missing hush');
  console.log('Wheel and hotel sound passed, peak',peak,'steps',steps);
}finally{await browser.close()}
