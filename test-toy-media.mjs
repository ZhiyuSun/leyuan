import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

// Use the real MP3 and game from the upload. The generated cue sheet is
// an independent check that seeking lands on the correct ride.
const zip='dist/leyuan-toy-v1.0.zip';
const read=name=>execFileSync('unzip',['-p',zip,name],{maxBuffer:32*1024*1024});
const html=read('index.html'),game=read('game.js'),mp3=read('toy-compat.mp3');
const clips=JSON.parse(readFileSync('src/sounds/toy-compat.json','utf8'));
mkdirSync('.check/toy',{recursive:true});
const base='https://example.invalid/toy/preview/author_test/';
const sdk='https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js';
const mock=`window.toy={
  async isSupport(name){return name==='onPageClose'||name==='getContainerState'},
  onPageClose(fn){window.exitToy=fn;return ()=>{window.exitToy=null}},
  async getContainerState(){return {orientation:'portrait',immersive:false,
    viewport:{width:390,height:844},safeArea:{left:0,right:0,top:96,bottom:68}}}
};`;

// Seekable response, including open-ended and suffix requests.
async function stream(route){
  const range=await route.request().headerValue('range');
  const headers={'Accept-Ranges':'bytes','Content-Type':'audio/mpeg'};
  if(!range)return route.fulfill({headers,body:mp3});
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  const start=match?.[1]?Number(match[1]):Math.max(0,mp3.length-Number(match?.[2]));
  const end=match?.[1]&&match[2]?Math.min(Number(match[2]),mp3.length-1):mp3.length-1;
  if(!match||start>end)return route.fulfill({status:416,headers:{'Content-Range':'bytes */'+mp3.length}});
  headers['Content-Range']='bytes '+start+'-'+end+'/'+mp3.length;
  return route.fulfill({status:206,headers,body:mp3.subarray(start,end+1)});
}

function observe(noWebAudio){
  // Only the iOS session property is simulated. The browser decodes and
  // plays the MP3, advancing the real HTMLMediaElement clock.
  Object.defineProperty(navigator,'audioSession',{value:{type:'ambient'}});
  window.players=new Set();
  window.mediaBridgeCalls=0;
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){
    if(!window.players.size)window.firstPlayOnGesture=navigator.userActivation.isActive;
    window.players.add(this);
    return play.call(this);
  };
  // No media route through Web Audio, even if that API is available.
  const bridge=AudioContext.prototype.createMediaElementSource;
  AudioContext.prototype.createMediaElementSource=function(...args){
    window.mediaBridgeCalls++;
    return bridge.apply(this,args);
  };
  if(noWebAudio)window.AudioContext=window.webkitAudioContext=undefined;
  const connect=AudioNode.prototype.connect,probes=new Set();
  const samples=new Float32Array(2048);
  window.liveRms=()=>{
    let peak=0;
    for(const probe of probes){
      if(probe.context.state!=='running')continue;
      probe.getFloatTimeDomainData(samples);
      let energy=0;
      for(const v of samples)energy+=v*v;
      peak=Math.max(peak,Math.sqrt(energy/samples.length));
    }
    return peak;
  };
  AudioNode.prototype.connect=function(target,...args){
    if(target===this.context.destination){
      const probe=this.context.createAnalyser();
      connect.call(this,probe);
      probes.add(probe);
    }
    return connect.call(this,target,...args);
  };
}

const errors=[];
const args=process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader'];
args.push('--autoplay-policy=document-user-activation-required');
const browser=await chromium.launch({args});

