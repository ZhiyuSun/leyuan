// Offline render of the existing game sound graph for Toy's media-element path.
// Run with node scripts/render-toy-compat.mjs. Needs Chromium (Playwright) and ffmpeg.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {Motion,HEIGHTS,ease} from '../src/motion.js';
import {CoasterMotion} from '../src/coaster.js';
import {makeRoute} from '../src/coaster-route.js';
import {PendulumMotion} from '../src/pendulum-motion.js';
import {HauntMotion} from '../src/haunt-motion.js';
import {WheelMotion} from '../src/wheel.js';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const rate=32000, block=128*10, dt=block/rate, gap=.48, tail=2.24;
const output='src/sounds/toy-compat';
const round=n=>Number(n.toFixed(6));
const rides={
  test:null,menu:new Motion(),coaster:new CoasterMotion(makeRoute()),
  pendulum:new PendulumMotion(),wheel:new WheelMotion(),
  haunted:new HauntMotion(),hauntedMild:new HauntMotion(),
  ...Object.fromEntries(HEIGHTS.map(h=>['tower'+h,new Motion(h,false)]))
};

// Match main.js cues, including the two heights of the lightning layer.
// Fix the variable wait and release. The player can seek by phase on any run.
function timeline(name,sim){
  if(name==='test')return {frames:Array(35).fill(null)};
  const tower=name.startsWith('tower'),comfort=name==='hauntedMild';
  const ride=sim instanceof Motion?'tower':comfort?'haunted':name;
  const phases={},frames=[],heard=new Set();
  if(name!=='menu')sim.start();
  for(let i=0;;i++){
    const time=i*dt;
    if(name==='menu'&&time>=8)break;
    assert(time<125,'Unexpected ride length: '+name);
    const {phase,t,elapsed,height,speed,lap,top,distance,load,lateral,angle,omega,spin}=sim;
    const enter=phase!==frames.at(-1)?.phase;
    const cues=[];
    let weather=0;
    if(!i&&name!=='menu')cues.push('tap');
    if(phase==='finish'){
      if(enter)cues.push('finish');
      if(time>=elapsed+tail)break;
    }
    if(tower){
      if(enter){
        const id=lap&&(phase==='drop'||phase==='brake')?phase+'2':phase;
        phases[id]=round(elapsed-t);
        if(phase==='hold'){
          sim.auto=true;sim.delay=7;
          sim.jolt=sim.high?1.65:0;sim.gap=sim.high?2:0;
        }
        if(phase==='tilt')cues.push('top','tilt');
        const cue={slip:'slip',hang:'catch',drop:'release',brake:'land',rebound:'rebound'}[phase];
        if(cue)cues.push(cue);
      }
      if(phase==='lock'&&t>=1.15&&t<1.15+dt)cues.push('lock');
      if(sim.high){
        const jet=top===1000;
        weather=ease((height/Math.min(600,top)-.11)/.56)*(jet?1-ease((height-720)/145):1);
        const strikes=[elapsed-2.25-sim.liftTime*(jet?.54:.74),
          jet?(phase==='drop'&&!lap?t-7.1:-1):elapsed-2.25-sim.liftTime-1.33];
        strikes.forEach((delay,j)=>{
          if(weather>0&&delay>.83&&!heard.has(j)){heard.add(j);cues.push('thunder')}
        });
      }
    }
    frames.push({ride,phase,t,elapsed,height,speed,top,auto:sim.auto,lap,distance,
      load,lateral,angle,omega,spin,comfort,weather,cues});
    if(phase!=='finish'&&phase!=='menu')sim.step(dt);
  }
  return {frames,phases:tower?phases:undefined};
}

async function render({rate,block,frames,seed}){
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  window.AudioContext=class extends OfflineAudioContext{
    constructor(){super(2,block*frames.length,rate)}
    // Offline suspension here is the scheduling barrier, not an in-game pause.
    get state(){return super.state==='suspended'?'running':super.state}
  };
  const audio=new parkAudio.RideAudio();
  audio.unlock();
  await audio.voicesReady;
  if(!audio.voices)throw Error('Could not decode the passenger sprite');
  let rendering;
  const ctx=audio.ctx;
  if(!frames[0]){
    audio.bell(.075,659.26,.145,0);
    audio.bell(.495,987.77,.138,0);
    rendering=ctx.startRendering();
  }else{
    for(const [i,f] of frames.entries()){
      for(const cue of f.cues)audio.cue(cue);
      audio.update(f);
      const barrier=i+1<frames.length?ctx.suspend((i+1)*block/rate):null;
      if(i===0)rendering=ctx.startRendering();else await ctx.resume();
      if(barrier)await barrier;
    }
  }
  const b=await rendering,left=b.getChannelData(0),right=b.getChannelData(1);
  const mono=new Float32Array(b.length);
  for(let i=0;i<b.length;i++){
    const fade=Math.min(1,i/(.012*rate),(b.length-1-i)/(.24*rate));
    mono[i]=(left[i]+right[i])*.5*fade;
  }
  const bytes=new Uint8Array(mono.buffer),chunks=[];
  for(let i=0;i<bytes.length;i+=32768)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+32768))));
  return chunks;
}

