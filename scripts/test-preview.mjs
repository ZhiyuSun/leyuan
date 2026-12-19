import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const flags=process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader'];
const browser=await chromium.launch({args:flags,...(process.argv.includes('--chrome')?{channel:'chrome'}:{})});
await mkdir('.check/combined',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1220,height:720},offline:true});
 const errors=[];
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,80))});
 page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
 await page.goto(new URL('../dist/胆小鬼乐园-试玩与宣传片.html',import.meta.url).href);
 await page.waitForSelector('#loading.ready',{state:'attached'});
 const grab=name=>page.screenshot({path:'.check/combined/'+name+'.jpg',quality:90});
 const check=async w=>{
   await page.click('#watch');
   await page.waitForFunction(()=>document.querySelector('video').currentTime>.38||document.querySelector('video').error,null,{timeout:6000});
   const state=await page.locator('video').evaluate(v=>({error:v.error?.message,playing:!v.paused,dur:v.duration,w:v.videoWidth,time:v.currentTime}));
   console.log(w,state);
   assert(state.playing && state.dur===36 && state.w===1280);
   await grab('movie'+w);
   if(w===390)await page.keyboard.press('Escape');else await page.click('#leaveFilm');
   await page.waitForFunction(()=>!document.querySelector('#panel').open&&document.querySelector('video').paused);
   await page.click('#help');await page.waitForSelector('#guide');await page.click('#continue');
 };
 for(const [width,height] of [[1220,720],[390,844],[667,375],[320,568]]){
   await page.setViewportSize({width,height});
   await page.waitForTimeout(330);
   await grab('menu'+width);
   for(const id of ['coaster','tower','haunted','wheel','pendulum']){
      await page.click('[data-select="'+id+'"]');
      const hit=await page.evaluate(()=>{
        const a=document.querySelector('#watch').getBoundingClientRect();
        return ['#start','.right','.launcher'].filter(s=>{
          const b=document.querySelector(s).getBoundingClientRect();
          return b.width&&Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);
        });
      });
      assert.deepEqual(hit,[],width+' '+id+' '+hit.join(' '));
   }
   await check(width);
 }
 await page.click('#start');await page.waitForSelector('#pause');
 await page.click('#pause');await page.click('#home');await page.waitForSelector('#watch');
 assert.deepEqual(errors,[]);
 console.log('Offline playback, layout, all selectors, guide, start, pause and return passed');
}finally{await browser.close()}
