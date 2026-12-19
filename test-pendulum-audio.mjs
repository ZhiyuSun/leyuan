import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {PendulumMotion} from './src/pendulum-motion.js';

// Step the ride at audio quantum boundaries. Pause midway through a cheer
// and mute the brakes while the simulation continues to advance.
const rate=48000, block=15*128, dt=block/rate, frames=[];
const sim=new PendulumMotion();
sim.start();
let pauses=0;
while(sim.phase!=='finish'){
  assert(frames.length<110/dt);
  const {phase,t,elapsed,angle,omega,spin,height,top,speed,load,lateral}=sim;
  const paused=elapsed>17&&pauses<20;
  const muted=phase==='brake'&&t>3.7&&t<4.6;
  frames.push({ride:'pendulum',phase,t,elapsed,angle,omega,spin,height,top,speed,load,lateral,paused,muted});
  if(paused)pauses++;
  else sim.step(dt);
}
const full=frames.length;
frames.push({ride:'pendulum',phase:'finish',cue:'finish'}, {...frames[0],reset:true},
  frames.find(f=>f.phase==='launch'&&f.t>1.51),
  {ride:'coaster',phase:'menu',reset:true},{ride:'tower',phase:'menu',reset:true});

const bundle=await build({entryPoints:['src/audio.js'],bundle:true,format:'iife',
  globalName:'parkAudio',loader:{'.mp3':'dataurl'},write:false});
const browser=await chromium.launch();
try{
  const page=await browser.newPage();
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const {stats,takes,peak}=await page.evaluate(async({frames,full,rate,block})=>{
    let seed=127;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    window.AudioContext=class extends OfflineAudioContext{
      constructor(){super(4,frames.length*block,rate)}
      get state(){return super.state==='suspended'?'running':super.state}
    };
    const audio=new parkAudio.RideAudio();
    audio.unlock();
    await audio.voicesReady;
    if(!audio.voices)throw Error('Passenger track did not decode');
    const ctx=audio.ctx,takes=[],reaction=audio.reaction.bind(audio);
    // Record the master and the wind separately. A nearby rider can shout
    // into the left ear even as the wind blows past the right ear.
    audio.out.disconnect();
    const recorder=ctx.createChannelMerger(4);
    recorder.connect(ctx.destination);
    for(const [i,bus] of [audio.out,audio.airBus].entries()){
      const split=ctx.createChannelSplitter(2);
      bus.connect(split);
      split.connect(recorder,0,i*2);
      split.connect(recorder,1,i*2+1);
    }
    audio.reaction=(name,pan,gain,far)=>{
      if(!far)takes.push(name);
      reaction(name,pan,gain,far);
    };
    let rendering;
    for(const [i,frame] of frames.entries()){
      const enabled=!frame.muted;
      if(enabled!==audio.enabled)audio.setEnabled(enabled);
      if(frame.cue)audio.cue(frame.cue);
      const previous=frame.reset?[...audio.shots]:[];
      audio.update(frame);
      if(frame.reset&&(previous.some(src=>audio.shots.has(src))||audio.voiceUntil||audio.highTurns)){
        throw Error('Previous swing survived replay or ride switch');
      }
      const next=i+1<frames.length?ctx.suspend((i+1)*block/rate):null;
      if(!i)rendering=ctx.startRendering();
      else await ctx.resume();
      if(next)await next;
    }
    const buffer=await rendering,L=buffer.getChannelData(0),R=buffer.getChannelData(1);
    const windL=buffer.getChannelData(2),windR=buffer.getChannelData(3);
    let peak=0,silent=0;
    const stats={};
    for(const [i,f] of frames.slice(0,full).entries()){
      // Compare ear energy in the ride's actual rotating reference frame.
      const wind=Math.sin(f.spin)*Math.sign(f.omega);
      const name=f.paused?'paused':f.muted?'muted':f.speed>18&&Math.abs(wind)>.55?
        (wind<0?'left':'right'):f.phase;
      const row=stats[name]??={l:0,r:0,windL:0,windR:0,n:0};
      silent=f.paused||f.muted?silent+block:0;
      for(let j=i*block;j<(i+1)*block;j++){
        const max=Math.max(Math.abs(L[j]),Math.abs(R[j]));
        if(silent>rate*.25&&max>1e-5)throw Error(name+' leaked audio');
        peak=Math.max(peak,max);
        row.l+=L[j]**2;row.r+=R[j]**2;
        row.windL+=windL[j]**2;row.windR+=windR[j]**2;row.n++;
      }
    }
    for(const row of Object.values(stats)){
      for(const key of ['l','r','windL','windR'])row[key]=Math.sqrt(row[key]/row.n);
    }
    return {stats,takes,peak};
  },{frames,full,rate,block});
  console.table(stats);
  assert(peak<1,'Clipping or invalid sample');
  assert(stats.paused&&stats.muted);
  for(const name of ['lock','launch','swing','apex','brake','dock']){
    assert(Math.min(stats[name].l,stats[name].r)>.0001,'Silent '+name);
  }
  const {left,right,apex}=stats;
  assert(left.windL>left.windR&&right.windR>right.windL,'Wind did not follow the moving seat');
  assert(apex.l+apex.r<Math.min(left.l+left.r,right.l+right.r)*.55,'Missing apex hush');
  const replay=takes.pop();
  assert.notEqual(replay,takes[0],'Replay used the same opening take');
  assert.equal(takes.length,new Set(takes).size,'Repeating passenger reactions');
  for(const name of ['startle','whoop','liftOff','dive','laugh','relief'])assert(takes.includes(name),name);
  assert.equal(replay,'gasp');
  console.log('Pendulum audio passed, peak',peak,'reactions',takes.join(', '));
}finally{await browser.close()}
