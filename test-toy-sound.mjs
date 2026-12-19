import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

// Test the exact upload, with no account, network traffic or game test hooks.
const archive='dist/leyuan-toy-v1.0.zip';
const base='https://example.invalid/toy/preview/author_test/';
const sdk='https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js';
const assets=new Map();
for(const name of ['index.html','game.js']){
  assets.set(base+name,{
    contentType:name.endsWith('.js')?'application/javascript':'text/html; charset=utf-8',
    body:execFileSync('unzip',['-p',archive,name],{maxBuffer:8*1024*1024})
  });
}
assets.set(sdk,{contentType:'application/javascript',body:`
  window.toy={
    async isSupport(name){return name==='getContainerState'},
    async getContainerState(){return {orientation:'portrait',immersive:false,
      viewport:{width:390,height:844},safeArea:{left:0,right:0,top:96,bottom:68}}}
  };
`});

// Tap the master in parallel. Keep the destination and real audio clock intact.
function meter(block){
  // Simulate a WebView declining the first gesture. Once the restriction
  // is lifted the game must retry without changing the user's mute setting.
  if(block){
    const Context=window.AudioContext;
    window.denied=0;
    window.blocked=true;
    function denied(){
      window.denied++;
      return new DOMException('Test: audio session denied','NotAllowedError');
    }
    window.AudioContext=window.webkitAudioContext=class extends Context{
      constructor(...args){
        if(window.blocked&&block==='constructor')throw denied();
        super(...args);
        if(window.blocked)void this.suspend();
      }
      resume(){
        if(window.blocked&&block==='resume')return Promise.reject(denied());
        return super.resume();
      }
    };
  }
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(target,...args){
    const result=connect.call(this,target,...args);
    if(target===this.context.destination&&this instanceof GainNode){
      const ctx=this.context,probe=ctx.createAnalyser();
      connect.call(this,probe);
      const samples=new Float32Array(probe.fftSize);
      window.monitor={ctx,rms(){
        probe.getFloatTimeDomainData(samples);
        let energy=0;
        for(const v of samples)energy+=v*v;
        return Math.sqrt(energy/samples.length);
      }};
    }
    return result;
  };
}

const errors=[];
const args=process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader'];
args.push('--autoplay-policy=document-user-activation-required');
const browser=await chromium.launch({args});

async function open(block=null){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    deviceScaleFactor:1,offline:true,serviceWorkers:'block'});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=route.request().url();
    if(assets.has(url))return route.fulfill(assets.get(url));
    errors.push('Unexpected request '+url.slice(0,160));
    return route.abort();
  });
  await page.addInitScript(meter,block);
  await page.goto(base+'index.html');
  await page.waitForSelector('#loading.ready',{state:'attached'});
  await page.waitForSelector('html[data-toy-container=true]',{state:'attached'});
  return page;
}

async function measure(page,label,expected='sound'){
  // Allow master fade, compressor latency and analyser history to drain.
  const reading=await page.evaluate(async()=>{
    const wait=ms=>new Promise(done=>setTimeout(done,ms));
    await wait(290);
    const meter=window.monitor;
    const start=meter?.ctx.currentTime;
    let peak=0;
    for(let i=0;i<10;i++){
      await wait(40);
      peak=Math.max(peak,meter?.rms()??0);
    }
    return {state:meter?.ctx.state??'unavailable',seconds:meter?meter.ctx.currentTime-start:0,peak,
      muted:localStorage.getItem('littleGhost.silent')==='true'};
  });
  const {state,seconds,peak,muted}=reading;
  console.log(label,state,'clock +'+seconds.toFixed(3)+'s','RMS max '+peak.toFixed(7),'mute '+muted);
  assert.equal(muted,expected==='muted',label+' mute preference');
  if(expected==='sound'){
    assert.equal(state,'running',label);
    assert(seconds>.1,label+' stalled audio clock');
    assert(peak>1e-4,label+' silent output');
  }else assert(peak<1e-5,label+' expected silence');
}

try{
  const p=await open();
  await p.tap('#start');
  await measure(p,'First touch on Start');
  await p.tap('#sound');
  await measure(p,'Muted','muted');
  await p.tap('#sound');
  await measure(p,'Unmuted');
  await p.tap('#pause');
  await measure(p,'Pause','paused');
  await p.tap('#continue');
  await measure(p,'Continue');
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  await measure(p,'Page hidden','paused');
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await p.tap('#continue');
  await measure(p,'Return from background');
  await p.evaluate(()=>window.monitor.ctx.suspend());
  await p.touchscreen.tap(195,420);
  await measure(p,'Touch after suspension');
  await p.tap('#pause');
  await p.tap('#home');
  await p.tap('[data-select="coaster"]');
  await p.tap('#start');
  await measure(p,'Switch to coaster');
  await p.close();

  for(const block of ['resume','constructor']){
    const retry=await open(block);
    await retry.tap('#start');
    await measure(retry,'Rejected '+block,'blocked');
    assert(await retry.evaluate(()=>window.denied>0),block+' not exercised');
    await retry.evaluate(()=>{window.blocked=false});
    await retry.tap('#sound');
    await measure(retry,'Speaker retry after rejected '+block);
    await retry.close();
  }

  const speaker=await open();
  await speaker.tap('#sound');
  await measure(speaker,'First touch on speaker');
  await speaker.tap('#sound');
  await measure(speaker,'Explicit mute','muted');
  await speaker.reload();
  await speaker.tap('#start');
  await measure(speaker,'Remember explicit mute','muted');
  await speaker.tap('#sound');
  await measure(speaker,'Enable saved mute');
  await speaker.close();
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
