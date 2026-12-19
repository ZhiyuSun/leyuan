import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

// Exercise touch targets in Chromium. Hardware performance, browser chrome
// and display cutouts still need testing on physical devices.
const args=process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader'];
const browser=await chromium.launch({args});
try{
  const page=await browser.newPage({hasTouch:true,isMobile:true,deviceScaleFactor:2,
    viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await page.waitForSelector('#loading.ready');
  const sizes=[[320,568],[390,844],[412,915],[568,320],[812,375],[740,548],
    [760,550],[667,375],[823,570],[896,414],[1024,768],[1280,760]];
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    for(const ride of ['pendulum','coaster','tower','haunted','wheel','map']){
      await page.tap(ride==='map'?'#mapToggle':'[data-select="'+ride+'"]');
      const problems=await page.evaluate(ride=>{
        const elements=['.rides','.tools','.brand',...(ride==='map'?
          ['[data-pin="pendulum"]','[data-pin="coaster"]','[data-pin="tower"]','[data-pin="wheel"]','[data-pin="haunted"]','.map-hint']:
          ['h1','.launcher','.left','.right'])];
        const nodes=elements.map(s=>document.querySelector(s));
        const boxes=nodes.map(n=>n.getBoundingClientRect());
        const issues=[];
        if(/NaN|undefined/.test(document.querySelector('#menu').innerText))issues.push('invalid ride information');
        boxes.forEach((a,i)=>{
          if(!a.width||a.left<-.5||a.top<-.5||a.right>innerWidth+.5||a.bottom>innerHeight+.5)
            issues.push(elements[i]+' outside screen');
          for(let j=0;j<i;j++){
            const b=boxes[j];
            if(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>1)
              issues.push(elements[i]+' intersects '+elements[j]);
          }
        });
        return issues;
      },ride);
      assert.deepEqual(problems,[],width+'×'+height+' '+ride+' '+problems.join(', '));
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.tap('[data-pin="pendulum"]');
  await page.tap('#start');
  await page.waitForSelector('#app[data-phase="launch"]');
  await page.tap('#pause');await page.waitForSelector('#paused');
  await page.setViewportSize({width:844,height:390});
  await page.tap('#continue');await page.tap('#center');
  await page.tap('#pause');await page.tap('#home');
  await page.tap('#mapToggle');await page.tap('[data-pin="coaster"]');
  assert.equal(await page.getAttribute('#app','data-ride'),'coaster');
  assert.deepEqual(errors,[]);
  console.log('Touch targets, rotation and ride switching passed at '+sizes.length+' viewport sizes');
}finally{await browser.close()}
