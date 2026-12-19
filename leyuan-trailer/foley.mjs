// The game itself is the sound-effects library. Render the actual ride engine
// offline, without screen capture or a system loopback device. Voices have
// their own mix bus and are cut to the film clock in mix.py.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Motion } from '../src/motion.js';
import { CoasterMotion } from '../src/coaster.js';
import { makeRoute } from '../src/coaster-route.js';
import { PendulumMotion } from '../src/pendulum-motion.js';
import { WheelMotion } from '../src/wheel.js';
import { HauntMotion } from '../src/haunt-motion.js';
import { SHOTS, DUR, BPM, BEAT, CUES, shotAt } from './timeline.js';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
mkdirSync('audio',{recursive:true});
const config = { SHOTS, DUR, BPM, BEAT, CUES };
writeFileSync('audio/edit.json', JSON.stringify(config,null,2));
const sr=48000, block=128*6, dt=block/sr;
const at=Object.fromEntries(SHOTS.map(s=>[s.id,s.t0]));
const jet=CUES.find(c=>c.sfx==='jet').t;
const preroll=Math.round((3.3-jet)/dt);
const frames=[], route=makeRoute();
const rigs={
  tower:()=>new Motion(1000,true), coaster:()=>new CoasterMotion(route),
  pendulum:()=>new PendulumMotion(), haunted:()=>new HauntMotion(), wheel:()=>new WheelMotion()
};
const calls=[[at.catch,'slip'],[at.catch+.34,'catch'],[at.drop,'release'],[at.drop+1.04,'thunder'],[at.crest+.04,'lock']];
let sim,lastTime=Infinity,previous;
for(let i=-preroll;i<Math.ceil(DUR/dt);i++){
  const t=i*dt, shot=shotAt(t);
  const ride=shot.ride==='exterior'?'wheel':shot.ride;
  // Continue the wheel's quiet ascent underneath the exterior cut.
  const u=shot.ride==='exterior' ? 47.5 + t-shot.t0
    : shot.start+(shot.end-shot.start)*(t-shot.t0)/(shot.t1-shot.t0);
  if(ride!==previous || u<lastTime-1e-6){
    sim=rigs[ride](); sim.start(); lastTime=0;previous=ride;
  }
  // Freeze the randomised wait so the catch and full release fall on the cuts.
  if(ride==='tower' && lastTime<39.05 && u>=39.05){
    sim.step(39.05-lastTime);
    lastTime=39.05;sim.delay=2.65;sim.gap=.49;
  }
  sim.step(Math.max(0,u-lastTime));
  lastTime=u;
  const {phase,t:clock,height,speed,lap,auto,top,distance,load,lateral,angle,omega,spin,elapsed}=sim;
  const weather=ride==='tower'?Math.max(0,Math.min(1,height/400,(865-height)/145)):0;
  const cue=calls.find(([when])=>when>t-dt&&when<=t)?.[1];
  frames.push({ride,t:clock,phase,height,speed,lap,auto,top,distance,load,lateral,
    angle,omega,spin,elapsed,weather,cue});
}
const code=await build({absWorkingDir:process.cwd(),entryPoints:['../src/audio.js'],format:'iife',globalName:'parkAudio',
  bundle:true,loader:{'.mp3':'dataurl'},write:false});
const browser=await chromium.launch();
try{
  const page=await browser.newPage();
  await page.addScriptTag({content:code.outputFiles[0].text});
  const parts=await page.evaluate(async ({frames,block,sr,skip,samples})=>{
    let seed=1327;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    window.AudioContext=class extends OfflineAudioContext{
      constructor(){super(2,frames.length*block,sr)}
      get state(){return super.state==='suspended'?'running':super.state}
    };
    const a=new parkAudio.RideAudio();
    a.unlock();await a.voicesReady;
    a.reaction=()=>{};
    let rendering;
    const ctx=a.ctx;
    for(const [i,frame] of frames.entries()){
      if(frame.cue)a.cue(frame.cue);
      a.update(frame);
      const next=i+1<frames.length?ctx.suspend((i+1)*block/sr):null;
      if(i===0)rendering=ctx.startRendering();else await ctx.resume();
      if(next)await next;
    }
    const out=await rendering, L=out.getChannelData(0),R=out.getChannelData(1);
    const pcm=new Float32Array(2*samples);
    for(let i=0;i<samples;i++){pcm[i*2]=L[skip+i];pcm[i*2+1]=R[skip+i]}
    const bytes=new Uint8Array(pcm.buffer), chunks=[];
    for(let n=0;n<bytes.length;n+=32768)chunks.push(btoa(String.fromCharCode(...bytes.subarray(n,n+32768))));
    return chunks;
  },{frames,block,sr,skip:preroll*block,samples:DUR*sr});
  const input=Buffer.concat(parts.map(s=>Buffer.from(s,'base64')));
  execFileSync('ffmpeg',['-v','error','-f','f32le','-ar',String(sr),'-ac','2','-i','pipe:0','-c:a','pcm_s24le','-y','audio/game.wav'],{input});
  console.log('Rendered the game sound engine at '+sr+' Hz.');
}finally{await browser.close()}
