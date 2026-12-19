// Adapt a private build of the actual game for absolute-time camera takes.
// Only this bundle changes. The code of the shipped Toy is untouched.
import {build} from 'esbuild';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const src=resolve('../src');
const read=file=>readFile(file,'utf8');
function patch(s,from,to){
  if(!s.includes(from))throw Error('Capture adapter out of date: '+from);
  return s.replace(from,()=>to);
}
const source=await read(src+'/main.js');
const cutoff=source.indexOf('  resize();window.addEventListener(');
if(cutoff<0) throw Error('Expected the main game loop after scene setup');
let s=source.slice(0,cutoff);
s=patch(s,'{canvas,antialias:false,','{canvas,preserveDrawingBuffer:true,antialias:false,');
s=patch(s,'const alpha=1-Math.exp(-dt*((targetPitch===null&&!menu())?5.1:12.8));','const alpha=1;');
s=patch(s,'  const weather=updateWeather(',`  if(onWheel() && menu()){
    const f=menuTime/2;
    camera.position.set(-440+38*f,177+19*f,-84-6*f);
    camera.lookAt(-230,128,-251);
    camera.fov=64-2*f;camera.updateProjectionMatrix();
  }
  const weather=updateWeather(`);
s+=`
  renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight,false);
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  comfort=false;mild=false;stormOverride=true;
  audio.cue=()=>{};
  sim=new Motion(1000,false);
  draw(0);
}
boot();
window.take=(ride,u)=>{
  time=u;menuTime=0;targetPitch=null;targetYaw=yaw=pitch=0;
  if(ride==='exterior'){
    sim=new WheelMotion();
    time=47.5+u;menuTime=u;
  }else if(ride==='tower'){
    sim=new Motion(1000,false);
    sim.start();sim.step(Math.min(u,39.05));
    if(u>39.05){
      sim.auto=true;sim.delay=2.65;sim.gap=.49;sim.jolt=1.65;
      sim.step(u-39.05);
    }
  }else{
    sim=newRide(ride);sim.start();
    if(ride==='haunted'){
      // Integrate the walk over a fixed grid to preserve footstep phase.
      const steps=Math.floor(u*25);
      for(let i=0;i<steps;i++)sim.step(.04);
      if(u-steps/25>1e-7)sim.step(u-steps/25);
    }else sim.step(u);
    if(ride==='wheel'){
      targetYaw=.043-.074*ease((u-49.5)/5.5);
      targetPitch=.226-.057*ease((u-49.5)/5.5);
    }
  }
  draw(1/30);
  return {height:sim.height,phase:sim.phase,angle:sim.angle,speed:sim.speed};
};`;
await mkdir('assets',{recursive:true});
await build({
 stdin:{contents:s,sourcefile:'camera.js',resolveDir:src},bundle:true,format:'iife',target:'es2020',
 define:{__BILI_TOY__:'false'},minify:true,loader:{'.mp3':'dataurl'},outfile:resolve('assets/scene.js'),
 banner:{js:'(()=>{let seed=700137;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);})();'},
 plugins:[{name:'absolute-clock',setup(b){
   b.onLoad({filter:/\/air\.js$/},async a=>({contents:patch(await read(a.path),
     'travel=(travel+Math.max(0,t-prior)*13.2*level)%30;','travel=(t*13.2)%30;')}));
   b.onLoad({filter:/\/reflections\.js$/},async a=>({contents:patch(await read(a.path),
     'if(Math.abs(time-lastTime)<.1','if(false && Math.abs(time-lastTime)<.1')}));
 }}]
});