const pcm=['-f','f32le','-ar',String(rate),'-ac','1'];
function ffmpeg(args,input){
  const r=spawnSync('ffmpeg',['-nostdin','-hide_banner','-nostats',...args],{input,maxBuffer:160*1024*1024});
  if(r.status!==0)throw r.error||Error(r.stderr.toString().slice(-800));
  return r;
}
function measure(input){
  const stats=ffmpeg([...pcm,'-i','pipe:0','-af','ebur128=peak=true','-f','null','-'],input).stderr.toString().split('Summary:').at(-1);
  const LUFS=Number(stats.match(/I:\s+([-\d.]+) LUFS/)[1]);
  const dBTP=Number(stats.match(/Peak:\s+([-\d.]+) dBFS/)[1]);
  return {LUFS,dBTP};
}
const bundle=await build({absWorkingDir:process.cwd(),entryPoints:['src/audio.js'],
  format:'iife',globalName:'parkAudio',loader:{'.mp3':'dataurl'},define:{__BILI_TOY__:'false'},
  bundle:true,write:false});
const browser=await chromium.launch();
const tracks={},parts=[],silence=Buffer.alloc(Math.round(gap*rate)*4);
let samples=0,hotelGain;
try{
  const page=await browser.newPage({offline:true});
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  for(const [name,sim] of Object.entries(rides)){
    const {frames,phases}=timeline(name,sim);
    const seed=sim instanceof HauntMotion?18177:1404+Object.keys(tracks).length;
    const chunks=await page.evaluate(render,{frames,rate,block,seed});
    const bytes=Buffer.concat(chunks.map(c=>Buffer.from(c,'base64')));
    assert.equal(bytes.length,frames.length*block*4);
    const duration=round(frames.length*dt);
    const target={test:-19,menu:-23,wheel:-21,haunted:-20}[name]??-18.5;
    // Keep the reduced-scare level relative to the normal hotel mix.
    const gain=name==='hauntedMild'?hotelGain:target-measure(bytes).LUFS;
    if(name==='haunted')hotelGain=gain;
    const limited=ffmpeg([...pcm,'-i','pipe:0','-af',
      'volume='+gain+'dB,alimiter=limit=.68:level=0:attack=5:release=65:latency=1',...pcm,'pipe:1'],bytes).stdout;
    assert.equal(limited.length,bytes.length);
    tracks[name]={start:round(samples/rate),duration,phases};
    parts.push(limited,silence);samples+=(limited.length+silence.length)/4;
    console.log(name,duration+'s','gain',round(gain)+'dB');
  }
}finally{await browser.close()}

// Keep a constant frame length and disable bit borrowing across MP3 frames.
// Write the seekable file directly so the encoder can finalize the Info tag.
ffmpeg(['-y',...pcm,'-i','pipe:0','-c:a','libmp3lame','-b:a','56k','-reservoir','0',
  '-write_xing','1','-map_metadata','-1',output+'.mp3'],Buffer.concat(parts));
const decoded=ffmpeg(['-i',output+'.mp3',...pcm,'pipe:1']).stdout;
assert.equal(decoded.length,samples*4);
const report={};
for(const [name,{start,duration}] of Object.entries(tracks)){
  const first=Math.round(start*rate)*4,end=first+Math.round(duration*rate)*4;
  const stats=measure(decoded.subarray(first,end));
  report[name]={start,duration,...stats};
  assert(stats.LUFS>-34&&stats.LUFS<-14&&stats.dBTP<=-1,name+' outside audio limits: '+JSON.stringify(stats));
  for(let i=end+rate*.1*4;i<end+silence.length-rate*.1*4;i+=4){
    assert(Math.abs(decoded.readFloatLE(i))<1e-4,'Not silent between takes: '+name);
  }
}
console.table(report);
writeFileSync(output+'.json',JSON.stringify(tracks,null,2)+'\n');
