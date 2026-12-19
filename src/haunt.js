import * as T from 'three';
import {clamp,ease} from './motion.js';
import {hotelSurfaces} from './haunt-surfaces.js';
import {apparition,concierge,gramophone,suitcase} from './haunt-art.js';
import {makeTraps} from './haunt-traps.js';
import {STEP_RATE,GRAMOPHONE} from './haunt-motion.js';

const PI=Math.PI,half=PI/2;
const amber=0xffb65c,brass=0xb08951,oak=0x7b5642,ink=0x21191a;
const V=(...a)=>new T.Vector3(...a);
const phong=(color,extra)=>new T.MeshPhongMaterial({color,...extra});
const flat=(color,extra)=>new T.MeshBasicMaterial({color,...extra});

export function makeHotel(){
  const scene=new T.Scene(),s=hotelSurfaces();
  scene.background=new T.Color(0x0b1219);
  scene.fog=new T.FogExp2(0x14212a,.069);
  const cube=new T.BoxGeometry(),quad=new T.PlaneGeometry(),orb=new T.SphereGeometry(1,12,10);
  const solid=phong(0xffffff),shine=phong(0xffffff,{specular:0xa0966d,shininess:51});
  const off=flat(0xffffff),glass=flat(0xffffff,{map:s.pane});
  const batches=new Map(),model=new T.Object3D(),m=new T.Matrix4();
  const put=(parent,node,x,y,z,angle=0)=>{
    parent.add(node);node.position.set(x,y,z);node.rotation.y=angle;return node;
  };
  function group(parent,...args){return put(parent,new T.Group(),...args)}
  // Store static parts in world-space batches, sharing materials and shadow passes.
  function piece(parent,geo,mat,c,x,y,z,w,h,d=1,a=0,b=0,r=0){
    const id=mat.uuid+geo.uuid;
    if(!batches.has(id))batches.set(id,{geo,mat,parts:[]});
    model.position.set(x,y,z);model.rotation.set(b,a,r,'YXZ');model.scale.set(w,h,d);model.updateMatrix();
    parent.updateWorldMatrix(true,false);
    batches.get(id).parts.push([m.multiplyMatrices(parent.matrixWorld,model.matrix).clone(),new T.Color(c)]);
  }
  const box=(p,c,x,y,z,w,h,d,mat=solid,a=0)=>piece(p,cube,mat,c,x,y,z,w,h,d,a);
  const ball=(p,c,x,y,z,w,h=w,d=w,mat=shine)=>piece(p,orb,mat,c,x,y,z,w,h,d);
  const plane=(p,mat,x,y,z,w,h,a=0,b=0,tint=0xffffff)=>piece(p,quad,mat,tint,x,y,z,w,h,1,a,b);
  function mobile(p,geo,mat,x,y,z,w,h,d=1,a=0){
    const mesh=put(p,new T.Mesh(geo,mat),x,y,z,a);mesh.scale.set(w,h,d);return mesh;
  }
  const shadow=flat(0x0b0707,{map:s.shade,transparent:true,opacity:.88,depthWrite:false,blending:T.NormalBlending});
  const ao=(p,x,z,w,d)=>plane(p,shadow,x,.024,z,w,d,0,-half);
  const glows=[],lights=[];
  function light(p,x,y,z,color,power,range,bulb){
    const world=p.localToWorld(V(x,y,z));
    lights.push({world,color,power,range,bulb});
    const mat=new T.SpriteMaterial({color,map:s.shade,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.52});
    const glow=new T.Sprite(mat);glow.scale.setScalar(Math.min(1.8,range*.26));glow.position.copy(world);
    scene.add(glow);glows.push(glow);
    return lights.at(-1);
  }
  const plates=new Map();
  function label(p,text,x,y,z,w,line='',emission=false){
    const key=text+line;
    if(!plates.has(key)){
      const map=s.sign(text,line);
      plates.set(key,emission?flat(0xffdd9b,{map}):phong(0xffffff,{map,emissive:0x453b32,emissiveMap:map}));
    }
    plane(p,plates.get(key),x,y,z,w,w/2);
  }
  const portraits=[0,1,2].map(i=>phong(0xffffff,{map:s.painting(i)}));
  function frame(p,x,y,z,w,h){
    for(const a of [-1,1]){
      box(p,brass,x+a*w/2,y,z,.052,h+.071,.078,shine);
      box(p,brass,x,y+a*h/2,z,w,.052,.078,shine);
      box(p,ink,x+a*(w/2+.044),y,z-.02,.042,h+.15,.075);
      box(p,ink,x,y+a*(h/2+.045),z-.02,w+.085,.043,.075);
    }
  }
  function painting(p,x,y,index){
    box(p,ink,x,y,.083,.98,1.31,.075);frame(p,x,y,.14,.86,1.18);
    plane(p,portraits[index%3],x,y,.132,.86,1.18);
  }
  function woodPanel(p,x,y,z,w,h){
    box(p,oak,x,y,z,w,h,.048,s.wood);
    for(const a of [-1,1]){
      box(p,oak,x+a*(w*.5-.04),y,z+.03,.06,h,.045);
      box(p,oak,x,y+a*(h*.5-.045),z+.03,w,.066,.044);
    }
  }
  function doorway(p,x,num){
    box(p,ink,x,1.31,.056,1.45,2.62,.1);
    for(const a of [-1,1]){
      box(p,oak,x+a*.69,1.31,.126,.127,2.64,.15,s.wood);
      box(p,brass,x+a*.605,1.31,.19,.022,2.59,.029,shine);
      for(const [y,h] of [[.54,.79],[1.8,1.33]])woodPanel(p,x+a*.27,y,.118,.52,h);
    }
    box(p,oak,x,2.655,.13,1.58,.146,.18,s.wood);
    box(p,brass,x-.435,1.06,.192,.096,.29,.04,shine);
    ball(p,brass,x-.435,1.055,.26,.069);
    label(p,num,x,1.89,.19,.38);
    ao(p,x,.11,1.78,1);
  }
  function pane(p,x){
    plane(p,glass,x,2,.07,1.67,2.45);
    box(p,oak,x,.81,.12,1.97,.14,.34,s.wood);
    for(let j=-2;j<=2;j++)box(p,ink,x+.42*j,2,.114,Math.abs(j)===2?.083:.031,2.51,.08);
    for(let j=-2;j<=2;j++)box(p,ink,x,2+.61*j,.13,1.79,.05,.08);
    // Heavy gathered drapes and brass tie backs.
    for(const a of [-1,1]){
      for(let i=0;i<6;i++){
        const offset=(.64+i*.058)*a;
        ball(p,0x622127,x+offset,2.54,.206+.07*Math.cos(i*2),.14,.99,.11,solid);
        box(p,i%2?0x51181a:0x661b1b,x+offset,1.15,.213+.085*Math.cos(i*2),.085,2.05,.138);
      }
      box(p,brass,x+a*.79,1.71,.358,.47,.09,.073,shine);
    }
    light(p,x,2,.43,0x78b1e3,5.9,5.7);
  }
  function sconce(p,x){
    ball(p,brass,x,2.28,.14,.104,.22,.08);
    box(p,brass,x,2.18,.28,.044,.036,.31,shine);
    const bulb=flat(0xffdf99);
    mobile(p,orb,bulb,x,2.38,.41,.115,.179,.115);
    ball(p,brass,x,2.218,.41,.128,.06,.125);
    light(p,x,2.4,.46,amber,3.65,4.7,bulb);
  }
  function wall(p,x,z,w,a=0){
    const g=group(p,x,0,z,a),n=Math.ceil(w/2.6);
    for(let i=0;i<n;i++)plane(g,s.paper,(i+.5)*w/n-w/2,2.35,0,w/n+.002,2.76);
    const count=Math.round(w/.78);
    for(let i=0;i<count;i++)woodPanel(g,(i+.5)*w/count-w/2,.55,.023,w/count,1.1);
    for(const [y,h,d,c] of [[.08,.16,.12,ink],[1.057,.123,.17,oak],[1.136,.018,.17,brass],
      [3.6,.24,.17,ink],[3.43,.099,.25,oak],[3.376,.02,.233,brass],[3.69,.08,.38,oak]]){
      box(g,c,0,y,d/2,w,h,d,c===brass?shine:solid);
    }
    return g;
  }
  function end(p,w,z,gap,reverse=false){
    const g=group(p,0,0,z,reverse?PI:0);
    for(const sign of [-1,1]){
      wall(g,sign*(w+gap)/4,0,(w-gap)/2);
      box(g,ink,sign*(gap/2+.03),1.55,.045,.19,3.1,.28);
      box(g,brass,sign*(gap/2-.045),1.55,.196,.024,3.1,.029,shine);
    }
    box(g,oak,0,3.24,0,gap+.27,.93,.16,s.wood);
    box(g,brass,0,2.797,.13,gap+.38,.037,.12,shine);
    box(g,ink,0,2.74,.08,gap+.51,.089,.25);
    return g;
  }
  function floor(p,w,from,to){
    const n=Math.ceil(w/2.1),l=Math.ceil((to-from)/2.1);
    for(let i=0;i<n;i++)for(let j=0;j<l;j++)
      plane(p,s.tile,(i+.5)*w/n-w/2,0,-from-(j+.5)*(to-from)/l,w/n+.002,(to-from)/l+.002,0,-half);
    box(p,0x635850,0,3.76,-(from+to)/2,w,.12,to-from);
    for(let k=from+.03;k<to;k+=2.5){
      box(p,ink,0,3.62,-k,w,.14,.157);box(p,brass,0,3.54,-k,w,.013,.035,shine);
    }
  }
  function runner(p,from,to){
    const n=Math.ceil((to-from)/1.74);
    for(let i=0;i<n;i++)plane(p,s.rug,0,.013,-from-(i+.5)*(to-from)/n,1.58,(to-from)/n+.001,0,-half);
  }
  function chandelier(p,z){
    box(p,brass,0,3.26,z,.028,.85,.028,shine);
    ball(p,brass,0,2.914,z,.16,.23,.16);
    for(let i=0;i<8;i++){
      const a=i*PI/4,x=Math.sin(a)*.63,b=Math.cos(a)*.63;
      box(p,brass,x/2,2.83,z+b/2,.028,.04,.64,shine,a);
      ball(p,brass,x,2.862,z+b,.087,.067,.087);
      ball(p,0xffe3a7,x,3,z+b,.052,.106,.052,off);
      ball(p,0xb69667,x,2.732,z+b,.022,.079,.022);
    }
    light(p,0,2.72,z,0xffb563,8.7,6.1);
  }
  const desk=concierge();
  put(scene,desk,-2.4,0,-6.7);ao(scene,-2.4,-6.7,4.6,2.6);
  light(scene,-3.42,1.42,-6.35,0xffb150,2.5,3.8);
  floor(scene,9,-3,10);runner(scene,-1.3,10);
  const entry=wall(scene,0,3,9,PI);
  doorway(entry,0,'出 口');sconce(entry,-1.4);sconce(entry,1.4);
  for(const i of [-1,1]){
    const side=wall(scene,i*4.5,-3.5,13,-i*half);
    for(const a of [-4.4,0,4.4])pane(side,a);
    for(const a of [-2.1,2.1])sconce(side,a);
  }
  const lobby=end(scene,9,-10,2.9);
  label(lobby,'雾 港 旅 馆',0,3.162,.088,1.42,'M I S T   H A R B O R');
  painting(lobby,2.92,2.05,1);sconce(lobby,1.94);sconce(lobby,-1.94);
  chandelier(scene,-3.86);
  function caseAt(p,x,z,a){
    put(p,suitcase(),x,0,z,a);ao(p,x,z,1.25,.96);
  }
  caseAt(scene,2.7,-6.67,-.54);caseAt(scene,1.98,-6.97,.49);
  caseAt(scene,-1.59,-5.88,.12);
  function corridor(p,from,to,last){
    const len=to-from;
    floor(p,3.4,from,to);runner(p,from,to);
    for(const i of [-1,1]){
      const side=wall(p,i*1.7,-from-len/2,len,-i*half);
      for(let j=0;j<5;j++){
        const x=(len/2-1.7-j*3.1)*i;
        if(j%2===0)doorway(side,x,''+((last?401:301)+j+(i>0?1:0)));
        else if((j===3&&i>0)||(last&&i<0&&j===1))pane(side,x);
        else painting(side,x,1.985,(j+(i>0?1:0))%3);
        if(j<4)sconce(side,x-1.5*i);
      }
    }
  }
  corridor(scene,10,26,false);
  const hallEnd=end(scene,3.4,-26,2.12);
  label(hallEnd,'唱 片 室',0,3.133,.099,1.07,'M U S I C   R O O M');
  function doubleDoors(parent,z){
    return [-1,1].map(side=>{
      const hinge=group(parent,side*1.06,0,z);
      mobile(hinge,cube,s.wood,-side*.53,1.36,0,1.055,2.72,.087);
      for(const face of [-1,1]){
        mobile(hinge,cube,phong(brass),-side*.96,1.18,face*.083,.054,.48,.08);
        for(const y of [.73,1.94])mobile(hinge,cube,phong(oak),-side*.525,y,face*.048,.75,.92,.035);
      }
      return {hinge,side};
    });
  }
  const doors=doubleDoors(scene,-26);
  floor(scene,10,26,36);runner(scene,26,34.5);
  end(scene,10,-26,2.12,true);
  const far=wall(scene,0,-36,10);
  for(const x of [-3.65,0,3.65])pane(far,x);
  for(const x of [-1.89,1.89])painting(far,x,2.1,0);
  const west=wall(scene,-5,-31,10,half);
  for(const x of [-3,0,3])painting(west,x,2,1);
  wall(scene,5,-28.65,5.3,-half);wall(scene,5,-35.35,1.3,-half);
  chandelier(scene,-30.48);
  const gram=gramophone();
  const [gx,gz]=GRAMOPHONE;
  put(scene,gram.group,gx,1,gz,-.54);
  box(scene,oak,2.18,.47,gz,1.92,.94,.84,s.wood);
  box(scene,oak,2.18,.97,gz,2.07,.06,.96,s.wood);
  for(const x of [1.75,2.61]){
    woodPanel(scene,x,.45,gz+.431,.825,.74);
    ball(scene,brass,x,.69,gz+.51,.04);
  }
  ao(scene,2.18,gz,3.4,2.42);
  const recordLamp=light(scene,2.43,2.42,gz+.12,0xfba54c,2.35,4);
  caseAt(scene,-2.9,-32.1,-.4);caseAt(scene,3.25,-28.7,-.9);
  // The final passage is at right angles to the music room.
  const wing=group(scene,0,0,-33,-half);
  const door307=end(wing,3.4,-5,2.17,true);
  label(door307,'307',0,3.19,.091,1.1);
  label(group(wing,0,0,-4.87),'307',0,3.19,0,1.1,'请 勿 打 扰');
  const closing=doubleDoors(wing,-5);
  corridor(wing,5,21,true);
  const lift=end(wing,3.4,-21,2.12);
  label(lift,'升降梯',0,3.14,.095,.98,'E L E V A T O R',true);
  floor(wing,3.4,21,23.8);
  for(const i of [-1,1])wall(wing,i*1.7,-22.4,2.8,-i*half);
  const liftBack=wall(wing,0,-23.8,3.4);
  label(liftBack,'一 层',0,1.96,.07,1.06,'L O B B Y',true);
  light(wing,0,2.9,-22.65,0xffd58a,8.34,4.2);
  box(wing,0xffdfb6,0,3.462,-22.6,1.45,.072,1.02,off);
  const sliders=[-1,1].map(i=>{
    const panel=group(wing,i*.53,1.35,-21);
    mobile(panel,cube,phong(0x554834,{specular:0x584231,shininess:29}),0,0,0,1.06,2.7,.12);
    for(const x of [-.47,-.39,.39,.47])mobile(panel,cube,phong(brass),x,0,.065,.019,2.67,.014);
    return panel;
  });
  const figure=apparition();scene.add(figure.group);
  const traps=makeTraps(scene);
  for(const {geo,mat,parts} of batches.values()){
    const mesh=new T.InstancedMesh(geo,mat,parts.length);
    parts.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
    scene.add(mesh);
  }
  batches.clear();
  const dust=new T.BufferGeometry(),points=[];
  for(let j=0;j<3700;j++)points.push(s.rand()*28-5,s.rand()*3.4,2-s.rand()*39);
  dust.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const motes=new T.Points(dust,new T.PointsMaterial({color:0xffe1bd,size:.013,opacity:.48,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,map:s.shade}));scene.add(motes);
  const fill=new T.HemisphereLight(0xa6bddd,0x916854,.48);
  const beam=new T.SpotLight(0xfff3d9,24,15,.55,.61,1.65);
  beam.map=s.beam;
  scene.add(beam,beam.target,fill);
  const pool=Array.from({length:6},()=>{const l=new T.PointLight();scene.add(l);return l});
  const dir=V(),lightOrder=[];
  function update(time,sim,camera,comfort,look){
    const menu=sim.phase==='menu',t=menu?0:sim.elapsed;
    const narrow=clamp((1.3-camera.aspect)/.83);
    const step=sim.distance*STEP_RATE,stride=comfort?0:clamp(sim.speed);
    const {x,z,yaw:heading}=sim.pose;
    const {pitch,yaw}=look(menu?-.039:.039);
    camera.position.set(x+Math.sin(step/2)*.019*stride,1.59+Math.sin(step)*.022*stride,z);
    if(menu)camera.position.set(-.33+.12*Math.sin(time*.26),1.43,-1.94);
    const beat=(start,attack,release)=>ease((t-start)/attack)*(1-ease((t-start-attack)/release));
    const scare=comfort?0:beat(68.52,.77,.56);
    // Recoil away from the mechanism without overriding the player's gaze.
    const recoil=comfort?0:beat(7.84,.25,.85)+beat(20.29,.26,.92)+beat(28.79,.18,.92)
      +beat(47.56,.37,1.2)+beat(58.32,.22,1.1);
    const duck=comfort?0:beat(47.42,.44,1.1);
    camera.position.y-=.073*duck;
    camera.position.x+=.109*recoil*Math.sin(heading);
    camera.position.z+=.109*recoil*Math.cos(heading);
    camera.rotation.set(-pitch-.055*scare+.037*recoil,heading+yaw+.006*stride*Math.cos(step/2),
      .003*stride*Math.sin(step)+.014*recoil*Math.sin(t*11),'YXZ');
    camera.fov=(menu?65:70)+narrow*16+scare*3+recoil*4;
    camera.updateProjectionMatrix();
    camera.getWorldDirection(dir);
    const dark=ease((t-60)/4)*(1-ease((t-71)/.9));
    const blink=comfort?0:Math.max(ease((t-69.29)/.22)*(1-ease((t-69.76)/.55)),
      .89*ease((t-63.63)/.79)*(1-ease((t-64.72)/.87)));
    fill.intensity=(comfort?.9:.53)*(1-.72*dark)*(1-.8*blink);
    beam.position.copy(camera.position);beam.position.y-=.18;
    beam.target.position.copy(camera.position).addScaledVector(dir,5);
    const spring=beat(7.74,.24,1.21)+beat(20,.52,1.33)+beat(28.63,.27,1.38)+.8*beat(60.18,.46,.98);
    beam.intensity=(menu?6.5:13+2*dark)*(1-blink)*(1-.85*scare)*(1-.55*spring);
    const outage=comfort?0:.64*beat(7.49,.27,1.54)+.73*beat(19.74,.38,2.26)
      +.66*beat(28.27,.49,1.65)+.64*beat(47.05,.3,2.4);
    // Keep the number of active light sources constant. Cross-fade sources
    // at the edge of the pool, so camera movement never recompiles shaders.
    for(let i=0;i<lights.length;i++){
      const l=lights[i],d=l.world.distanceTo(camera.position);
      // The lamps go out in pairs, from the lift towards the visitor.
      const delay=clamp(Math.round((20.6-l.world.x)/3.1),0,4);
      const dim=l.world.x>5&&l.world.x<21?.018+.982*(1-ease((t-60-delay)/.37)*(1-ease((t-71)/.65))):1;
      const gramLight=l===recordLamp?1-.88*ease((t-47)/.25):1;
      const level=dim*(1-.94*blink)*gramLight*(1-outage);
      if(l.bulb)l.bulb.color.setHex(0xffdf99).multiplyScalar(level);
      l.strength=l.power*level*(1-ease((d-l.range*.83)/2.9));
      l.score=l.strength/(1+d*d);
      glows[i].material.opacity=.34*level;
      glows[i].visible=d<16&&level>.04;
      lightOrder[i]=l;
    }
    lightOrder.sort((a,b)=>b.score-a.score);
    pool.forEach((lamp,i)=>{
      const l=lightOrder[i];lamp.position.copy(l.world);lamp.color.setHex(l.color);
      lamp.intensity=l.strength*ease(2.6*(1-lightOrder[6].score/(l.score+1e-8)));
      lamp.distance=l.range;
    });
    motes.position.y=.083*Math.sin(time*.6);motes.position.x=.17*Math.sin(time*.46);
    gram.animate(Math.min(t,47));
    for(const {hinge,side} of doors)hinge.rotation.y=-side*1.51*ease((t-32)/1.8);
    for(const {hinge,side} of closing)hinge.rotation.y=side*1.52*(1-ease((t-55.39)/.61));
    sliders.forEach((mesh,i)=>mesh.position.x=(i?1:-1)*(.53+1.053*(ease((t-72)/1.36)-ease((t-77.8)/1.27))));
    const ghost=figure.group;
    ghost.visible=false;
    if(menu||t>22.85&&t<25.55){
      const cross=menu?.48:ease((t-23.47)/1.37);
      ghost.visible=true;ghost.position.set(-2.1+4.2*cross,0,menu?-13.6:-24.5);
      ghost.rotation.y=.48+cross;figure.animate(time,0);
    }else if(t>=64.45&&t<69.54){
      const reach=ease((t-68.37)/.993);
      ghost.visible=true;ghost.scale.setScalar(1);
      ghost.rotation.y=-half;
      ghost.position.set(20.3-(comfort?1.2:4.59)*reach,0,-33.03);
      figure.animate(t,ease((t-66.63)/1.64));
    }
    traps(t,comfort,menu);
  }
  return {scene,update};
}
