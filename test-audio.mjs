import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {Motion} from './src/motion.js';

// Keep each simulation step on a Web Audio render quantum boundary.
const rate=48000, block=15*128, dt=block/rate;
for(const heightLimit of [600,1000])await testTower(heightLimit);

async function testTower(heightLimit){
  const ride=new Motion(heightLimit,true);
  ride.start();
  const entry=heightLimit===1000?'tilt':'slip';
  for(let i=0;i<5&&ride.phase!==entry;i++)ride.step(ride.duration);
  assert.equal(ride.phase,entry);
  const cues={tilt:'tilt',slip:'slip',hang:'catch',drop:'release',brake:'land',rebound:'rebound'};
  const frames=[],spans=[];
  let pauseSteps=0;
  while(ride.phase!=='bounce'){
    assert(frames.length<52/dt,'Unexpected ride duration');
    const {phase,t,height,speed,lap,auto,top}=ride;
    const paused=phase==='drop'&&!lap&&t>=1.2&&pauseSteps<20;
    const muted=phase==='drop'&&lap===1&&t>=1.2&&t<2;
    const name=paused?'paused':muted?'muted':phase+(lap+1);
    const cue=phase!==frames.at(-1)?.phase?cues[phase]:null;
    if(name!==spans.at(-1)?.name)spans.push({name,start:frames.length*block});
    frames.push({phase,t,height,speed,lap,auto,top,paused,muted,cue,weather:Math.min(1,height/400,top===1000?Math.max(0,(865-height)/145):1)});
    spans.at(-1).end=frames.length*block;
    if(paused)pauseSteps++;
    else ride.step(dt);
  }

  const bundle=await build({
    entryPoints:['src/audio.js'],format:'iife',globalName:'parkAudio',bundle:true,
    loader:{'.mp3':'dataurl'},write:false,metafile:true
  });
  const embedded=Object.keys(bundle.metafile.inputs).some(path=>path.endsWith('.mp3'));
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    const result=await page.evaluate(async({frames,spans,rate,block})=>{
      let seed=127,ctx;
      Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const clips=new Set(),starts=[];
      // The offline pauses are only a scheduling barrier. The ride itself
      // receives the real pause and mute controls separately in the timeline.
      window.AudioContext=class extends OfflineAudioContext{
        constructor(){super(2,frames.length*block,rate);ctx=this}
        get state(){return super.state==='suspended'?'running':super.state}
        async decodeAudioData(...args){
          const buffer=await super.decodeAudioData(...args);
          clips.add(buffer);
          return buffer;
        }
        createBufferSource(){
          const node=super.createBufferSource(),start=node.start.bind(node);
          node.start=(...args)=>{
            if(clips.has(node.buffer))starts.push(Math.max(this.currentTime,args[0]||0)*rate);
            return start(...args);
          };
          return node;
        }
      };
      const audio=new parkAudio.RideAudio();
      audio.unlock();
      await audio.voicesReady;
      let rendering,muted=false;
      for(const [i,frame] of frames.entries()){
        if(frame.muted!==muted){muted=frame.muted;audio.setEnabled(!muted)}
        if(frame.cue)audio.cue(frame.cue);
        audio.update(frame);
        const next=i+1<frames.length?ctx.suspend((i+1)*block/rate):null;
        if(i===0)rendering=ctx.startRendering();
        else await ctx.resume();
        if(next)await next;
      }
      const buffer=await rendering,L=buffer.getChannelData(0),R=buffer.getChannelData(1);
      let peak=0;
      for(let i=0;i<L.length;i++)peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));
      const stats=spans.map(({name,start,end})=>{
        let sum=0,delta=0,max=0;
        // Allow the master gain to fade before testing the silence floor.
        const from=start+rate*.25;
        for(let i=from;i<end;i++){
          sum+=L[i]**2+R[i]**2;
          delta+=(L[i]-R[i])**2;
          max=Math.max(max,Math.abs(L[i]),Math.abs(R[i]));
        }
        return {name,max,rms:Math.sqrt(sum/(2*(end-from))),stereo:Math.sqrt(delta/(end-from)),
          clips:starts.filter(t=>t>=start&&t<end).length};
      });
      return {peak,stats};
    },{frames,spans,rate,block});
    assert.deepEqual(errors,[]);
    assert(result.peak<1,'Clipping or invalid sample, peak '+result.peak);
    for(const {name,rms,stereo,max} of result.stats){
      if(name==='paused'||name==='muted')assert(max<1e-5,name+' leaked audio, peak '+max);
      else{
        assert(rms>.0001,name+' was silent');
        assert(stereo>.00001,name+' had identical channels');
      }
    }
    for(const name of ['slip1','drop1','paused','rebound1','drop2','muted']){
      const spans=result.stats.filter(s=>s.name===name);
      assert(spans.length,'Missing '+name);
      if(embedded&&name.startsWith('drop'))assert(spans.some(s=>s.clips),name+' missing decoded audio');
    }
    console.table(result.stats);
    console.log('Offline stereo, pause, mute and peak checks passed, peak',result.peak);
  }finally{await browser.close()}
}
