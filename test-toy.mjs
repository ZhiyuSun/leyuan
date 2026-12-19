import {chromium} from 'playwright';
import {readFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

// Load the real archive from a simulated host. No network traffic, real
// accounts, player APIs or messages are needed to exercise its SDK contract.
const [pageData,gameData]=JSON.parse(execFileSync('python3',['-c',[
  "import json,zipfile",
  "with zipfile.ZipFile('dist/leyuan-toy-v1.0.zip') as z:",
  " assert z.namelist()==['index.html','game.js','toy-compat.mp3'] and z.testzip() is None",
  " print(json.dumps([z.read(name).decode('utf-8') for name in z.namelist()[:2]]))"
].join('\n')],{encoding:'utf8',maxBuffer:8*1024*1024}));
assert(pageData===await readFile('dist/toy/index.html','utf8'));
assert(gameData===await readFile('dist/toy/game.js','utf8'));
assert(Buffer.byteLength(pageData)<=1024*1024);
assert(pageData.includes('src="./game.js"'));
assert(gameData.includes('./toy-compat.mp3')&&!gameData.includes('createMediaElementSource'));
const sprite=execFileSync('unzip',['-p','dist/leyuan-toy-v1.0.zip','toy-compat.mp3'],{maxBuffer:16*1024*1024});
assert.deepEqual(sprite,await readFile('dist/toy/toy-compat.mp3'));
assert.deepEqual(sprite,await readFile('src/sounds/toy-compat.mp3'));
assert(gameData.includes('data:audio/mpeg;base64,')&&gameData.includes('The MIT License'));
assert(!pageData.includes('sourceMappingURL=')&&!gameData.includes('sourceMappingURL='));
const base='https://example.invalid/toy/park-123/';
const sdk='https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js';
const errors=[],args=process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader'];
const browser=await chromium.launch({args});
await mkdir('.check/toy',{recursive:true});

function fixture(type){
  window.calls=[];
  window.changes=null;
  window.state={viewport:{width:390,height:844},safeArea:{left:0,right:0,top:96,bottom:68},
    deviceType:'phone',orientation:'portrait',immersive:false};
  const available=type==='app'?['share','onContainerChange','setContainerMode','getContainerState','onPageClose']:
    type==='web'?['getQrCode']:[];
  window.toy={
    async isSupport(name){return available.includes(name)},
    onContainerChange(fn){window.changes=fn;fn(window.state);return ()=>{window.changes=null}},
    onPageClose(fn){window.exitToy=fn;return ()=>{window.exitToy=null}},
    async getContainerState(){return window.state},
    async setContainerMode(req){window.calls.push(['mode',req]);if(window.rejectMode)throw Error('unsupported')},
    async share(req){window.calls.push(['share',req]);if(window.rejectShare)throw Error('unsupported')},
    async getQrCode(req){
      window.calls.push(['qr',req]);
      const canvas=document.createElement('canvas');
      return {base64:canvas.toDataURL('image/png')};
    }
  };
}

async function session(type,query=''){
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    reducedMotion:'no-preference',deviceScaleFactor:1});
  p.on('pageerror',e=>errors.push(e.message.slice(0,220)));
  p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_FAILED'))errors.push(m.text().slice(0,220))});
  await p.route('**/*',async route=>{
    const url=route.request().url();
    if(url.startsWith(base+'index.html'))return route.fulfill({body:pageData,contentType:'text/html; charset=utf-8'});
    if(url===base+'game.js')return route.fulfill({body:gameData,contentType:'application/javascript; charset=utf-8'});
    if(url===sdk){
      if(type==='outage')return route.abort();
      return route.fulfill({contentType:'application/javascript',body:'('+fixture.toString()+')('+JSON.stringify(type)+')'});
    }
    errors.push(url.slice(0,150));return route.abort();
  });
  await p.addInitScript(()=>{
    const native=window.requestAnimationFrame.bind(window);
    let frame,t=1000;
    window.requestAnimationFrame=fn=>{frame=fn;return 1};
    performance.now=()=>t;
    window.advance=async ms=>{
      while(ms>0){
        const d=Math.min(100,ms);t+=d;ms-=d;
        const run=frame;frame=null;run(t);
      }
      await new Promise(resolve=>native(()=>native(resolve)));
    };
  });
  await p.goto(base+'index.html'+query);
  assert(await p.locator('#loading.ready').count());
  const step=ms=>p.evaluate(ms=>window.advance(ms),ms);
  const press=selector=>p.evaluate(selector=>{
    const el=document.querySelector(selector);
    if(!el?.getClientRects().length||el.disabled)throw Error('Unavailable '+selector);
    el.click();
  },selector);
  const shot=name=>p.screenshot({path:'.check/toy/'+name+'.jpg',quality:86});
  const stage=async name=>assert.equal(await p.getAttribute('#app','data-phase'),name);
  await step(200);await p.waitForTimeout(400);
  return {p,step,press,shot,stage};
}

