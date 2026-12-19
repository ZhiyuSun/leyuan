import * as T from 'three';
import {ease,TOWER_TOP} from './motion.js';

// The weather changes with altitude. The same patch of rain is crossed in
// opposite directions, so its apparent direction follows carriage velocity.
function lightning(x,y,z,side){
  const group=new T.Group(),positions=[];
  let seed=260+side;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  function bolt(origin,height,dx,fork){
    let p=origin;
    const count=fork?22:55;
    for(let j=0;j<count;j++){
      const next=new T.Vector3(p.x+(dx+(rnd()-.5)*height*.033*count)/count,
        p.y-height/count*(.45+1.1*rnd()),p.z+(rnd()-.5)*height*.032);
      positions.push(...p.toArray(),...next.toArray());
      if(!fork&&j>4&&j<39&&rnd()<.14)bolt(p,height*.24,height*(rnd()>.5?.16:-.16),true);
      p=next;
    }
  }
  bolt(new T.Vector3(0,0,0),y-5,side*80,false);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const light=new T.LineSegments(g,new T.LineBasicMaterial({color:0xd9f4ff,fog:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  group.add(light);
  group.position.set(x,y,z);
  return {group,material:light.material};
}

export function makeWeather(scene){
  const clouds=[lightning(167,575,-480,1),lightning(-93,504,-331,-1)];
  clouds.forEach(b=>scene.add(b.group));
  const sun=scene.children.find(o=>o.isDirectionalLight&&o.castShadow);
  const sky=scene.children.find(o=>o.isHemisphereLight);
  const fill=scene.children.find(o=>o.isDirectionalLight&&!o.castShadow);
  const city=scene.getObjectByName('Bay districts');
  const palette=[
    [sky.color,0xa7c8ed],[sky.groundColor,0x616c77],
    [sun.color,0xbbdaf4],[fill.color,0xb3d2f8],[scene.fog.color,0x597990]
  ];
  const seen=new Set();
  city.traverse(o=>{
    const mat=o.material;
    if(!mat?.isMeshBasicMaterial||seen.has(mat)||o.isInstancedMesh)return;
    seen.add(mat);
    if(mat.map?.image.width===384){
      // Keep the lit office windows warm at night, even in shadow.
      mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          vec4 glazing = texture2D(map,vMapUv);
          float lit=smoothstep(.54,.91,glazing.r)*smoothstep(.32,.64,glazing.g);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.17,1.06,.95),lit);
          diffuseColor*=glazing;
        `);
      };
      palette.push([mat.color,0x6e8798]);
    }else palette.push([mat.color,0x66859c]);
  });
  const mix=palette.map(([target,end])=>[target,target.clone(),new T.Color(end)]);
  // The two flashes are independent, isolated, low-contrast light pulses.
  // The flash is confined to the sky and lighting, never a white overlay.
  return function weather(m,enabled,reduced,audio){
    const h=m.height;
    const above=m.top===TOWER_TOP;
    const level=enabled?ease((h/Math.min(600,m.top)-.11)/.56)*(above?1-ease((h-720)/145):1):0;
    const strikes=enabled?[m.liftTime*(above?.54:.74)+2.25,2.25+m.liftTime+1.33]:[Infinity,Infinity];
    let glint=0;
    clouds.forEach(({group,material},i)=>{
      // Tie the second strike to the fall so a manual hold can last indefinitely.
      const dt=above&&i===1?(m.phase==='drop'&&!m.lap?m.t-7.1:-1):m.elapsed-strikes[i];
      group.position.y=above?155:0;
      const bright=!reduced&&dt>0&&dt<.9?Math.exp(-dt*3.85):0;
      glint=Math.max(glint,bright);
      material.opacity=bright*.97;
      group.visible=level>.01&&bright>.015;
      if(m.elapsed<.5)group.userData.heard=false;
      if(level>0&&!group.userData.heard&&dt>.83){
        group.userData.heard=true;
        audio.cue('thunder');
      }
    });
    const flash=level*glint;
    for(const [color,warm,cold] of mix)color.copy(warm).lerp(cold,level);
    sky.intensity=1.57-.21*level+flash*1.25;
    sun.intensity=3.02-2.12*level+flash*1.55;
    fill.intensity=.39+.25*level;
    return {level,flash};
  };
}
