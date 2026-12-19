import * as T from 'three';
import {clamp} from './motion.js';
import {BASE} from './pendulum-motion.js';
import {WHEEL} from './rides.js';
import {HOTEL} from './hotel-exterior.js';

const anchors={
  pendulum:BASE.clone().add(new T.Vector3(0,39,0)),
  coaster:new T.Vector3(84,124,-185),
  tower:new T.Vector3(0,45,2),
  wheel:new T.Vector3(WHEEL.x,WHEEL.hub,WHEEL.z),
  haunted:HOTEL.clone().add(new T.Vector3(0,15,0))
};

// Project each attraction in world space. Shift only its label, keeping
// the end of the line attached to the actual ride as the view rotates.
export function makeMap(){
  const toy=typeof __BILI_TOY__!=='undefined'&&__BILI_TOY__;
  const canvas=toy?document.querySelector('#world'):null;
  const map=toy?document.querySelector('#parkMap'):null;
  const labels=Object.entries(anchors).map(([ride,world])=>({
    ride,world,v:new T.Vector3(),el:document.querySelector('[data-pin="'+ride+'"]')
  }));
  const centre=new T.Vector3(-17,70,-56);
  return (camera,yaw,pitch)=>{
    // Toy draws across the full viewport but the controls live in the safe
    // rectangle. Convert projected points and DOM limits into that frame.
    const w=toy?canvas.clientWidth:innerWidth,h=toy?canvas.clientHeight:innerHeight;
    const area=toy?map.getBoundingClientRect():{width:w,height:h,left:0,top:0};
    const narrow=clamp((1.17-camera.aspect)/.75);
    const azimuth=.16+yaw*.62,radius=345+175*narrow;
    camera.position.set(centre.x+radius*Math.sin(azimuth),227+101*narrow+pitch*160,centre.z+radius*Math.cos(azimuth));
    centre.y=81-46*narrow;
    camera.fov=58+narrow*24;
    camera.lookAt(centre);
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const compact=area.width<=700||area.height<=460;
    const half=compact?57:84,gap=compact?52:72;
    const minY=document.querySelector('.rides').getBoundingClientRect().bottom-area.top+gap/2+6;
    const maxY=document.querySelector('.map-hint').getBoundingClientRect().top-area.top-gap/2-4;
    const used=[];
    for(const {el,v,ride,world} of labels){
      v.copy(world).project(camera);
      const x=(1+v.x)*w*.5-area.left,y=(1-v.y)*h*.5-area.top;
      const bound=u=>clamp(u,half+6,area.width-half-6);
      const spread=ride==='wheel'?-1.94:ride==='coaster'?1.53:ride==='tower'?.84:0;
      const ideal=bound(x+spread*half*(1-.75*narrow));
      let best=Infinity,left=ideal,above=minY;
      const score=(a,b)=>{
        const cost=(a-ideal)**2+(b-y+gap*.94)**2;
        if(cost>=best||used.some(p=>Math.abs(p.x-a)<2*half&&Math.abs(p.y-b)<gap-.01))return;
        best=cost;left=a;above=b;
      };
      for(let j=-4;j<=4;j++){
        const y0=clamp(y-gap*.94,minY,maxY);
        const row=clamp(y0+j*gap,minY,maxY);
        for(const x0 of [ideal,bound(x),half+6,area.width-half-6,...used.flatMap(p=>[bound(p.x-2*half),bound(p.x+2*half)])]){
          score(x0,row);
          if(j>=0&&minY+j*gap<=maxY)score(x0,minY+j*gap);
        }
      }
      used.push({x:left,y:above});
      el.style.left=left+'px';el.style.top=above+'px';
      const dx=x-left,dy=y-above;
      el.style.setProperty('--line',Math.hypot(dx,dy)+'px');
      el.style.setProperty('--turn',Math.atan2(-dx,dy)+'rad');
    }
  };
}