async function withinArea(p,selectors){
  const issues=await p.evaluate(list=>{
    const {viewport:{width,height},safeArea:s}=window.state;
    const bad=[];
    const boxes=[];
    for(const selector of list){
      const node=document.querySelector(selector);
      if(!node?.getClientRects().length){bad.push('missing '+selector);continue}
      const b=node.getBoundingClientRect();
      if(b.x<s.left-1||b.y<s.top-1||b.right>width-s.right+1||b.bottom>height-s.bottom+1)bad.push([selector,b.toJSON()]);
      for(const [name,a] of boxes)if(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>1)bad.push(name+' intersects '+selector);
      boxes.push([selector,b]);
    }
    return bad;
  },selectors);
  assert.deepEqual(issues,[]);
}

try{
  {
    const {p,step,stage,press,shot}=await session('app','?ride=tower&height=300&from=preview');
    assert.equal(await p.getAttribute('html','data-toy-container'),'true');
    assert.equal(await p.getAttribute('[data-height="300"]','aria-pressed'),'true');
    const menu=['.rides','.tools','.brand','h1','.launcher','.left','.right'];
    const rides=['pendulum','tower','haunted','coaster','wheel'];
    const rotate=async(width,height,top,right,bottom,left)=>{
      await p.setViewportSize({width,height});
      await p.evaluate(state=>{window.state=state;window.changes(state)},{
        orientation:width>height?'landscape':'portrait',immersive:width>height,
        viewport:{width,height},safeArea:{top,right,bottom,left}
      });
      await step(200);
    };
    await withinArea(p,menu);await shot('portrait');
    await press('#screen');
    assert.equal(await p.getAttribute('#screen','title'),'横屏沉浸');
    assert.deepEqual(await p.evaluate(()=>window.calls),[['mode',{orientation:'landscape',immersive:true}]]);
    for(const size of [[844,390,40,42,21,42],[667,375,44,0,28,0],[375,812,92,0,77,0],[390,844,96,0,68,0]]){
      await rotate(...size);
      assert.equal(await p.getAttribute('#screen','title'),size[0]>size[1]?'切回竖屏':'横屏沉浸');
      for(const ride of rides){
        await press('[data-select="'+ride+'"]');await step(100);
        await withinArea(p,menu);
        if(size[0]===844&&ride==='wheel')await shot('landscape');
      }
      await press('#mapToggle');await step(100);
      await withinArea(p,['.rides','.tools','.brand','.map-hint',...rides.map(r=>'[data-pin="'+r+'"]')]);
      await shot('map-'+size[0]);
      if(size[0]===667)await press('#screen');
    }
    assert.deepEqual(await p.evaluate(()=>window.calls[1]),['mode',{orientation:'portrait',immersive:false}]);
    await p.evaluate(()=>{window.rejectMode=true});
    await press('#screen');
    assert.equal(await p.getAttribute('#screen','title'),'横屏沉浸');
    assert.equal(await p.isDisabled('#screen'),false);
    await press('[data-pin="tower"]');await press('#start');await step(3100);
    await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
    assert(await p.locator('#paused').isVisible());
    await press('#continue');await step(88000);await stage('finish');
    await withinArea(p,['#panel']);await shot('result');
    assert.equal(await p.textContent('#finalAlt'),'300');
    assert.equal(await p.evaluate(()=>window.calls.filter(([action])=>action==='share').length),0);
    await p.evaluate(()=>{window.rejectShare=true});
    await press('#toy-share');
    assert.match(await p.textContent('#results [role=status]'),/稍后/);
    await p.evaluate(()=>{window.rejectShare=false});
    await press('#toy-share');
    assert.deepEqual(await p.evaluate(()=>window.calls.at(-1)),['share',{path:'index.html?ride=tower&height=300'}]);
    await press('#home');await press('[data-select="wheel"]');await press('#start');await step(107000);await stage('finish');
    await press('#toy-share');
    assert.deepEqual(await p.evaluate(()=>window.calls.at(-1)),['share',{path:'index.html?ride=wheel'}]);
    await p.evaluate(()=>window.exitToy());
    assert(await p.evaluate(()=>!window.changes&&!window.exitToy));
    await p.close();
    console.log('App safe areas, rotation confirmation, lifecycle and invitation paths passed');
  }
  {
    const {p,stage,press,step,shot}=await session('web','?ride=haunted');
    assert.equal(await p.getAttribute('#app','data-ride'),'haunted');
    assert.equal(await p.getAttribute('html','data-toy-container'),null);
    await press('#start');await step(81000);await stage('finish');
    await press('#toy-share');await step(100);await shot('web-qr');
    assert.deepEqual(await p.evaluate(()=>window.calls),[['qr',{path:'index.html?ride=haunted',size:360}]]);
    assert(await p.locator('#toy-qr').isVisible());
    await press('#toy-share');assert(!await p.locator('#toy-qr').isVisible());
    await p.close();
    console.log('Web QR flow passed');
  }
  {
    const {p,stage,press,step}=await session('outage','?ride=constructor&height=888');
    assert.equal(await p.getAttribute('#app','data-ride'),'pendulum');
    assert.equal(await p.locator('#toy-share').count(),0);
    await press('#start');await step(98000);await stage('finish');
    await press('#home');await press('[data-select="coaster"]');await press('#start');await step(89000);await stage('finish');
    await p.close();
    console.log('SDK outage and invalid link fallback passed');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
