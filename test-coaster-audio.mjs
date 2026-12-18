import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {CoasterMotion} from './src/coaster.js';
import {makeRoute} from './src/coaster-route.js';

// Play the real route, including a pause on the moving chain and mute in a turn.
const rate=48000, block=15*128, dt=block/rate, frames=[];
const sim=new CoasterMotion(makeRoute());
sim.start();
let pauseSteps=0;
while(sim.phase!=='finish'){
  assert(frames.length<100/dt);
  const {phase,t,distance,height,top,speed,load,lateral}=sim;
  const paused=phase==='chain'&&t>3&&pauseSteps<20;
  const muted=phase==='turn'&&t>5&&t<6;
  frames.push({ride:'coaster',phase,t,distance,height,top,speed,load,lateral,paused,muted});
  if(paused)pauseSteps++;
  else sim.step(dt);
}
frames.push({ride:'coaster',phase:'finish',cue:'finish'},
  {ride:'coaster',phase:'lock',reset:true},
  {...frames.find(f=>f.phase==='dive'&&f.t>.24)},
  {ride:'tower',phase:'menu',reset:true},{ride:'coaster',phase:'menu',reset:true});

const bundle=await build({entryPoints:['src/audio.js'],bundle:true,format:'iife',
  globalName:'parkAudio',loader:{'.mp3':'dataurl'},write:false});
const browser=await chromium.launch();
try{
  const page=await browser.newPage();
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const {peak,stats,takes,links}=await page.evaluate(async({frames,rate,block})=>{
    let ctx,seed=127;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    window.AudioContext=class extends OfflineAudioContext{
      constructor(){super(2,frames.length*block,rate);ctx=this}
      get state(){return super.state==='suspended'?'running':super.state}
    };
    const audio=new parkAudio.RideAudio();
    audio.unlock();
    await audio.voicesReady;
    if(!audio.voices)throw Error('Passenger track did not decode');
    const takes=[],links=[];
    const play=audio.play.bind(audio);
    let phase;
    audio.play=(source,start,length,offset)=>{
      if(source.buffer===audio.voices)takes.push({phase,offset});
      if(audio.linkSound&&source.buffer===audio.linkSound)links.push(start);
      play(source,start,length,offset);
    };
    let rendering;
    for(const [i,frame] of frames.entries()){
      phase=frame.phase;
      const enabled=!frame.muted;
      if(audio.enabled!==enabled)audio.setEnabled(enabled);
      if(frame.cue)audio.cue(frame.cue);
      const previous=frame.reset?[...audio.shots]:[];
      audio.update(frame);
      if(previous.some(src=>audio.shots.has(src))||(frame.reset&&audio.voiceUntil)){
        throw Error('Old shots survived restart or ride switch');
      }
      const next=i+1<frames.length?ctx.suspend((i+1)*block/rate):null;
      if(i===0)rendering=ctx.startRendering();
      else await ctx.resume();
      if(next)await next;
    }
    const buffer=await rendering,L=buffer.getChannelData(0),R=buffer.getChannelData(1);
    const stats={};
    let peak=0,silent=0;
    for(const [i,{phase,t,paused,muted}] of frames.entries()){
      const name=paused?'paused':muted?'muted':phase==='crest'&&t>2?'summit':phase;
      const row=stats[name]??={rms:0,diff:0,n:0};
      silent=paused||muted?silent+block:0;
      for(let j=i*block;j<(i+1)*block;j++){
        const max=Math.max(Math.abs(L[j]),Math.abs(R[j]));
        peak=Math.max(peak,max);
        if(silent>rate*.25&&max>1e-5)throw Error(name+' leaked audio');
        row.rms+=L[j]**2+R[j]**2;
        row.diff+=(L[j]-R[j])**2;
        row.n++;
      }
    }
    for(const row of Object.values(stats)){
      row.rms=Math.sqrt(row.rms/(row.n*2));
      row.diff=Math.sqrt(row.diff/row.n);
    }
    return {peak,stats,takes,links:links.length};
  },{frames,rate,block});
  console.table(stats);
  assert(peak<1,'Clipping or invalid sample');
  assert(stats.paused&&stats.muted&&links>250,'Missing chain contacts, pause or mute');
  for(const phase of ['dispatch','chain','crest','dive','loop','turn','airtime','run','brake','dock']){
    assert(stats[phase].rms>.0001&&stats[phase].diff>.00001,phase+' is silent or mono');
  }
  assert(stats.summit.rms<stats.chain.rms&&stats.summit.rms<stats.dive.rms,'Missing crest hush');
  const clips=phase=>takes.filter(t=>t.phase===phase).map(t=>t.offset);
  assert(clips('dive').length&&clips('loop').length&&clips('brake').length);
  assert(!clips('loop').some(t=>clips('dive').includes(t)),'Loop reused dive reactions');
  console.log('Coaster audio passed, peak',peak,'chain contacts',links);
}finally{await browser.close()}