async function exercise({noWebAudio=false,stall=false,noRange=false}={}){
  const page=await browser.newPage({offline:true,serviceWorkers:'block',hasTouch:true,isMobile:true,
    userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
    viewport:{width:390,height:844}});
  page.on('pageerror',e=>errors.push(e.message));
  let requests=0,release;
  const gate=stall?new Promise(resolve=>{release=resolve}):Promise.resolve();
  await page.route('**/*',route=>{
    const url=route.request().url();
    if(url===base+'index.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(url===base+'game.js')return route.fulfill({contentType:'application/javascript; charset=utf-8',body:game});
    if(url===sdk)return route.fulfill({contentType:'application/javascript',body:mock});
    if(url===base+'toy-compat.mp3'){
      requests++;
      // Also exercise hosts that only serve a single full-file response.
      if(noRange)return route.fulfill({contentType:'audio/mpeg',body:mp3});
      return gate.then(()=>stream(route));
    }
    errors.push('Unexpected request '+url.slice(0,160));
    return route.abort();
  });
  await page.addInitScript(observe,noWebAudio);
  await page.goto(base+'index.html');
  const tap=selector=>page.tap(selector,{timeout:6000});
  const type=()=>page.evaluate(()=>navigator.audioSession.type);
  async function playing(key){
    const clip=clips[key];
    await page.waitForFunction(({start,duration})=>{
      const active=[...window.players].filter(el=>!el.paused);
      const el=active[0];
      return active.length===1&&!el.error&&!el.muted&&el.volume>0&&!el.seeking&&el.readyState>=2&&
        el.currentTime>=start&&el.currentTime<start+duration;
    },clip,{timeout:6000});
    const first=await page.evaluate(()=>[...window.players].find(el=>!el.paused).currentTime);
    await page.waitForFunction(t=>[...window.players].some(el=>!el.paused&&!el.seeking&&el.currentTime>t+.15),first,{timeout:4000});
    const sample=await page.evaluate(()=>{
      const active=[...window.players].filter(el=>!el.paused);
      return {count:active.length,source:active[0]?.currentSrc,time:active[0]?.currentTime,
        played:active[0]?.played.length,gesture:window.firstPlayOnGesture};
    });
    assert.equal(sample.count,1);
    if(noRange)assert(sample.source.startsWith('blob:'),'Unseekable media should use a local copy');
    else assert.equal(sample.source,base+'toy-compat.mp3');
    assert(sample.gesture,'First playback did not use a user gesture');
    assert(sample.played>0,'Media clock changed without playing any samples');
    assert(sample.time<clip.start+clip.duration,key+' crossed into the next track');
    assert.equal(await type(),'playback');
    console.log(key,'media clock',first.toFixed(2),'→',sample.time.toFixed(2));
  }
  async function stopped(){
    await page.waitForFunction(()=>[...window.players].every(el=>el.paused),null,{timeout:3000});
  }
  async function quiet(){
    // Allow short Web Audio UI cues to decay. A second continuous mix
    // running over the MP3 would still produce samples here.
    const peak=await page.evaluate(async()=>{
      const wait=ms=>new Promise(done=>setTimeout(done,ms));
      await wait(400);
      let peak=0;
      for(let i=0;i<8;i++){await wait(45);peak=Math.max(peak,window.liveRms())}
      return peak;
    });
    assert(peak<1e-5,'Unexpected live mix, peak RMS '+peak);
  }
  async function independent(){
    assert.equal(await page.evaluate(()=>window.mediaBridgeCalls),0,'Media must not use a Web Audio bridge');
  }
  await page.waitForFunction(()=>typeof window.exitToy==='function');
  assert.equal(await type(),'ambient');
  assert.equal(requests,0,'MP3 loaded before any touch');
  if(!noWebAudio&&!stall){
    await tap('#soundCheck');
    assert.equal(await page.getAttribute('#modeMedia','aria-pressed'),'true');
    await playing('test');
    await page.screenshot({path:'.check/toy/sound-check.png'});
    await tap('#modeLive');await stopped();
    await page.waitForFunction(()=>window.liveRms()>1e-4,null,{timeout:3000});
    await tap('#modeMedia');await playing('test');
    await tap('#acceptSound');await playing('menu');
    await independent();
    // Simulate a new visitor rather than relying on the saved media setting.
    await page.evaluate(()=>localStorage.removeItem('littleGhost.toyMedia'));
    await page.reload();
  }
  // First real gesture after load is the ride button, with no sound test.
  const before=performance.now();
  await tap('#start');
  if(stall){
    try{
      await page.waitForSelector('#sound[data-audio="retry"]',{timeout:7500});
      const elapsed=performance.now()-before;
      assert(elapsed>=4400,'Retry shown before the stall threshold');
      console.log('Stalled playback exposes retry after',Math.round(elapsed)+'ms');
    }finally{release()}
    await tap('#sound');
  }
  await playing('pendulum');
  assert(requests>0);
  await quiet();
  if(!noWebAudio&&!stall){
    await page.evaluate(()=>{for(const player of window.players)player.pause()});
    await page.touchscreen.tap(195,420);
    await playing('pendulum');
    await tap('#sound');await stopped();
    await independent();
    await page.reload();
    await tap('#start');await quiet();await stopped();
    assert.equal(await page.getAttribute('#sound','data-audio'),'muted');
    await tap('#sound');await playing('pendulum');
    await tap('#pause');await stopped();
    await tap('#continue');await playing('pendulum');
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await stopped();
    assert.equal(await type(),'ambient');
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await stopped();
    await tap('#continue');await playing('pendulum');
    for(const ride of ['coaster','wheel','haunted','tower']){
      await tap('#pause');await tap('#home');
      await tap('[data-select="'+ride+'"]');await tap('#start');
      await playing(ride==='tower'?'tower1000':ride);
      if(ride==='haunted'){
        await tap('#pause');await tap('#home');await tap('#mild');
        await tap('#start');await playing('hauntedMild');
      }
    }
    assert.equal(await page.evaluate(()=>window.players.size),1,'All rides should reuse one player');
    await tap('#pause');await tap('#home');
    await tap('#soundCheck');await playing('test');
    await tap('#modeLive');await stopped();
    await page.waitForFunction(()=>window.liveRms()>1e-4,null,{timeout:3000});
    await tap('#acceptSound');await tap('#start');await stopped();
    await page.waitForFunction(()=>window.liveRms()>1e-4,null,{timeout:3000});
    assert.equal(await type(),'playback');
  }
  await independent();
  await page.evaluate(()=>window.exitToy());
  await stopped();
  assert.equal(await type(),'ambient');
  await page.close();
  console.log(noRange?'Full-file fallback without Web Audio passed':noWebAudio?'No Web Audio playback passed':
    stall?'Delayed load and retry passed':'Media controls and channel switching passed');
}

try{
  await exercise();
  await exercise({noWebAudio:true});
  await exercise({noWebAudio:true,noRange:true});
  await exercise({stall:true});
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
