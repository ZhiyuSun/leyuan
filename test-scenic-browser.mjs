import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

await mkdir('.check',{recursive:true});
const args=process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader'];
const browser=await chromium.launch({args});
try{
  const p=await browser.newPage({viewport:{width:1180,height:712},deviceScaleFactor:2,reducedMotion:'no-preference'});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message.slice(0,300));console.log(errors.at(-1))});
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
  p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url().slice(0,100))});
  // Drive the real game loop at a fixed step. Keep Playwright's event loop
  // independent, with no test controls or special URLs in the offline build.
  await p.addInitScript(()=>{
    const native=window.requestAnimationFrame.bind(window);
    let frame,t=1000;
    window.requestAnimationFrame=callback=>{frame=callback;return 1};
    performance.now=()=>t;
    window.advance=async ms=>{
      while(ms>0){
        const d=Math.min(100,ms);t+=d;ms-=d;
        const run=frame;frame=null;run(t);
      }
      await new Promise(r=>native(()=>native(r)));
    };
  });
  const advance=ms=>p.evaluate(ms=>window.advance(ms),ms);
  const click=async selector=>{
    await p.evaluate(selector=>{
      const b=document.querySelector(selector);
      if(!b?.getClientRects().length)throw Error('Unavailable control '+selector);
      b.click();
    },selector);
  };
  const stage=async name=>assert.equal(await p.getAttribute('#app','data-phase'),name);
  const shot=async name=>{
    await p.screenshot({path:'.check/'+name+'.jpg',quality:94,scale:'css'});
    console.log(name,await p.getAttribute('#app','data-phase'),await p.textContent('#phase'));
  };
  const drag=async(dx,dy)=>{
    await p.mouse.move(500,370);await p.mouse.down();
    await p.mouse.move(500+dx,370+dy);await p.mouse.up();
  };
  await p.goto(pathToFileURL(resolve('index.html')).href);
  await p.waitForSelector('#loading.ready',{timeout:15000});
  await p.waitForTimeout(460);
  await click('#mapToggle');await advance(200);await shot('five-map');
  await click('[data-pin="haunted"]');await advance(700);await shot('haunted-menu');
  await p.focus('#mild');await p.keyboard.press('Space');await stage('menu');
  assert(await p.isChecked('#comfort'));
  assert.match(await p.textContent('#hotelHint'),/保持距离/);
  await click('#help');await click('#comfort');await click('#continue');
  assert.equal(await p.locator('#found').count(),0);
  // Let the route play with no aiming or input, including a pause.
  await click('#start');await advance(6900);await stage('lobby');await shot('haunted-lobby');
  await click('#pause');await advance(1300);await stage('lobby');await click('#continue');
  const scenes=async (time,events)=>{
    for(const [at,name,phase] of events){
      await advance(at-time);time=at;
      if(phase)await stage(phase);
      await shot(name);
    }
  };
  await scenes(6900,[
    [8420,'haunted-desk'],[20810,'haunted-hall','hall'],[24120,'haunted-crossing'],
    [29860,'haunted-doors'],[42100,'haunted-music','music'],[48050,'haunted-bats'],
    [60550,'haunted-gate','room'],[67500,'haunted-shadow'],[69250,'haunted-close'],
    [75400,'haunted-exit','exit'],[80200,'haunted-result','finish']
  ]);
  assert.match(await p.textContent('#feat'),/平安通过/);
  await click('#again');await advance(300);await stage('lobby');
  await click('#pause');await click('#comfort');await click('#continue');
  await advance(68950);await stage('room');await shot('haunted-mild');
  await advance(11000);await stage('finish');
  await click('#home');await advance(200);assert(await p.isChecked('#mild'));
  assert.match(await p.textContent('#best'),/2 次/);
  await click('#mapToggle');await advance(100);await click('[data-pin="wheel"]');await advance(1200);await shot('wheel-menu');
  assert(!(await p.isChecked('#comfort')),'Hotel preference changed the wheel settings');
  await click('#start');await advance(350);await stage('boarding');await shot('wheel-board');
  await advance(18300);await stage('ascent');await shot('wheel-rise');
  await click('#pause');const alt=await p.textContent('#alt');
  await advance(1800);assert.equal(await p.textContent('#alt'),alt);
  await click('#continue');await advance(34150);await stage('panorama');await shot('wheel-panorama');
  assert.equal(await p.textContent('#alt'),await p.textContent('#rideHeight'));
  await drag(0,-359);await advance(900);await shot('wheel-floor');
  await p.keyboard.press('r');await advance(30000);await stage('descent');await shot('wheel-down');
  await advance(21100);await stage('arrival');await advance(2400);await stage('finish');
  assert.equal(await p.textContent('#finalAlt'),await p.textContent('#rideHeight'));
  await click('#again');await advance(51100);await stage('panorama');
  await click('#stay');await advance(18000);
  assert.equal(await p.getAttribute('#stay','aria-pressed'),'true');
  await stage('panorama');await shot('wheel-linger');
  await click('#pause');await click('#continue');await p.keyboard.press('Space');
  await advance(300);await stage('descent');
  await click('#pause');await click('#home');await advance(100);
  assert.match(await p.textContent('#best'),/1 次/);
  await click('[data-select="tower"]');await advance(800);await shot('tower-menu');
  assert.equal(await p.getAttribute('[data-height="1000"]','aria-pressed'),'true');
  assert.equal(await p.getAttribute('#auto','aria-checked'),'true');
  await click('#auto');await click('#start');
  await scenes(0,[[20700,'km-weather','lift'],[29400,'km-break','lift'],[35400,'km-above','lift'],
    [39500,'km-hold','hold']]);
  assert.equal(await p.textContent('#alt'),'1000');
  await click('#drop');
  await scenes(0,[[7200,'km-return','drop'],[11700,'km-dive','drop'],[18400,'km-boost','rebound']]);
  await advance(29000);await stage('finish');
  assert.equal(await p.textContent('#finalAlt'),'1000');
  assert(Number(await p.textContent('#finalSpeed'))>425);
  await click('#home');await click('#auto');await click('#start');
  await advance(39500);await stage('hold');await shot('km-auto');
  await advance(9300);await stage('drop');
  await advance(41000);await stage('finish');
  assert.equal(await p.textContent('#finalAlt'),'1000');
  await click('#home');await click('[data-select="pendulum"]');await click('#start');
  await scenes(0,[[45190,'swing-outer'],[51500,'swing-thrust'],[58400,'swing-peak']]);
  assert.match(await p.textContent('#angle'),/170°/);
  await advance(40000);await stage('finish');
  await click('#home');await click('[data-select="coaster"]');await advance(800);await shot('coaster-menu');
  await click('#start');
  await scenes(0,[[34600,'rail-crest'],[38400,'rail-dive'],[43560,'rail-bridge'],[48890,'rail-loop'],
    [65650,'rail-roll'],[72520,'rail-spray']]);
  await advance(20000);await stage('finish');
  assert.equal(await p.textContent('#finalAlt'),'180');
  await click('#home');
  await p.setViewportSize({width:390,height:844});
  await click('#mapToggle');await advance(200);await shot('five-mobile');
  for(const name of ['pendulum','coaster','tower','haunted','wheel']){
    await click('[data-select="'+name+'"]');await advance(200);
    assert.equal(await p.getAttribute('#app','data-ride'),name);
    assert.doesNotMatch(await p.innerText('#menu'),/NaN|undefined/);
    if(name==='wheel'||name==='haunted')await shot(name+'-portrait');
    await click('#start');await advance(300);await click('#pause');await click('#home');await advance(200);
  }
  await p.reload();await p.waitForSelector('#loading.ready');
  await click('[data-select="haunted"]');assert.match(await p.textContent('#best'),/2 次/);
  await click('[data-select="wheel"]');assert.match(await p.textContent('#best'),/1 次/);
  assert.deepEqual(errors,[]);
  console.log('Offline five rides, traps, 1 km drop, wheel orbit, restart, records and switching passed');
}finally{await browser.close()}
