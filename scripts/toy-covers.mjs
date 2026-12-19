import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

// Render the original ride at the instant the plane reaches the centreline.
// Each composition has its own camera aspect and title treatment.
const art = `
  #app,#loading{display:none}
  #world{filter:saturate(1.23) contrast(1.07)}
  body.riding #vignette{
    background:radial-gradient(ellipse at 50% 38%,transparent 42%,#03102376 100%),
      linear-gradient(180deg,transparent 47%,#03101f1c 61%,#061827d6 100%);
  }
  .lockup{
    position:absolute;bottom:6vh;left:0;right:0;line-height:1;
    text-align:center;white-space:nowrap;isolation:isolate;
    font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;
  }
  .headline{
    display:flex;align-items:center;justify-content:center;color:#fffbf3;
    font-size:10.5vw;font-weight:900;letter-spacing:.025em;
    transform:skew(-8deg);-webkit-text-stroke:.033em;
    filter:drop-shadow(0 .037em .004em #040d19bf) drop-shadow(0 .044em .08em #0b0e13);
  }
  .headline b{color:#ffbc58;font-weight:inherit}
  .strap{
    display:flex;align-items:center;justify-content:center;
    color:white;letter-spacing:.22em;font-weight:800;
    font-size:2.66vw;margin-top:3.1vh;
    text-shadow:0 2px 4px #041120,0 0 10px #04112099;
  }
  .strap svg{width:1.12em;height:1.12em;margin:0 .76em 0 .54em;color:#ffbc58}
  .strap:before,.strap:after{
    content:"";display:block;width:2.1em;height:.075em;background:#ffbc58;
    margin-right:1em;box-shadow:0 1px 4px #041120;
  }
  .strap:after{margin-right:0;margin-left:.78em}
  @media (max-aspect-ratio: 4/3){
    .lockup{bottom:9vh}
    .headline{font-size:15.45vw}
    .strap{font-size:4.6vw;margin-top:3vh}
  }
`;
const args=process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader'];
const browser=await chromium.launch({args});
try {
  const dir='dist/toy-assets';
  await mkdir(dir,{recursive:true});
  for(const [name,width,height] of [['16x9',960,540],['square',720,720]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,reducedMotion:'no-preference',offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message.slice(0,300)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
    await page.addInitScript(()=>{
      const paint=window.requestAnimationFrame.bind(window);
      let frame,t=1000;
      window.requestAnimationFrame=fn=>{frame=fn;return 1};
      performance.now=()=>t;
      window.renderRide=async ms=>{
        while(ms>0){
          const delta=Math.min(36,ms);ms-=delta;t+=delta;
          const run=frame;frame=null;run(t);
        }
        await new Promise(r=>paint(()=>paint(r)));
      };
    });
    await page.goto(pathToFileURL(resolve('index.html')).href);
    await page.waitForSelector('#loading.ready',{timeout:15000});
    await page.evaluate(async()=>{
      document.querySelector('[data-select="tower"]').click();
      document.querySelector('[data-height="1000"]').click();
      document.querySelector('#start').click();
      await window.renderRide(39000);
      // Shift the sightline by one small look gesture for the square crop,
      // leaving the height marker clear of the right-hand edge.
      if(innerWidth===innerHeight){
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowRight'}));
        await window.renderRide(51);
        window.dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowRight'}));
        await window.renderRide(449);
      }else await window.renderRide(500);
    });
    assert.deepEqual(errors,[]);
    assert.equal(await page.getAttribute('#app','data-phase'),'hold');
    await page.addStyleTag({content:art});
    await page.evaluate(async()=>{
      document.body.insertAdjacentHTML('beforeend', `
        <section class="lockup">
          <div class="headline">胆小鬼<b>乐园</b></div>
          <div class="strap">第一视角<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M3 4l9 8 9-8M3 12l9 8 9-8"/></svg>五项挑战</div>
        </section>`);
      await document.fonts.ready;
    });
    const path=dir+'/cover-'+name+'.jpg';
    await page.screenshot({path,quality:94});
    console.log(path,width*2,height*2);
    await page.close();
  }
} finally {await browser.close()}
