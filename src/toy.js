// Optional Bilibili Toy host. The game must also boot in a normal browser
// when the asynchronous SDK script fails to load or a capability is absent.
import {HEIGHTS} from './motion.js';

export function toyEntry(available){
  const params=new URLSearchParams(location.search);
  const ride=params.get('ride');
  const height=HEIGHTS.find(h=>String(h)===params.get('height'));
  return {ride:available.includes(ride)?ride:'pendulum',height:ride==='tower'?height:undefined};
}

function invitation(sdk,native,path){
  const panel=document.querySelector('#panel');
  const button=document.createElement('button'),qr=document.createElement('img');
  const tip=document.createElement('div');
  const label=native?'邀请朋友玩这一项':'扫码玩这一项';
  button.id='toy-share';button.className='link';button.type='button';
  button.style.color='var(--amber)';
  qr.id='toy-qr';qr.alt='用手机扫码打开同一个项目';
  qr.width=176;qr.height=176;
  qr.style.cssText='display:block;margin:4px auto;max-width:100%;height:auto;background:white;border:8px solid white;border-radius:10px';
  tip.setAttribute('role','status');
  tip.style.cssText='font-size:14px;color:#ffdfaa';
  document.querySelector('#results').append(button,qr,tip);
  let session=0;
  const reset=()=>{
    session++;
    button.disabled=false;
    button.textContent=label;
    tip.textContent='';
    qr.hidden=true;qr.removeAttribute('src');
  };
  reset();
  panel.addEventListener('close',reset);
  button.onclick=async()=>{
    if(button.disabled)return;
    if(!qr.hidden){reset();return}
    const current=session;
    button.disabled=true;tip.textContent='';
    try{
      // The SDK builds the complete URL for the current Toy. Never forward
      // host query parameters, player identity or any local records.
      if(native){
        await sdk.share({path:path()});
      }else{
        button.textContent='正在生成二维码…';
        const result=await sdk.getQrCode({path:path(),size:360});
        if(session!==current)return;
        if(!/^data:image\/png;base64,/i.test(result?.base64))throw Error('Invalid QR image');
        qr.src=result.base64;qr.hidden=false;button.textContent='收起二维码';
        qr.scrollIntoView({block:'nearest'});
      }
    }catch{
      if(session===current){
        button.textContent=label;
        tip.textContent=native?'分享面板暂时无法打开，请稍后再试。':'二维码暂时不可用，请稍后再试。';
      }
    }finally{
      if(session===current)button.disabled=false;
    }
  };
  return ()=>{reset();panel.removeEventListener('close',reset);button.remove();qr.remove();tip.remove()};
}

function container(sdk,features,{layout,icon,notice}){
  const screen=document.querySelector('#screen');
  const root=document.documentElement;
  const oldClick=screen.onclick,oldHidden=screen.hidden;
  let state,off,timer,disposed=false,revision=0,pending;
  const landscape=s=>s?.orientation==='landscape'&&s.immersive===true;
  function cancelPending(){
    clearTimeout(timer);pending=null;screen.disabled=false;
  }
  function apply(next){
    if(disposed||!next)return;
    const {width,height}=next.viewport||{},area=next.safeArea;
    if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||!area)return;
    const edges=['top','right','bottom','left'];
    if(edges.some(k=>!Number.isFinite(area[k])||area[k]<0)||
      area.left+area.right>=width||area.top+area.bottom>=height)return;
    revision++;
    state=next;
    root.dataset.toyContainer='true';
    for(const k of edges)root.style.setProperty('--toy-'+k,area[k]+'px');
    root.style.setProperty('--toy-width',width+'px');
    root.style.setProperty('--toy-height',height+'px');
    if(pending&&next.orientation===pending.orientation&&next.immersive===pending.immersive)cancelPending();
    if(features.setContainerMode){
      screen.hidden=false;screen.onclick=toggle;
      icon('#screen',landscape(next)?'shrink':'expand',landscape(next)?'切回竖屏':'横屏沉浸');
    }
    layout();
  }
  async function read(){
    if(!features.getContainerState||disposed)return;
    const before=revision;
    try{
      const next=await sdk.getContainerState();
      if(before===revision)apply(next);
    }catch{/* Keep the last valid layout. */}
  }
  async function toggle(){
    if(!state||pending||disposed)return;
    const target=landscape(state)?{orientation:'portrait',immersive:false}:
      {orientation:'landscape',immersive:true};
    pending=target;screen.disabled=true;
    // Success means the request returned. Only a matching state confirms
    // the change, even if its notification arrives before the promise.
    timer=setTimeout(()=>{
      if(pending!==target)return;
      cancelPending();notice('未收到屏幕切换确认，可继续使用当前视图。');
    },3200);
    try{
      await sdk.setContainerMode(target);
      if(pending===target&&!off)void read();
    }catch{
      if(pending===target){cancelPending();notice('当前版本无法切换方向，可继续使用当前视图。')}
    }
  }
  if(features.onContainerChange){
    try{off=sdk.onContainerChange(apply)}catch{/* Older client. */}
  }
  if(!state)void read();
  if(!off)window.addEventListener('resize',read);
  return ()=>{
    disposed=true;cancelPending();
    window.removeEventListener('resize',read);
    screen.onclick=oldClick;screen.hidden=oldHidden;
    if(typeof off==='function')off();
  };
}

export function connectToy(host){
  const script=document.querySelector('#toy-sdk');
  const cleanup=[];
  let closed=false;
  function close(){
    if(closed)return;
    closed=true;
    script?.removeEventListener('load',connect);
    host.close();
    for(const fn of cleanup)try{fn()}catch{/* WebView already closing. */}
  }
  async function connect(){
    const sdk=window.toy;
    if(closed||typeof sdk?.isSupport!=='function')return;
    const support=async name=>{
      if(typeof sdk[name]!=='function')return false;
      try{return await sdk.isSupport(name)===true}catch{return false}
    };
    // Slow probes for sharing must not delay safe area or lifecycle hooks.
    const groups=['onContainerChange','getContainerState','setContainerMode'];
    Promise.all(groups.map(support)).then(values=>{
      if(closed||(!values[0]&&!values[1]))return;
      const features=Object.fromEntries(groups.map((name,i)=>[name,values[i]]));
      cleanup.push(container(sdk,features,host));
    });
    support('onPageClose').then(ok=>{
      if(!ok||closed)return;
      try{
        const off=sdk.onPageClose(close);
        if(typeof off==='function')cleanup.push(off);
      }catch{/* pagehide is also handled below. */}
    });
    const native=await support('share');
    if((native||await support('getQrCode'))&&!closed)cleanup.push(invitation(sdk,native,host.path));
  }
  window.addEventListener('pagehide',event=>{
    if(event.persisted)host.pause();
    else close();
  });
  if(window.toy)void connect();
  else script?.addEventListener('load',connect,{once:true});
}
